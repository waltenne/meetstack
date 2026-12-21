import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { prepareSlidevRuntimeHtml } from "../../apps/api/src/security/slidev-runtime-html";

/**
 * Shared harness for the Slidev bridge / stage-sync QA specs.
 *
 * The real deck is the Slidev build produced at the repo root of the
 * `meetstack` package (`meetstack/dist`). It is gitignored, so the specs skip
 * when it has not been built.
 */
export const DECK_DIST_DIR = path.join(process.cwd(), "dist");
export const ARTIFACTS_DIR = path.join(process.cwd(), "artifacts", "slidev-qa");

export function deckDistExists(): boolean {
  return fs.existsSync(path.join(DECK_DIST_DIR, "index.html"));
}

export function ensureArtifactsDir(): void {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

/**
 * Minimal host page that embeds the deck in an iframe, because the bridge
 * only posts to `window.parent`. Exposes helpers the specs drive through
 * `page.evaluate`.
 */
export const HOST_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>bridge host</title>
<style>html,body{margin:0;height:100%;background:#111}iframe{width:100%;height:100%;border:0}</style>
</head><body>
<iframe id="deck" sandbox="allow-scripts" allow="fullscreen"></iframe>
<script>
  const params = new URLSearchParams(location.search);
  const deck = params.get('deck') || '/';
  const ch = params.get('ch') || 'qa';
  const nonce = params.get('nonce') || '';
  window.__bridgeEvents = [];
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (d && d.protocol === 'meetstack-slidev-bridge') {
      window.__bridgeEvents.push({ receivedAt: Date.now(), ...d, origin: e.origin, sourceMatches: e.source === document.getElementById('deck').contentWindow });
    }
  });
  const url = new URL(deck, location.origin);
  url.searchParams.set('ms_channel', ch);
  if (nonce) url.searchParams.set('ms_nonce', nonce);
  document.getElementById('deck').src = url.toString();
  window.__bridgeFrame = () => document.getElementById('deck');
  window.__send = (type, payload, overrides) => {
    const f = document.getElementById('deck');
    const msg = Object.assign({
      protocol: 'meetstack-slidev-bridge',
      version: '1.1.0',
      channelId: ch,
      nonce: nonce,
      messageId: 'test-' + Date.now() + '-' + Math.random().toString(36).slice(2,7),
      kind: 'command',
      type,
      payload: payload || {},
      timestamp: Date.now(),
    }, overrides || {});
    f.contentWindow.postMessage(msg, '*');
    return msg.messageId;
  };
  window.__lastState = () => {
    const ev = window.__bridgeEvents;
    for (let i = ev.length - 1; i >= 0; i--) {
      if (ev[i].payload && ev[i].payload.state) return ev[i].payload.state;
    }
    return null;
  };
</script>
</body></html>`;

export interface DeckServer {
  origin: string;
  port: number;
  close: () => Promise<void>;
}

export interface StartDeckServerOptions {
  rootDir?: string;
}

/**
 * Serves the built deck on an ephemeral localhost port.
 *
 * Adds an SPA fallback for extensionless paths: Slidev navigates with the
 * History API (`/2`, `/3` ...), so a deep load must return `index.html`
 * instead of `404.html`.
 */
export async function startDeckServer(
  options: StartDeckServerOptions = {},
): Promise<DeckServer> {
  const rootDir = path.resolve(options.rootDir ?? DECK_DIST_DIR);
  const rootPrefix = rootDir + path.sep;

  const serveFile = (res: http.ServerResponse, file: string) => {
    res.writeHead(200, {
      "content-type":
        MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    });
    if (path.extname(file) === ".html") {
      res.end(prepareSlidevRuntimeHtml(fs.readFileSync(file, "utf8"), "/"));
      return;
    }
    fs.createReadStream(file).pipe(res);
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/__host.html") {
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(HOST_HTML);
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end("bad request");
      return;
    }

    if (pathname.endsWith("/")) pathname += "index.html";
    const file = path.resolve(rootDir, "." + pathname);
    if (file !== rootDir && !file.startsWith(rootPrefix)) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }

    fs.stat(file, (err, stat) => {
      if (!err && stat.isFile()) {
        serveFile(res, file);
        return;
      }

      const hasExtension = path.extname(pathname) !== "";
      if (!hasExtension) {
        const index = path.join(rootDir, "index.html");
        fs.stat(index, (indexErr, indexStat) => {
          if (!indexErr && indexStat.isFile()) {
            serveFile(res, index);
          } else {
            res.writeHead(404);
            res.end("not found");
          }
        });
        return;
      }

      res.writeHead(404);
      res.end("not found");
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("deck server did not bind a TCP port");
  }

  return {
    origin: `http://127.0.0.1:${address.port}`,
    port: address.port,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export function hostUrl(
  server: DeckServer,
  options: { deck?: string; channel?: string; nonce?: string } = {},
): string {
  const url = new URL("/__host.html", server.origin);
  url.searchParams.set("deck", options.deck ?? "/");
  url.searchParams.set("channel", options.channel ?? "qa");
  // The host page reads `ch` / `nonce`; `channel` is accepted as an alias.
  url.searchParams.set("ch", options.channel ?? "qa");
  if (options.nonce) url.searchParams.set("nonce", options.nonce);
  return url.toString();
}

export interface SeededDeckSlide {
  id: string;
  order: number;
  title: string;
  content: string;
  block: string;
  visualType: string;
  sourceType: string;
  externalEmbedUrl: string;
  speakerNotes: string;
  steps: Array<{ id: string; order: number; content: string }>;
}

export interface SeededDeck {
  id: string;
  title: string;
  source: string;
  theme: string;
  slides: SeededDeckSlide[];
}

export interface BuildSeededDeckOptions {
  slideCount?: number;
  stepsPerSlide?: number;
}

/**
 * Deterministic in-app deck that embeds the real Slidev build on every
 * slide, so the stage iframe mounts once and never remounts.
 *
 * The middle slide carries `stepsPerSlide` steps (default 6) so the remote
 * "Avançar" path can reach step 5, matching deck slide 2's `clicksTotal`.
 */
export function buildSeededDeck(
  deckUrl: string,
  options: BuildSeededDeckOptions = {},
): SeededDeck {
  const slideCount = options.slideCount ?? 3;
  const stepsPerSlide = options.stepsPerSlide ?? 6;

  const slides: SeededDeckSlide[] = Array.from(
    { length: slideCount },
    (_, slideIndex) => ({
      id: `qa-slide-${slideIndex + 1}`,
      order: slideIndex,
      title: `QA Slide ${slideIndex + 1}`,
      content: `Conteúdo de QA do slide ${slideIndex + 1}`,
      block: "content",
      visualType: "embed",
      sourceType: "slidev",
      externalEmbedUrl: deckUrl,
      speakerNotes: "",
      steps:
        slideIndex === 1
          ? Array.from({ length: stepsPerSlide }, (_, stepIndex) => ({
              id: `qa-slide-${slideIndex + 1}-step-${stepIndex + 1}`,
              order: stepIndex,
              content: `Passo ${stepIndex + 1}`,
            }))
          : [],
    }),
  );

  return {
    id: "qa-seeded-deck",
    title: "QA Seeded Deck",
    source: "slidev",
    theme: "meetstack",
    slides,
  };
}
