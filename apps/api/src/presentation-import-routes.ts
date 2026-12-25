import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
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
  computeConversionParamsHash,
  PresentationNotFoundError,
  type BackgroundJobEngine,
  type ConversionCacheRepository,
  type S3StorageAdapter,
  type ModuleSettingsService,
} from "@meetstack/core/server";
import {
  DOCUMENT_CONVERTER_VERSION,
  DocumentConversionError,
  SandboxedDocumentConverter,
  type DocumentConverter,
  type LivePresentationService,
} from "@meetstack/module-live-presentations/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import { resolveJobScope } from "./job-routes.js";
import {
  assertSafePublicUrl,
  safeFetchWithRedirectValidation,
} from "./security/ssrf-guard.js";
import {
  extractZipSafely,
  inspectZipBuffer,
  ZipValidationError,
} from "./security/zip-guard.js";
import { prepareSlidevRuntimeHtml } from "./security/slidev-runtime-html.js";
import {
  SlidevBundleValidationError,
  validateSlidevArchiveEntries,
} from "@meetstack/module-live-presentations/server";

const maxBytes = 15 * 1024 * 1024;

// Static types a Slidev `--base ./` build emits. Anything else (e.g. `.xml`,
// `.xhtml`, extensionless files) is rejected so the runtime route can never
// serve an attacker-chosen document type from the MeetStack origin.
const slidevRuntimeTypes: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "application/javascript; charset=utf-8",
  mjs: "application/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  wasm: "application/wasm",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
};
const runtimeExtension = (path: string) =>
  /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();

// Every runtime response is sandboxed (opaque origin, no same-origin access).
// Only HTML may run scripts; an uploaded SVG or other file opened top-level
// can never execute in, or read from, the MeetStack origin.
const runtimeCsp = (allowScripts: boolean) =>
  `sandbox${allowScripts ? " allow-scripts" : ""}; default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self';`;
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
  const parsed = await assertSafePublicUrl(rawUrl);
  const hostname = parsed.hostname.toLowerCase();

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
        const { finalUrl: target } = await safeFetchWithRedirectValidation(
          safeCanvaShortUrl,
          {
            method: "HEAD",
            signal: AbortSignal.timeout(5000),
          },
        );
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
      const { response: probeRes, finalUrl: probeFinalUrl } =
        await safeFetchWithRedirectValidation(
          `https://www.canva.com/design/${designId}/${viewKey}/view?embed`,
          {
            method: "GET",
            signal: AbortSignal.timeout(6000),
          },
        );
      if (
        probeRes.status === 403 ||
        probeFinalUrl.toString().includes("/login")
      ) {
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

function buildStagingKey(
  workspaceId: string,
  ownerId: string,
  stagingId: string,
  source: "pdf" | "pptx",
): string {
  const safeWorkspace = createHash("sha256")
    .update(workspaceId)
    .digest("hex")
    .slice(0, 16);
  const safeOwner = createHash("sha256")
    .update(ownerId)
    .digest("hex")
    .slice(0, 16);
  return `staging/jobs/${safeWorkspace}/${safeOwner}/${stagingId}/source.${source}`;
}

export function registerPresentationImportRoutes(
  app: FastifyInstance,
  service: LivePresentationService,
  limiter: CriticalRateLimiter,
  storage?: S3StorageAdapter,
  converter: DocumentConverter = new SandboxedDocumentConverter(),
  moduleSettings?: ModuleSettingsService,
  jobEngine?: BackgroundJobEngine,
  conversionCache?: ConversionCacheRepository,
) {
  if (jobEngine && storage) {
    const handleDocumentImportJob = async (ctx: {
      job: {
        id: string;
        ownerId: string;
        workspaceId: string;
        payload: Record<string, unknown>;
      };
      signal: AbortSignal;
      updateProgress: (
        progress: number | null,
        currentStage: string | null,
      ) => Promise<void>;
    }) => {
      const stagingKey =
        typeof ctx.job.payload.stagingKey === "string"
          ? ctx.job.payload.stagingKey
          : "";
      const legacyDirectory = String(ctx.job.payload.directory || "");
      const title = String(ctx.job.payload.title || "Apresentação");
      const source = ctx.job.payload.source as "pdf" | "pptx";
      const contentHash = String(ctx.job.payload.contentHash || "");
      const deckId = (
        typeof ctx.job.payload.deckId === "string"
          ? ctx.job.payload.deckId
          : randomUUID()
      ) as ReturnType<typeof randomUUID>;
      const uploaded: string[] = [];
      let committed = false;
      let workDir = "";

      try {
        // Execution idempotency: if a previous attempt already committed this deckId
        // before crashing right before markCompleted, return it without duplicating.
        const existingDeck = await service.getDeck(deckId).catch(() => null);
        if (existingDeck && existingDeck.conversionStatus === "completed") {
          committed = true;
          return {
            deckId: existingDeck.id,
            title: existingDeck.title,
            slideCount: existingDeck.slides.length,
            cacheHit: false,
            idempotentReplay: true,
          };
        }

        const paramsHash = computeConversionParamsHash({
          maxDimension: 1920,
          source,
        });
        if (conversionCache && contentHash) {
          const cached = await conversionCache.lookup({
            workspaceId: ctx.job.workspaceId,
            ownerId: ctx.job.ownerId,
            contentHash,
            format: source,
            converterVersion: DOCUMENT_CONVERTER_VERSION,
            paramsHash,
          });
          if (cached && cached.artifactKeys.length > 0) {
            await ctx.updateProgress(90, "reusing_cached_conversion");
            const slides = [
              createEntranceSlide(title) as any,
              ...cached.artifactKeys.map((key, idx) => {
                const slideId =
                  key
                    .split("/")
                    .pop()
                    ?.replace(/\.png$/, "") || randomUUID();
                return {
                  id: slideId,
                  order: idx + 1,
                  title: `${title} — ${idx + 1}`,
                  visualType: "image" as const,
                  imageUrl: `/api/presentations/decks/${cached.metadata.deckId ?? deckId}/slides/${slideId}/image`,
                  pageNumber: idx + 1,
                  sourceType: source,
                  steps: [],
                  content: "",
                };
              }),
            ];
            const result = await service.createDeck(
              {
                title,
                source,
                conversionStatus: "completed",
                offlineReady: true,
                slides,
              },
              deckId,
            );
            committed = true;
            return {
              deckId: result.id,
              title: result.deck.title,
              slideCount: result.deck.slides.length,
              cacheHit: true,
            };
          }
        }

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

        let directory = legacyDirectory;
        if (stagingKey) {
          await ctx.updateProgress(5, "downloading_staged_source");
          workDir = await mkdtemp(join(tmpdir(), "meetstack-job-"));
          const sourcePath = join(workDir, `source.${source}`);
          const downloaded = await storage.download(stagingKey, {
            signal: ctx.signal,
          });
          if (!downloaded) {
            throw Object.assign(
              new Error("Arquivo de staging não encontrado no storage"),
              { statusCode: 404, code: "STAGING_OBJECT_MISSING" },
            );
          }
          const verifyHash = createHash("sha256");
          await pipeline(
            downloaded.body,
            new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                verifyHash.update(chunk);
                callback(null, chunk);
              },
            }),
            createWriteStream(sourcePath, { mode: 0o600 }),
            { signal: ctx.signal },
          );
          const actualHash = verifyHash.digest("hex");
          if (contentHash && actualHash !== contentHash) {
            throw Object.assign(
              new Error(
                "Integridade do arquivo de staging comprometida (SHA-256)",
              ),
              { statusCode: 422, code: "STAGING_CHECKSUM_MISMATCH" },
            );
          }
          directory = workDir;
        } else if (
          !directory ||
          !existsSync(join(directory, `source.${source}`))
        ) {
          throw Object.assign(
            new Error("Arquivo de origem indisponível para processamento"),
            { statusCode: 410, code: "SOURCE_FILE_MISSING" },
          );
        }

        const pageCount = await converter.convert(
          directory,
          source,
          async (path, pageNumber) => {
            const slideId = randomUUID();
            const key = `presentations/${deckId}/${slideId}.png`;
            uploaded.push(key);
            await storage.upload(key, createReadStream(path), {
              contentType: "image/png",
              contentLength: (await stat(path)).size,
              signal: ctx.signal,
            });
            slides.push({
              id: slideId,
              order: pageNumber,
              title: `${title} — ${pageNumber}`,
              visualType: "image",
              imageUrl: `/api/presentations/decks/${deckId}/slides/${slideId}/image`,
              pageNumber,
              sourceType: source,
              steps: [],
              content: "",
            });
          },
          {
            signal: ctx.signal,
            onProgress: async (page, totalPages, stage) => {
              const pct =
                totalPages > 0
                  ? Math.min(99, Math.round((page / totalPages) * 100))
                  : null;
              await ctx.updateProgress(pct, stage);
            },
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
          deckId,
        );
        committed = true;

        if (conversionCache && contentHash) {
          await conversionCache.save({
            workspaceId: ctx.job.workspaceId,
            ownerId: ctx.job.ownerId,
            contentHash,
            format: source,
            converterVersion: DOCUMENT_CONVERTER_VERSION,
            paramsHash,
            artifactKeys: uploaded,
            slideCount: pageCount,
            metadata: { deckId: result.id },
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          });
        }

        return {
          deckId: result.id,
          title: result.deck.title,
          slideCount: result.deck.slides.length,
          cacheHit: false,
        };
      } finally {
        if (!committed && uploaded.length > 0) {
          await Promise.allSettled(uploaded.map((key) => storage.delete(key)));
        }
        if (workDir) {
          await rm(workDir, { recursive: true, force: true });
        }
        if (legacyDirectory) {
          await rm(legacyDirectory, { recursive: true, force: true });
        }
        if (committed && stagingKey) {
          await storage.delete(stagingKey).catch(() => {});
        }
      }
    };

    jobEngine.registerHandler(
      "presentation.import.pdf",
      handleDocumentImportJob,
    );
    jobEngine.registerHandler(
      "presentation.import.pptx",
      handleDocumentImportJob,
    );
  }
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
        const { title, async: asyncMode } = z
          .object({
            title: z.string().trim().min(2).max(150),
            async: z.enum(["true", "false"]).optional(),
          })
          .parse(request.query);
        const preferAsync =
          asyncMode === "true" ||
          String(request.headers.prefer || "").includes("respond-async");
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
        let handedOffToJob = false;
        try {
          let bytes = 0;
          let prefix = Buffer.alloc(0);
          const hash = createHash("sha256");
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
                hash.update(chunk);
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

          const contentHash = hash.digest("hex");
          if (preferAsync && jobEngine) {
            const scope = resolveJobScope(request);
            const idempotencyHeader =
              typeof request.headers["idempotency-key"] === "string"
                ? request.headers["idempotency-key"].trim().slice(0, 128)
                : undefined;
            const stagingId = randomUUID();
            const stagingKey = buildStagingKey(
              scope.workspaceId,
              scope.ownerId,
              stagingId,
              source,
            );
            const sourcePath = join(directory, `source.${source}`);
            // Durable staging in RustFS BEFORE returning 202 Accepted
            await storage.upload(stagingKey, createReadStream(sourcePath), {
              contentType: contentType!,
              contentLength: bytes,
              metadata: {
                sha256: contentHash,
                workspaceId: scope.workspaceId,
                ownerId: scope.ownerId,
                source,
                deckId: id,
              },
            });
            try {
              const { job, deduplicated } = await jobEngine.enqueue({
                type:
                  source === "pptx"
                    ? "presentation.import.pptx"
                    : "presentation.import.pdf",
                ownerId: scope.ownerId,
                workspaceId: scope.workspaceId,
                idempotencyKey: idempotencyHeader,
                payload: {
                  stagingKey,
                  title,
                  source,
                  contentHash,
                  byteLength: bytes,
                  deckId: id,
                },
              });
              if (deduplicated) {
                // Compensate duplicate upload immediately so no orphan staging object remains
                await storage.delete(stagingKey).catch(() => {});
              }
              // Local /tmp directory is always cleaned up in finally (source is durable in RustFS)
              handedOffToJob = false;
              return reply.code(202).send({
                jobId: job.id,
                status: job.status,
                pollUrl: `/api/jobs/${job.id}`,
                cancelUrl: `/api/jobs/${job.id}/cancel`,
              });
            } catch (enqueueErr) {
              // Compensate staging object if PostgreSQL enqueue fails (non-atomic boundary)
              await storage.delete(stagingKey).catch(() => {});
              throw enqueueErr;
            }
          }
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
          if (!committed && !handedOffToJob) {
            const cleanup = await Promise.allSettled(
              uploaded.map((key) => storage.delete(key)),
            );
            if (cleanup.some((result) => result.status === "rejected"))
              request.log.error("Presentation artifact cleanup failed");
          }
          if (!handedOffToJob) {
            await rm(directory, { recursive: true, force: true });
          }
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
              const { response: headRes, finalUrl: headFinalUrl } =
                await safeFetchWithRedirectValidation(
                  `https://docs.google.com/presentation/d/${safeGoogleId}/export/pdf`,
                  {
                    method: "GET",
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
                  if (arrayBuf.byteLength > maxBytes) {
                    throw Object.assign(
                      new Error("PDF exportado excede o limite de 15 MB"),
                      { statusCode: 413 },
                    );
                  }
                  const buf = Buffer.from(arrayBuf);
                  if (buf.subarray(0, 5).toString() === "%PDF-") {
                    exportedPdfBuffer = buf;
                  }
                }
              } else if (
                headRes.status === 401 ||
                headRes.status === 403 ||
                headRes.status === 404 ||
                headFinalUrl.hostname === "accounts.google.com"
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
        const slidevQuota = await limiter.consume(
          `presentation:import:slidev:${request.ip}`,
          10,
          300,
        );
        if (!slidevQuota.allowed) {
          return reply
            .code(429)
            .header("Retry-After", String(slidevQuota.retryAfterSeconds))
            .send({
              code: "IMPORT_RATE_LIMITED",
              message:
                "Limite de importações Slidev atingido. Tente novamente em instantes.",
            });
        }
        const contentType = String(request.headers["content-type"] || "");
        if (contentType.includes("application/zip")) {
          if (!storage) {
            return reply.code(503).send({ message: "Storage indisponível" });
          }
          const query = z
            .object({
              title: z.string().trim().min(1).max(200).optional(),
              filename: z.string().trim().max(255).optional(),
            })
            .parse(request.query);
          const deckId = randomUUID();
          const workDir = await mkdtemp(join(tmpdir(), "meetstack-slidev-up-"));
          const uploaded: string[] = [];
          let committed = false;
          try {
            const extractDir = join(workDir, "extracted");
            const rawBody = request.body as Buffer;
            try {
              const entries = inspectZipBuffer(rawBody);
              validateSlidevArchiveEntries(
                entries.map((entry) => ({
                  path: entry.name,
                  uncompressedSize: entry.uncompressedSize,
                  isSymlink: entry.isSymlink,
                })),
                rawBody.length,
              );
              await extractZipSafely(rawBody, extractDir);
            } catch (zipErr) {
              if (zipErr instanceof ZipValidationError) {
                return reply.code(zipErr.statusCode).send({
                  code: zipErr.code,
                  message: zipErr.message,
                });
              }
              if (zipErr instanceof SlidevBundleValidationError) {
                return reply.code(zipErr.statusCode).send({
                  code: zipErr.code,
                  message: zipErr.message,
                });
              }
              throw zipErr;
            }

            const { readdirSync, readFileSync } = await import("node:fs");

            const manifestPath = join(extractDir, "manifest.json");
            let manifestTitle: string | undefined;
            let slidevVersion = "53.2.0";
            let slideCount = 1;
            let bridgeVersion: string | undefined;
            let hasBridge = false;

            const { parseSlidevManifest, resolveSlidevMetadata } =
              await import("@meetstack/module-live-presentations/server");
            try {
              const rawManifestText = readFileSync(manifestPath, "utf8");
              const manifest = parseSlidevManifest(rawManifestText);
              bridgeVersion = manifest.bridgeVersion;
              manifestTitle = manifest.title;
              slidevVersion = manifest.slidevVersion;
              slideCount = manifest.slideCount;
              hasBridge = manifest.capabilities.navigation;
            } catch {
              // Compiled bundle without manifest.json
            }

            let indexHtml: string | undefined;
            try {
              indexHtml = readFileSync(
                join(extractDir, "dist", "index.html"),
                "utf8",
              );
            } catch {
              // Optional
            }

            let slidesMarkdown: string | undefined;
            try {
              slidesMarkdown = readFileSync(
                join(extractDir, "slides.md"),
                "utf8",
              );
            } catch {
              // Compiled bundles usually omit slides.md
            }

            const detected = resolveSlidevMetadata({
              manifestTitle,
              indexHtml,
              slidesMarkdown,
              filename: query.filename,
            });
            const title = query.title || detected.title;
            const titleSource = query.title ? "manual" : detected.titleSource;

            const distDir = join(extractDir, "dist");
            if (!existsSync(distDir)) {
              return reply.code(400).send({
                code: "SLIDEV_DIST_MISSING",
                message:
                  "O pacote Slidev ZIP não contém o diretório dist/ compilado. Gere o pacote com pnpm slidev:pack ou slidev build.",
              });
            }
            const distFiles: string[] = [];
            const collect = (dir: string, prefix: string) => {
              for (const entry of readdirSync(dir, { withFileTypes: true })) {
                const rel = `${prefix}/${entry.name}`;
                if (entry.isDirectory()) collect(join(dir, entry.name), rel);
                // Slidev emits Netlify deployment metadata. The MeetStack runtime
                // does not serve or apply it.
                else if (entry.isFile() && rel !== "dist/_redirects")
                  distFiles.push(rel);
              }
            };
            collect(distDir, "dist");
            const disallowed = distFiles.filter(
              (rel) => !slidevRuntimeTypes[runtimeExtension(rel) ?? ""],
            );
            if (disallowed.length > 0) {
              return reply.code(400).send({
                code: "SLIDEV_FILE_TYPE_NOT_ALLOWED",
                message: `Tipo de arquivo não permitido no pacote Slidev: ${disallowed.slice(0, 5).join(", ")}`,
              });
            }
            const streamThresholdBytes = 256 * 1024;
            for (const rel of distFiles) {
              const key = `presentations/slidev/${deckId}/${rel}`;
              uploaded.push(key);
              const fullPath = join(extractDir, rel);
              const fileStat = await stat(fullPath);
              const ext = runtimeExtension(rel);
              const body =
                fileStat.size > streamThresholdBytes
                  ? createReadStream(fullPath)
                  : readFileSync(fullPath);
              await storage.upload(key, body, {
                contentType: ext ? slidevRuntimeTypes[ext] : undefined,
                contentLength: fileStat.size,
              });
            }

            const runtimeUrl = `/api/presentations/decks/${deckId}/runtime/`;
            const slides = [
              createEntranceSlide(title),
              ...Array.from({ length: Math.max(1, slideCount) }, (_, idx) => ({
                id: randomUUID(),
                order: idx + 1,
                title: idx === 0 ? title : `${title} — Slide ${idx + 1}`,
                content: "",
                visualType: "embed" as const,
                sourceType: "slidev" as const,
                externalEmbedUrl: runtimeUrl,
                showAudienceQr: false,
                steps: [],
              })),
            ];
            const created = await service.createDeck(
              {
                title,
                source: "slidev",
                slidevBridgeVersion: bridgeVersion,
                slides,
              },
              deckId,
            );

            committed = true;
            return reply.code(201).send({
              id: created.id,
              hostToken: created.hostToken,
              deck: created.deck,
              slidev: { slidevVersion, hasBridge, slideCount, titleSource },
            });
          } finally {
            // Roll back partial uploads only when the import did not commit;
            // on success the runtime assets must stay in storage.
            if (!committed && uploaded.length > 0) {
              const cleanup = await Promise.allSettled(
                uploaded.map((key) => storage.delete(key)),
              );
              if (cleanup.some((result) => result.status === "rejected"))
                request.log.error("Slidev partial upload cleanup failed");
            }
            await rm(workDir, { recursive: true, force: true });
          }
        }

        const body = z
          .object({
            title: z.string().min(1).max(200),
            slideCount: z.number().int().positive().max(500).default(1),
            slidevVersion: z.string().default("53.2.0"),
            hasBridge: z.boolean().default(true),
            runtimeBaseUrl: z.string().trim().max(2048).optional(),
          })
          .parse(request.body);

        let validatedRuntimeUrl: string | undefined;
        if (body.runtimeBaseUrl) {
          const rawUrl = body.runtimeBaseUrl;
          if (/[\r\n\0\\]/.test(rawUrl)) {
            return reply.code(400).send({
              code: "INVALID_RUNTIME_URL",
              message: "URL de runtime Slidev inválida",
            });
          }
          if (rawUrl.startsWith("/")) {
            if (rawUrl.startsWith("//") || rawUrl.includes("..")) {
              return reply.code(400).send({
                code: "INVALID_RUNTIME_URL",
                message: "Caminho relativo de runtime Slidev inválido",
              });
            }
            validatedRuntimeUrl = rawUrl;
          } else {
            let parsedUrl: URL;
            try {
              parsedUrl = new URL(rawUrl);
            } catch {
              return reply.code(400).send({
                code: "INVALID_RUNTIME_URL",
                message: "URL de runtime Slidev malformada",
              });
            }
            if (
              parsedUrl.protocol !== "http:" &&
              parsedUrl.protocol !== "https:"
            ) {
              return reply.code(400).send({
                code: "INVALID_RUNTIME_URL",
                message: "Protocolo de runtime Slidev não permitido",
              });
            }
            const host = parsedUrl.hostname
              .replace(/^\[|\]$/g, "")
              .toLowerCase();
            if (
              host.startsWith("169.254.") ||
              host === "metadata.google.internal" ||
              host === "fd00:ec2::254" ||
              host === "::ffff:a9fe:a9fe"
            ) {
              return reply.code(400).send({
                code: "INVALID_RUNTIME_URL",
                message:
                  "URL de metadados de nuvem bloqueada por política SSRF",
              });
            }
            if (parsedUrl.username || parsedUrl.password) {
              return reply.code(400).send({
                code: "INVALID_RUNTIME_URL",
                message: "Credenciais embutidas na URL não são permitidas",
              });
            }
            validatedRuntimeUrl = parsedUrl.toString();
          }
        }

        const deckId = randomUUID();
        const slideId = randomUUID();
        const effectiveRuntimeUrl =
          validatedRuntimeUrl ||
          `/api/presentations/decks/${deckId}/runtime/index.html`;
        const deck = await service.createDeck(
          {
            title: body.title,
            source: "slidev",
            slides: [
              createEntranceSlide(body.title),
              {
                id: randomUUID(),
                order: 1,
                title: body.title,
                content: "",
                visualType: "embed",
                sourceType: "slidev",
                externalEmbedUrl: effectiveRuntimeUrl,
                showAudienceQr: false,
                steps: [],
              },
              {
                id: slideId,
                order: 2,
                title: `${body.title} (Slidev v${body.slidevVersion})`,
                content: "",
                visualType: "embed",
                sourceType: "slidev",
                externalEmbedUrl: effectiveRuntimeUrl,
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
      "/api/presentations/decks/:id/runtime/:capability/*",
      async (request, reply) => {
        if (!storage) {
          return reply.code(503).send({ message: "Storage indisponível" });
        }
        const { id, capability } = z
          .object({ id: z.string().uuid(), capability: z.string().max(64) })
          .parse(request.params);
        if (!(await service.verifySlidevRuntimeAccess(id, capability))) {
          return reply.code(403).send({ message: "Acesso ao runtime negado" });
        }
        const wildcard = String(
          (request.params as Record<string, unknown>)["*"] || "index.html",
        );
        const safePath =
          wildcard.replace(/\.\./g, "").replace(/^\/+/, "") || "index.html";
        const ext = runtimeExtension(safePath);
        const type = ext && slidevRuntimeTypes[ext];
        if (!type) {
          return reply.code(404).send({ message: "Runtime asset not found" });
        }
        const key = `presentations/slidev/${id}/dist/${safePath}`;

        try {
          const file = await storage.download(key);
          reply
            .removeHeader("X-Frame-Options")
            .type(type)
            .header("X-Content-Type-Options", "nosniff")
            .header("Cross-Origin-Resource-Policy", "cross-origin")
            // The sandboxed runtime has an opaque origin ("null"), and module
            // scripts are CORS requests: without this they are blocked.
            .header("Access-Control-Allow-Origin", "*")
            .header("Content-Security-Policy", runtimeCsp(ext === "html"))
            // The URL carries a capability: keep it out of shared caches.
            .header(
              "Cache-Control",
              ext === "html"
                ? "no-cache"
                : "private, max-age=31536000, immutable",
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
            // id is a UUID and capability matched the base64url HMAC pattern.
            const html = prepareSlidevRuntimeHtml(
              rawHtml,
              `/api/presentations/decks/${id}/runtime/${capability}/`,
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
