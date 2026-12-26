import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (let i = 0; i < args.length; i += 2) {
    out[args[i].replace(/^--/, "")] = args[i + 1];
  }
  return out;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function compressSizes(buf) {
  return {
    raw: buf.length,
    gzip: zlib.gzipSync(buf, { level: 6 }).length,
    brotli: zlib.brotliCompressSync(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
    }).length,
  };
}

function measureStructuralInitialAssets(distDir) {
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  const entryScripts = [
    ...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/g),
  ].map((m) => m[1]);
  const modulePreloads = [
    ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g),
  ].map((m) => m[1]);
  const stylesheets = [
    ...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g),
  ].map((m) => m[1]);

  const visitedJs = new Set();
  const queue = [...entryScripts, ...modulePreloads];
  while (queue.length > 0) {
    const rel = queue.shift();
    if (!rel || !rel.endsWith(".js")) continue;
    const normalized = rel.startsWith("/") ? rel : `/${rel}`;
    if (visitedJs.has(normalized)) continue;
    const filePath = path.join(distDir, normalized.replace(/^\//, ""));
    if (!fs.existsSync(filePath)) continue;
    visitedJs.add(normalized);
    const code = fs.readFileSync(filePath, "utf8");
    const staticImports = [
      ...code.matchAll(
        /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["'](\.\/[^"']+\.js)["']/g,
      ),
    ].map((m) => m[1]);
    for (const imp of staticImports) {
      const resolved = path.posix.join(path.posix.dirname(normalized), imp);
      if (!visitedJs.has(resolved)) queue.push(resolved);
    }
  }

  const jsAssets = [...visitedJs].map((url) => {
    const buf = fs.readFileSync(path.join(distDir, url.replace(/^\//, "")));
    return {
      url,
      isEntry: entryScripts.includes(url),
      isModulePreload: modulePreloads.includes(url),
      ...compressSizes(buf),
    };
  });

  const cssAssets = stylesheets.map((url) => {
    const buf = fs.readFileSync(path.join(distDir, url.replace(/^\//, "")));
    return { url, ...compressSizes(buf) };
  });

  const sum = (arr, k) => arr.reduce((a, b) => a + b[k], 0);
  const allAssetsDir = path.join(distDir, "assets");
  const allFiles = fs.existsSync(allAssetsDir)
    ? fs.readdirSync(allAssetsDir)
    : [];
  const jsFiles = allFiles.filter((f) => f.endsWith(".js"));
  const cssFiles = allFiles.filter((f) => f.endsWith(".css"));

  return {
    entryScripts,
    modulePreloads,
    stylesheets,
    initialJsCount: jsAssets.length,
    initialJs: {
      raw: sum(jsAssets, "raw"),
      gzip: sum(jsAssets, "gzip"),
      brotli: sum(jsAssets, "brotli"),
    },
    initialJsAssets: jsAssets,
    initialCssCount: cssAssets.length,
    initialCss: {
      raw: sum(cssAssets, "raw"),
      gzip: sum(cssAssets, "gzip"),
      brotli: sum(cssAssets, "brotli"),
    },
    initialCssAssets: cssAssets,
    totalChunks: { js: jsFiles.length, css: cssFiles.length },
  };
}

function startServer(distDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath.startsWith("/api/")) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      let filePath = path.join(distDir, urlPath === "/" ? "index.html" : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, "index.html");
      }
      const ext = path.extname(filePath);
      const mime = MIME[ext] || "application/octet-stream";
      const raw = fs.readFileSync(filePath);
      const isAsset = urlPath.startsWith("/assets/");
      const acceptEnc = req.headers["accept-encoding"] || "";
      const headers = {
        "Content-Type": mime,
        "Cache-Control": isAsset
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      };
      if (
        (ext === ".js" || ext === ".css" || ext === ".html" || ext === ".svg") &&
        acceptEnc.includes("br")
      ) {
        const br = zlib.brotliCompressSync(raw, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
        });
        headers["Content-Encoding"] = "br";
        headers["Content-Length"] = br.length;
        res.writeHead(200, headers);
        res.end(br);
        return;
      }
      if (
        (ext === ".js" || ext === ".css" || ext === ".html" || ext === ".svg") &&
        acceptEnc.includes("gzip")
      ) {
        const gz = zlib.gzipSync(raw, { level: 6 });
        headers["Content-Encoding"] = "gzip";
        headers["Content-Length"] = gz.length;
        res.writeHead(200, headers);
        res.end(gz);
        return;
      }
      headers["Content-Length"] = raw.length;
      res.writeHead(200, headers);
      res.end(raw);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function measureLoad(page, url) {
  await page.addInitScript(() => {
    window.__vitals = { fcp: null, lcp: null, cls: 0 };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.name === "first-contentful-paint") {
            window.__vitals.fcp = e.startTime;
          }
        }
      }).observe({ type: "paint", buffered: true });
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        if (entries.length) {
          window.__vitals.lcp = entries[entries.length - 1].startTime;
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__vitals.cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);

  const perf = await cdp.send("Performance.getMetrics");
  const metrics = Object.fromEntries(perf.metrics.map((m) => [m.name, m.value]));
  const clientData = await page.evaluate(() => {
    const res = performance.getEntriesByType("resource").map((r) => ({
      name: r.name.replace(location.origin, ""),
      initiatorType: r.initiatorType,
      transferSize: r.transferSize,
      encodedBodySize: r.encodedBodySize,
      decodedBodySize: r.decodedBodySize,
      duration: Math.round(r.duration * 100) / 100,
    }));
    const jsRes = res.filter((r) => r.name.endsWith(".js"));
    const cssRes = res.filter((r) => r.name.endsWith(".css"));
    const sum = (arr, k) => arr.reduce((a, b) => a + (b[k] || 0), 0);
    return {
      vitals: window.__vitals,
      requestCount: res.length,
      jsRequestCount: jsRes.length,
      cssRequestCount: cssRes.length,
      totalTransferBytes: sum(res, "transferSize"),
      jsTransferBytes: sum(jsRes, "transferSize"),
      jsDecodedBytes: sum(jsRes, "decodedBodySize"),
      cssTransferBytes: sum(cssRes, "transferSize"),
      cssDecodedBytes: sum(cssRes, "decodedBodySize"),
      loadedJsUrls: jsRes.map((r) => r.name),
    };
  });

  return {
    ...clientData,
    scriptEvalMs: Math.round((metrics.ScriptDuration || 0) * 100000) / 100,
    taskDurationMs: Math.round((metrics.TaskDuration || 0) * 100000) / 100,
    jsHeapUsedBytes: Math.round(metrics.JSHeapUsedSize || 0),
  };
}

async function main() {
  const args = parseArgs();
  const distDir = path.resolve(args.dist || "apps/web/dist");
  const outPath = args.out ? path.resolve(args.out) : null;
  const label = args.label || "candidate";

  const structural = measureStructuralInitialAssets(distDir);
  const { server, baseUrl } = await startServer(distDir);

  const browser = await chromium.launch({ headless: true });
  try {
    // Cold cache
    const coldCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const coldPage = await coldCtx.newPage();
    const cold = await measureLoad(coldPage, `${baseUrl}/`);

    // Warm cache (reload in same context)
    const warm = await measureLoad(coldPage, `${baseUrl}/`);

    // Module navigation checks
    const moduleRoutes = [
      "/raffle",
      "/quiz",
      "/wordcloud",
      "/presentations",
      "/mascot-racer",
    ];
    const navigations = {};
    for (const route of moduleRoutes) {
      const navPage = await coldCtx.newPage();
      navigations[route] = await measureLoad(navPage, `${baseUrl}${route}`);
      await navPage.close();
    }
    await coldCtx.close();

    const report = {
      label,
      timestamp: new Date().toISOString(),
      structural,
      runtime: { cold, warm, navigations },
    };

    if (outPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
      console.log(`Saved benchmark report to ${outPath}`);
    } else {
      console.log(JSON.stringify(report, null, 2));
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
