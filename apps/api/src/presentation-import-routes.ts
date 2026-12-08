import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  createEntranceSlide,
  getPresentationCapabilities,
} from "@meetstack/contracts";
import {
  PresentationNotFoundError,
  type S3StorageAdapter,
  type ModuleSettingsService,
} from "@meetstack/core/server";
import {
  DocumentConversionError,
  SandboxedDocumentConverter,
  type DocumentConverter,
  type LivePresentationService,
} from "@meetstack/module-live-presentations/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

const maxBytes = 15 * 1024 * 1024;
const formats = new Map([
  ["application/pdf", "pdf"],
  [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "pptx",
  ],
] as const);

export async function resolveExternalPresentationUrl(rawUrl: string): Promise<{
  source: "google_slides" | "canva";
  embedUrl: string;
  pdfExportUrl?: string;
  titleSuggestion?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw Object.assign(new Error("URL inválida"), { statusCode: 400 });
  }

  if (parsed.protocol !== "https:") {
    throw Object.assign(new Error("Apenas URLs HTTPS são permitidas"), {
      statusCode: 400,
    });
  }

  const hostname = parsed.hostname.toLowerCase();

  // SSRF prevention: disallow local/private IPs and hosts
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    /^(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|192\.168\.|0\.|::1|fe80:)/.test(
      hostname,
    )
  ) {
    throw Object.assign(new Error("Endereço não permitido"), {
      statusCode: 403,
    });
  }

  // 1. Google Slides
  if (hostname === "docs.google.com") {
    const match = parsed.pathname.match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/);
    if (!match || !match[1]) {
      throw Object.assign(
        new Error(
          "URL do Google Slides inválida. Use o link de compartilhamento ou apresentação.",
        ),
        { statusCode: 400 },
      );
    }
    const presentationId = match[1];
    return {
      source: "google_slides",
      embedUrl: `https://docs.google.com/presentation/d/${presentationId}/embed?start=false&loop=false&delayms=3000`,
      pdfExportUrl: `https://docs.google.com/presentation/d/${presentationId}/export/pdf`,
      titleSuggestion: "Apresentação Google Slides",
    };
  }

  // 2. Canva
  if (
    hostname === "canva.link" ||
    hostname === "www.canva.link" ||
    hostname === "canva.com" ||
    hostname === "www.canva.com"
  ) {
    let resolvedUrl = parsed;

    if (hostname === "canva.link" || hostname === "www.canva.link") {
      const slugMatch = parsed.pathname.match(/^\/([a-zA-Z0-9_-]{1,64})$/);
      if (!slugMatch || !slugMatch[1]) {
        throw Object.assign(new Error("Link curto do Canva inválido"), {
          statusCode: 400,
        });
      }
      const safeCanvaShortUrl = `https://canva.link/${encodeURIComponent(slugMatch[1])}`;
      try {
        const headRes = await fetch(safeCanvaShortUrl, {
          method: "HEAD",
          redirect: "follow",
          signal: AbortSignal.timeout(5000),
        });
        const target = new URL(headRes.url);
        if (
          target.hostname !== "canva.com" &&
          target.hostname !== "www.canva.com"
        ) {
          throw Object.assign(new Error("Redirecionamento não confiável"), {
            statusCode: 400,
          });
        }
        resolvedUrl = target;
      } catch (err: unknown) {
        if (err && typeof err === "object" && "statusCode" in err) throw err;
        throw Object.assign(new Error("Falha ao resolver link do Canva"), {
          statusCode: 400,
        });
      }
    }

    const match = resolvedUrl.pathname.match(
      /\/design\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)/,
    );
    if (!match || !match[1] || !match[2]) {
      throw Object.assign(
        new Error(
          "URL do Canva inválida. O link deve conter o identificador de design e visualização pública.",
        ),
        { statusCode: 400 },
      );
    }
    const designId = encodeURIComponent(match[1]);
    const viewKey = encodeURIComponent(match[2]);
    const embedUrl = `https://www.canva.com/design/${designId}/${viewKey}/view?embed`;

    // Verify accessibility of Canva Embed URL
    try {
      const probeRes = await fetch(
        `https://www.canva.com/design/${designId}/${viewKey}/view?embed`,
        {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(6000),
        },
      );
      if (probeRes.status === 403 || probeRes.url.includes("/login")) {
        throw Object.assign(
          new Error(
            "Acesso restrito: o design do Canva é privado ou exige login. Para apresentar, altere o compartilhamento para 'Link de visualização pública' ou baixe o PDF no Canva e envie o arquivo.",
          ),
          { statusCode: 403 },
        );
      }
      if (probeRes.status === 404) {
        throw Object.assign(
          new Error(
            "Design do Canva não encontrado. Verifique se o link está correto.",
          ),
          { statusCode: 404 },
        );
      }
    } catch (err: unknown) {
      if (err && typeof err === "object" && "statusCode" in err) throw err;
      // Network timeout or unreachable: proceed with embedUrl
    }

    return {
      source: "canva",
      embedUrl,
      titleSuggestion: "Apresentação Canva",
    };
  }

  throw Object.assign(
    new Error(
      "Domínio não suportado. Utilize links do Google Slides ou Canva.",
    ),
    { statusCode: 400 },
  );
}

export function registerPresentationImportRoutes(
  app: FastifyInstance,
  service: LivePresentationService,
  limiter: CriticalRateLimiter,
  storage?: S3StorageAdapter,
  converter: DocumentConverter = new SandboxedDocumentConverter(),
  moduleSettings?: ModuleSettingsService,
) {
  app.register(async (routes) => {
    routes.addContentTypeParser(
      [...formats.keys()],
      (_request, payload, done) => done(null, payload),
    );
    routes.setErrorHandler((error, _request, reply) => {
      const status =
        error instanceof z.ZodError
          ? 400
          : error instanceof DocumentConversionError
            ? error.statusCode
            : error instanceof PresentationNotFoundError
              ? 404
              : error instanceof Error &&
                  "statusCode" in error &&
                  typeof (error as any).statusCode === "number"
                ? ((error as any).statusCode as number)
                : 503;
      return reply.code(status).send({
        message:
          error instanceof DocumentConversionError
            ? error.message
            : error instanceof z.ZodError
              ? error.issues
                  .map((i) => `${i.path.join(".")}: ${i.message}`)
                  .join("; ")
              : error instanceof Error && "statusCode" in error
                ? error.message
                : status === 503
                  ? "Importação indisponível"
                  : "Documento ou requisição inválida",
      });
    });
    routes.post(
      "/api/presentations/import",
      { bodyLimit: maxBytes },
      async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        const quota = await limiter.consume(
          `presentation:import:${request.ip}`,
          3,
          60,
        );
        if (!quota.allowed)
          return reply
            .header("Retry-After", quota.retryAfterSeconds)
            .code(429)
            .send({ message: "Limite de importações excedido" });
        const { title } = z
          .object({ title: z.string().trim().min(2).max(150) })
          .parse(request.query);
        const contentType = request.headers["content-type"]
          ?.split(";")[0]
          ?.trim()
          ?.toLowerCase();
        const source = formats.get(
          contentType as Parameters<typeof formats.get>[0],
        );
        const workspaceId =
          typeof request.headers["x-workspace-id"] === "string"
            ? request.headers["x-workspace-id"]
            : undefined;
        if (
          source &&
          moduleSettings &&
          !moduleSettings.isSourceEnabled(source, workspaceId)
        )
          return reply.code(403).send({
            code: "PRESENTATION_SOURCE_DISABLED",
            message: "Fonte de apresentação desabilitada pelo administrador",
          });
        if (!source || !(request.body instanceof Readable))
          return reply.code(415).send({ message: "Envie PDF ou PPTX" });
        if (!storage)
          return reply.code(503).send({ message: "Storage indisponível" });
        const directory = await mkdtemp(join(tmpdir(), "meetstack-import-"));
        const id = randomUUID();
        const uploaded: string[] = [];
        let committed = false;
        try {
          let bytes = 0;
          let prefix = Buffer.alloc(0);
          await pipeline(
            Readable.from(request.body.iterator({ destroyOnReturn: false })),
            new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                bytes += chunk.length;
                if (bytes > maxBytes)
                  return callback(
                    Object.assign(new Error("Upload too large"), {
                      statusCode: 413,
                    }),
                  );
                if (prefix.length < 8)
                  prefix = Buffer.concat([
                    prefix,
                    chunk.subarray(0, 8 - prefix.length),
                  ]);
                callback(null, chunk);
              },
            }),
            createWriteStream(join(directory, `source.${source}`), {
              mode: 0o600,
            }),
            { signal: AbortSignal.timeout(60_000) },
          );
          if (
            !(source === "pdf"
              ? prefix.subarray(0, 5).toString() === "%PDF-"
              : prefix.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])))
          )
            return reply.code(415).send({ message: "Formato inválido" });
          const slides: {
            id: string;
            order: number;
            title: string;
            visualType: "image" | "markdown";
            imageUrl?: string;
            pageNumber?: number;
            sourceType?: "pdf" | "pptx";
            kind?: "title";
            block?: string;
            minute?: string;
            content?: string;
            showAudienceQr?: boolean;
            steps?: [];
          }[] = [createEntranceSlide(title) as any];
          await converter.convert(
            directory,
            source,
            async (path, pageNumber) => {
              const slideId = randomUUID();
              const key = `presentations/${id}/${slideId}.png`;
              uploaded.push(key);
              await storage.upload(key, createReadStream(path), {
                contentType: "image/png",
                contentLength: (await stat(path)).size,
              });
              slides.push({
                id: slideId,
                order: pageNumber,
                title: `${title} — ${pageNumber}`,
                visualType: "image",
                imageUrl: `/api/presentations/decks/${id}/slides/${slideId}/image`,
                pageNumber,
                sourceType: source,
                steps: [],
                content: "",
              });
            },
          );
          const result = await service.createDeck(
            {
              title,
              source,
              conversionStatus: "completed",
              offlineReady: true,
              slides,
            },
            id,
          );
          committed = true;
          return reply.code(201).send(result);
        } finally {
          if (!committed) {
            const cleanup = await Promise.allSettled(
              uploaded.map((key) => storage.delete(key)),
            );
            if (cleanup.some((result) => result.status === "rejected"))
              request.log.error("Presentation artifact cleanup failed");
          }
          await rm(directory, { recursive: true, force: true });
        }
      },
    );
    routes.post(
      "/api/presentations/import/external",
      async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        const quota = await limiter.consume(
          `presentation:import-external:${request.ip}`,
          10,
          60,
        );
        if (!quota.allowed) {
          return reply
            .header("Retry-After", quota.retryAfterSeconds)
            .code(429)
            .send({ message: "Limite de requisições excedido" });
        }

        const { title, url, mode } = z
          .object({
            title: z.string().trim().min(1).max(150).optional(),
            url: z.string().url().trim(),
            mode: z
              .enum(["auto", "slides", "embed"])
              .optional()
              .default("auto"),
          })
          .parse(request.body);

        const resolved = await resolveExternalPresentationUrl(url);
        const workspaceId =
          typeof request.headers["x-workspace-id"] === "string"
            ? request.headers["x-workspace-id"]
            : undefined;
        if (
          moduleSettings &&
          !moduleSettings.isSourceEnabled(resolved.source, workspaceId)
        )
          return reply.code(403).send({
            code: "PRESENTATION_SOURCE_DISABLED",
            message: "Fonte de apresentação desabilitada pelo administrador",
          });
        const finalTitle =
          title || resolved.titleSuggestion || "Apresentação Externa";

        const deckId = randomUUID();

        // 1. Google Slides: Attempt native slide extraction via PDF export if available
        if (
          resolved.source === "google_slides" &&
          mode !== "embed" &&
          resolved.pdfExportUrl &&
          storage
        ) {
          let exportedPdfBuffer: Buffer | null = null;
          const googleIdMatch = resolved.pdfExportUrl.match(
            /^https:\/\/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)\/export\/pdf$/,
          );
          if (googleIdMatch && googleIdMatch[1]) {
            const safeGoogleId = encodeURIComponent(googleIdMatch[1]);
            try {
              const headRes = await fetch(
                `https://docs.google.com/presentation/d/${safeGoogleId}/export/pdf`,
                {
                  method: "GET",
                  redirect: "follow",
                  signal: AbortSignal.timeout(15_000),
                },
              );
              if (headRes.status === 200) {
                const contentType = headRes.headers.get("content-type") || "";
                if (
                  contentType.includes("pdf") ||
                  contentType.includes("octet-stream") ||
                  contentType.includes("binary")
                ) {
                  const arrayBuf = await headRes.arrayBuffer();
                  const buf = Buffer.from(arrayBuf);
                  if (buf.subarray(0, 5).toString() === "%PDF-") {
                    exportedPdfBuffer = buf;
                  }
                }
              } else if (
                headRes.status === 401 ||
                headRes.status === 403 ||
                headRes.status === 404 ||
                (() => {
                  try {
                    return (
                      new URL(headRes.url).hostname === "accounts.google.com"
                    );
                  } catch {
                    return false;
                  }
                })()
              ) {
                throw Object.assign(
                  new Error(
                    "Acesso restrito: o documento do Google Slides não está público. Altere a permissão de compartilhamento para 'Qualquer pessoa com o link pode ver' ou use 'Arquivo → Fazer download → Documento PDF' e use a opção Enviar Arquivo.",
                  ),
                  { statusCode: 403 },
                );
              }
            } catch (err: unknown) {
              if (
                err &&
                typeof err === "object" &&
                "statusCode" in err &&
                (err as any).statusCode === 403
              ) {
                throw err;
              }
              if (mode === "slides") {
                throw Object.assign(
                  new Error(
                    "Não foi possível exportar os slides do Google Slides. Verifique a conexão e permissões.",
                  ),
                  { statusCode: 422 },
                );
              }
            }
          }

          if (exportedPdfBuffer) {
            const directory = await mkdtemp(
              join(tmpdir(), "meetstack-gslides-"),
            );
            const uploaded: string[] = [];
            let committed = false;
            try {
              await writeFile(join(directory, "source.pdf"), exportedPdfBuffer);
              const slides: {
                id: string;
                order: number;
                title: string;
                visualType: "image" | "markdown";
                imageUrl?: string;
                pageNumber?: number;
                sourceType?: "google_slides";
                kind?: "title";
                block?: string;
                minute?: string;
                content?: string;
                showAudienceQr?: boolean;
                steps?: [];
              }[] = [createEntranceSlide(finalTitle) as any];

              await converter.convert(
                directory,
                "pdf",
                async (path, pageNumber) => {
                  const slideId = randomUUID();
                  const key = `presentations/${deckId}/${slideId}.png`;
                  uploaded.push(key);
                  await storage.upload(key, createReadStream(path), {
                    contentType: "image/png",
                    contentLength: (await stat(path)).size,
                  });
                  slides.push({
                    id: slideId,
                    order: pageNumber,
                    title: `${finalTitle} — Slide ${pageNumber}`,
                    visualType: "image",
                    imageUrl: `/api/presentations/decks/${deckId}/slides/${slideId}/image`,
                    pageNumber,
                    sourceType: "google_slides",
                    steps: [],
                    content: "",
                  });
                },
              );

              if (slides.length > 0) {
                const deck = await service.createDeck(
                  {
                    title: finalTitle,
                    source: "google_slides",
                    sourceUrl: url,
                    capabilities: {
                      offline: true,
                      remoteControl: true,
                      laser: true,
                      spotlight: true,
                      fragments: false,
                      speakerNotes: true,
                      editableContent: false,
                      exportable: true,
                    },
                    conversionStatus: "completed",
                    offlineReady: true,
                    slides,
                  },
                  deckId,
                );
                committed = true;
                return reply.code(201).send(deck);
              }
            } finally {
              if (!committed) {
                await Promise.allSettled(
                  uploaded.map((k) => storage.delete(k)),
                );
              }
              await rm(directory, { recursive: true, force: true });
            }
          }
        }

        // 2. Embed Presentation fallback (Canva or Google Embed)
        const slideId = randomUUID();
        const deck = await service.createDeck(
          {
            title: finalTitle,
            source: resolved.source,
            sourceUrl: url,
            capabilities: getPresentationCapabilities(resolved.source),
            conversionStatus: "completed",
            offlineReady: false,
            slides: [
              {
                id: "slide-0-qr",
                order: 0,
                title: "Participe da Sessão ao Vivo",
                kind: "title",
                block: "Abertura",
                minute: "0:00",
                content:
                  "# Conecte seu Smartphone Agora\n### Aponte a câmera para o QR Code e participe da apresentação",
                visualType: "markdown",
                showAudienceQr: true,
                steps: [],
              },
              {
                id: slideId,
                order: 1,
                title: finalTitle,
                content: "",
                visualType: "embed",
                externalEmbedUrl: resolved.embedUrl,
                sourceType: resolved.source,
                steps: [],
              },
            ],
          },
          deckId,
        );

        return reply.code(201).send(deck);
      },
    );

    routes.get(
      "/api/presentations/decks/:id/slides/:slideId/image",
      async (request, reply) => {
        if (!storage)
          return reply.code(503).send({ message: "Storage indisponível" });
        const { id, slideId } = z
          .object({ id: z.string().uuid(), slideId: z.string().uuid() })
          .parse(request.params);
        const key = await service.publicSlideArtifact(id, slideId);
        const file = await storage.download(key);
        reply
          .type("image/png")
          .header("X-Content-Type-Options", "nosniff")
          .header("Cache-Control", "public, max-age=3600");
        if (file.contentLength !== undefined)
          reply.header("Content-Length", file.contentLength);
        return reply.send(file.body);
      },
    );

    routes.addContentTypeParser(
      "application/zip",
      { parseAs: "buffer" },
      (_req, body, done) => {
        done(null, body);
      },
    );

    routes.post(
      "/api/presentations/import/slidev",
      { bodyLimit: 150 * 1024 * 1024 },
      async (request, reply) => {
        const workspaceId =
          typeof request.headers["x-workspace-id"] === "string"
            ? request.headers["x-workspace-id"]
            : undefined;
        if (
          moduleSettings &&
          !moduleSettings.isSourceEnabled("slidev", workspaceId)
        )
          return reply.code(403).send({
            code: "PRESENTATION_SOURCE_DISABLED",
            message: "Fonte de apresentação desabilitada pelo administrador",
          });
        const contentType = String(request.headers["content-type"] || "");
        if (contentType.includes("application/zip")) {
          if (!storage) {
            return reply.code(503).send({ message: "Storage indisponível" });
          }
          const query = z
            .object({ title: z.string().min(1).max(200).optional() })
            .parse(request.query);
          const deckId = randomUUID();
          const workDir = await mkdtemp(join(tmpdir(), "meetstack-slidev-up-"));
          try {
            const zipPath = join(workDir, "bundle.zip");
            const extractDir = join(workDir, "extracted");
            const rawBody = request.body as Buffer;
            await writeFile(zipPath, rawBody);

            const { execFileSync } = await import("node:child_process");
            const { mkdirSync, readdirSync, readFileSync } =
              await import("node:fs");
            mkdirSync(extractDir, { recursive: true });
            execFileSync("unzip", ["-q", zipPath, "-d", extractDir]);

            const manifestPath = join(extractDir, "manifest.json");
            let title = query.title || "Slidev Presentation";
            let slidevVersion = "53.2.0";
            let slideCount = 1;
            let bridgeVersion: string | undefined;
            let hasBridge = false;

            const { parseSlidevManifest } =
              await import("@meetstack/module-live-presentations/server");
            try {
              const rawManifestText = readFileSync(manifestPath, "utf8");
              const manifest = parseSlidevManifest(rawManifestText);
              bridgeVersion = manifest.bridgeVersion;
              title = query.title || manifest.title;
              slidevVersion = manifest.slidevVersion;
              slideCount = manifest.slideCount;
              hasBridge = manifest.capabilities.navigation;
            } catch {
              // Compiled bundle without manifest.json
            }

            const distDir = join(extractDir, "dist");
            const uploadRecursive = async (dir: string, prefix: string) => {
              for (const entry of readdirSync(dir, { withFileTypes: true })) {
                const full = join(dir, entry.name);
                const rel = `${prefix}/${entry.name}`;
                if (entry.isDirectory()) {
                  await uploadRecursive(full, rel);
                } else if (entry.isFile()) {
                  await storage.upload(
                    `presentations/slidev/${deckId}/${rel}`,
                    readFileSync(full),
                  );
                }
              }
            };
            await uploadRecursive(distDir, "dist");

            const runtimeUrl = `/api/presentations/decks/${deckId}/runtime/`;
            const slides = Array.from(
              { length: Math.max(1, slideCount) },
              (_, idx) => ({
                id: randomUUID(),
                order: idx,
                title: idx === 0 ? title : `${title} — Slide ${idx + 1}`,
                content: "",
                visualType: "embed" as const,
                sourceType: "slidev" as const,
                externalEmbedUrl: runtimeUrl,
                showAudienceQr: idx === 0,
                steps: [],
              }),
            );
            const created = await service.createDeck(
              {
                title,
                source: "slidev",
                slidevBridgeVersion: bridgeVersion,
                slides,
              },
              deckId,
            );

            return reply.code(201).send({
              id: created.id,
              hostToken: created.hostToken,
              deck: created.deck,
              slidev: { slidevVersion, hasBridge, slideCount },
            });
          } finally {
            await rm(workDir, { recursive: true, force: true });
          }
        }

        const body = z
          .object({
            title: z.string().min(1).max(200),
            slideCount: z.number().int().positive().default(1),
            slidevVersion: z.string().default("53.2.0"),
            hasBridge: z.boolean().default(true),
            runtimeBaseUrl: z.string().optional(),
          })
          .parse(request.body);

        const deckId = randomUUID();
        const slideId = randomUUID();
        const deck = await service.createDeck(
          {
            title: body.title,
            source: "slidev",
            slides: [
              {
                id: randomUUID(),
                order: 0,
                title: body.title,
                content: "",
                visualType: "embed",
                sourceType: "slidev",
                externalEmbedUrl:
                  body.runtimeBaseUrl ||
                  `/api/presentations/decks/${deckId}/runtime/index.html`,
                showAudienceQr: true,
                steps: [],
              },
              {
                id: slideId,
                order: 1,
                title: `${body.title} (Slidev v${body.slidevVersion})`,
                content: "",
                visualType: "embed",
                sourceType: "slidev",
                externalEmbedUrl:
                  body.runtimeBaseUrl ||
                  `/api/presentations/decks/${deckId}/runtime/index.html`,
                steps: [],
              },
            ],
          },
          deckId,
        );

        return reply.code(201).send({
          deck,
          slidev: {
            slidevVersion: body.slidevVersion,
            hasBridge: body.hasBridge,
            slideCount: body.slideCount,
          },
        });
      },
    );

    routes.get(
      "/api/presentations/decks/:id/runtime/*",
      async (request, reply) => {
        if (!storage) {
          return reply.code(503).send({ message: "Storage indisponível" });
        }
        const { id } = z
          .object({ id: z.string().uuid() })
          .parse(request.params);
        const wildcard = String(
          (request.params as Record<string, unknown>)["*"] || "index.html",
        );
        const safePath =
          wildcard.replace(/\.\./g, "").replace(/^\/+/, "") || "index.html";
        const key = `presentations/slidev/${id}/dist/${safePath}`;

        try {
          const file = await storage.download(key);
          const ext = safePath.split(".").pop()?.toLowerCase() || "html";
          const mimeMap: Record<string, string> = {
            html: "text/html; charset=utf-8",
            js: "application/javascript; charset=utf-8",
            mjs: "application/javascript; charset=utf-8",
            css: "text/css; charset=utf-8",
            svg: "image/svg+xml",
            png: "image/png",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            webp: "image/webp",
            woff: "font/woff",
            woff2: "font/woff2",
            json: "application/json; charset=utf-8",
            mp4: "video/mp4",
            webm: "video/webm",
            mp3: "audio/mpeg",
          };
          reply
            .removeHeader("X-Frame-Options")
            .type(mimeMap[ext] || "application/octet-stream")
            .header("X-Content-Type-Options", "nosniff")
            .header("Cross-Origin-Resource-Policy", "cross-origin")
            .header(
              "Content-Security-Policy",
              "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https:; frame-ancestors *;",
            )
            .header(
              "Cache-Control",
              ext === "html"
                ? "no-cache"
                : "public, max-age=31536000, immutable",
            );
          if (ext === "html") {
            let rawHtml: string;
            if (Buffer.isBuffer(file.body)) {
              rawHtml = file.body.toString("utf8");
            } else if (
              typeof (
                file.body as {
                  transformToString?: (enc: string) => Promise<string>;
                }
              ).transformToString === "function"
            ) {
              rawHtml = await (
                file.body as {
                  transformToString: (enc: string) => Promise<string>;
                }
              ).transformToString("utf8");
            } else {
              const chunks: Buffer[] = [];
              for await (const chunk of file.body as AsyncIterable<
                Uint8Array | string
              >) {
                chunks.push(
                  typeof chunk === "string"
                    ? Buffer.from(chunk)
                    : Buffer.from(chunk),
                );
              }
              rawHtml = Buffer.concat(chunks).toString("utf8");
            }
            if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
              return reply.code(400).send({ message: "Invalid deck ID" });
            }
            const safeDeckId = encodeURIComponent(id);
            const html = rawHtml.replace(
              "<head>",
              `<head><base href="/api/presentations/decks/${safeDeckId}/runtime/">`,
            );
            return reply.send(html);
          }
          return reply.send(file.body);
        } catch {
          return reply.code(404).send({ message: "Runtime asset not found" });
        }
      },
    );
  });
}
