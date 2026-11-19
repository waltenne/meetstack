import { buildServer } from "./server.js";

const PORT = parseInt(process.env.PORT || "3001", 10);
const HOST = process.env.HOST || "0.0.0.0";

async function start() {
  const server = buildServer();

  try {
    const address = await server.listen({ port: PORT, host: HOST });
    console.log(`[MeetStack API] Server running at ${address}`);
    console.log(`[MeetStack API] Health endpoint at ${address}/health`);
    console.log(`[MeetStack API] Tools endpoint at ${address}/api/tools`);
  } catch (err) {
    console.error("[MeetStack API] Startup error:", err);
    process.exit(1);
  }

  const signals = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.on(signal, async () => {
      console.log(`[MeetStack API] Received ${signal}, closing gracefully...`);
      await server.close();
      process.exit(0);
    });
  }
}

start();
