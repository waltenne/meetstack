#!/usr/bin/env node
const cp = require("child_process");

function callFacadeTool(name, args = {}) {
  return new Promise((resolve, reject) => {
    const codeBin = process.env.FACADE_CODE_BIN || "code";
    const shimPath = process.env.FACADE_SHIM_PATH;
    if (!shimPath) {
      reject(
        new Error(
          "FACADE_SHIM_PATH environment variable is required to invoke Facade bridge",
        ),
      );
      return;
    }

    const child = cp.spawn(codeBin, [shimPath], {
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
      },
    });

    let buffer = "";
    let resolved = false;

    child.stdout.on("data", (d) => {
      buffer += d.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === 1) {
            child.stdin.write(
              JSON.stringify({
                jsonrpc: "2.0",
                id: 2,
                method: "tools/call",
                params: { name, arguments: args },
              }) + "\n",
            );
          } else if (msg.id === 2) {
            resolved = true;
            resolve(msg.result);
            child.kill();
          }
        } catch (e) {
          // ignore incomplete lines
        }
      }
    });

    child.stderr.on("data", () => {});

    child.on("close", () => {
      if (!resolved) {
        reject(new Error("Facade bridge closed before response"));
      }
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "antigravity", version: "1.0" },
        },
      }) + "\n",
    );

    setTimeout(() => {
      if (!resolved) {
        child.kill();
        reject(new Error("Facade tool timeout"));
      }
    }, 35000);
  });
}

const [, , cmd, ...rest] = process.argv;

async function main() {
  if (cmd === "send") {
    const to = rest[0] || "#a4";
    const text = rest.slice(1).join(" ");
    const res = await callFacadeTool("send_message", { to, text });
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === "read-screen") {
    const agent = rest[0] || "#a4";
    const lines = parseInt(rest[1] || "30", 10);
    const res = await callFacadeTool("read_screen", { agent, lines });
    const content = res.content?.[0]?.text;
    try {
      const parsed = JSON.parse(content);
      console.log(parsed.data?.text || content);
    } catch {
      console.log(content);
    }
  } else if (cmd === "type-text") {
    const agent = rest[0] || "#a4";
    const text = rest.slice(1).join(" ");
    const res = await callFacadeTool("type_text", { agent, text });
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === "press-keys") {
    const agent = rest[0] || "#a4";
    const keys = rest.slice(1);
    const res = await callFacadeTool("press_keys", { agent, keys });
    console.log(JSON.stringify(res, null, 2));
  } else if (cmd === "read-messages") {
    const res = await callFacadeTool("read_messages", {});
    console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
  } else if (cmd === "list") {
    const res = await callFacadeTool("list_agents", {});
    console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
  } else {
    console.log(
      "Usage: node facade-helper.cjs [send|read-screen|list] [args...]",
    );
  }
  setTimeout(() => {
    process.exit(0);
  }, 500);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
