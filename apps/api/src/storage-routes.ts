import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  STORAGE_MAX_BYTES,
  StorageContentTypeSchema,
  StorageUploadSchema,
  StorageScopeSchema,
  StoragePageSchema,
} from "@meetstack/contracts";
import type {
  StorageFile,
  StorageFileRepository,
  S3StorageAdapter,
} from "@meetstack/core/server";
import {
  PresentationAccessError,
  type LivePresentationService,
} from "@meetstack/module-live-presentations/server";
import {
  RaffleAccessError,
  type LiveRaffleService,
} from "@meetstack/module-live-raffle/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

class StorageRequestError extends Error {
  constructor(readonly statusCode: number) {
    super("Solicitação de arquivo recusada");
  }
}
const fileId = (request: FastifyRequest) =>
  z.object({ id: z.string().uuid() }).parse(request.params).id;
const tokenOf = (request: FastifyRequest) =>
  request.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
const fileUrl = (id: string) => `/api/storage/files/${id}`;
const metadata = (file: StorageFile) => ({
  id: file.id,
  tool: file.tool,
  sessionCode: file.sessionCode,
  filename: file.filename,
  contentType: file.contentType,
  sizeBytes: file.sizeBytes,
  sha256: file.sha256,
  status: file.status,
  createdAt: file.createdAt,
  updatedAt: file.updatedAt,
  url: fileUrl(file.id),
});

function matchesType(prefix: Buffer, contentType: string) {
  switch (contentType) {
    case "image/png":
      return prefix
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/jpeg":
      return prefix.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    case "image/gif":
      return ["GIF87a", "GIF89a"].includes(
        prefix.subarray(0, 6).toString("ascii"),
      );
    case "image/webp":
      return (
        prefix.subarray(0, 4).toString("ascii") === "RIFF" &&
        prefix.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "application/pdf":
      return prefix.subarray(0, 5).toString("ascii") === "%PDF-";
    default:
      return false;
  }
}

export function registerStorageRoutes(
  app: FastifyInstance,
  options: {
    storage?: S3StorageAdapter;
    repository: StorageFileRepository;
    presentations: LivePresentationService;
    raffle: LiveRaffleService;
    limiter: CriticalRateLimiter;
  },
) {
  const { repository, presentations, raffle, limiter } = options;
  app.register(async (routes) => {
    routes.addContentTypeParser(
      [...StorageContentTypeSchema.options, "application/octet-stream"],
      (_request, payload, done) => done(null, payload),
    );
    routes.addHook("onRequest", async (_request, reply) => {
      reply.header("Cache-Control", "no-store");
    });
    routes.setErrorHandler((error, _request, reply) => {
      const status =
        error instanceof StorageRequestError ||
        error instanceof PresentationAccessError ||
        error instanceof RaffleAccessError
          ? error.statusCode
          : error instanceof z.ZodError ||
              (error instanceof Error &&
                "code" in error &&
                error.code === "FST_ERR_CTP_INVALID_JSON_BODY")
            ? 400
            : error instanceof Error && error.name === "AbortError"
              ? 408
              : error instanceof Error &&
                  "code" in error &&
                  typeof error.code === "string" &&
                  error.code.startsWith("FST_ERR_CTP_")
                ? ((error as { statusCode?: number }).statusCode ?? 400)
                : 503;
      if (status === 401) reply.header("WWW-Authenticate", "Bearer");
      if (status === 413 || status === 408) reply.header("Connection", "close");
      return reply
        .code(status)
        .send({ message: "Solicitação de arquivo recusada" });
    });
    function storage() {
      if (!options.storage) throw new StorageRequestError(503);
      return options.storage;
    }
    async function authorize(
      request: FastifyRequest,
      scope: z.infer<typeof StorageScopeSchema>,
    ) {
      const token = tokenOf(request);
      if (!token) throw new StorageRequestError(401);
      if (scope.tool === "live-presentations")
        await presentations.authorize(scope.sessionCode, token);
      else await raffle.authorize(scope.sessionCode, token);
      return createHash("sha256").update(token).digest("hex");
    }
    async function owned(request: FastifyRequest, file: StorageFile) {
      const hash = await authorize(request, StorageScopeSchema.parse(file));
      if (
        !timingSafeEqual(
          Buffer.from(hash, "hex"),
          Buffer.from(file.ownerTokenHash, "hex"),
        )
      )
        throw new StorageRequestError(403);
    }
    async function quota(request: FastifyRequest, key: string, limit: number) {
      const result = await limiter.consume(
        `storage:${key}:${request.ip}`,
        limit,
        60,
      );
      if (!result.allowed) throw new StorageRequestError(429);
    }
    async function find(request: FastifyRequest, includeDeleted = false) {
      const file = await repository.find(fileId(request));
      if (!file || (!includeDeleted && file.status === "deleted"))
        throw new StorageRequestError(404);
      return file;
    }
    routes.post(
      "/api/storage/upload",
      {
        onRequest: async (_request, _reply) => {
          // Minimal onRequest: do not validate tokens here. Let the route handler's
          // authorize() function return the correct status codes (401 for missing,
          // 403 for invalid/foreign, 503 for disabled storage).  Keeping this hook
          // thin ensures authorize() always gets called and can determine the right
          // error code for each scenario.
        },
      },
      async (request, reply) => {
        const input = StorageUploadSchema.parse(request.query);
        const ownerTokenHash = await authorize(request, input);
        const parsedType = StorageContentTypeSchema.safeParse(
          request.headers["content-type"],
        );
        if (!parsedType.success) throw new StorageRequestError(415);
        const contentType = parsedType.data;
        if (!(request.body instanceof Readable))
          throw new StorageRequestError(400);
        const directory = await mkdtemp(join(tmpdir(), "meetstack-upload-"));
        const path = join(directory, "content");
        const hash = createHash("sha256");
        let sizeBytes = 0;
        let prefix = Buffer.alloc(0);
        const abortController = new AbortController();
        const onRequestClose = () => {
          if (!request.raw.complete) abortController.abort();
        };
        request.raw.once("close", onRequestClose);
        try {
          await pipeline(
            Readable.from(request.body.iterator({ destroyOnReturn: false })),
            new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                sizeBytes += chunk.length;
                if (sizeBytes > STORAGE_MAX_BYTES)
                  return callback(new StorageRequestError(413));
                if (prefix.length < 12)
                  prefix = Buffer.concat([
                    prefix,
                    chunk.subarray(0, 12 - prefix.length),
                  ]);
                hash.update(chunk);
                callback(null, chunk);
              },
            }),
            createWriteStream(path, { mode: 0o600, flags: "wx" }),
            {
              signal: AbortSignal.any([
                AbortSignal.timeout(60_000),
                abortController.signal,
              ]),
            },
          );
          if (!matchesType(prefix, contentType))
            throw new StorageRequestError(415);
          const id = randomUUID();
          const key = `sessions/${input.sessionCode}/${id}`;
          const sha256 = hash.digest("hex");
          const file: StorageFile = {
            ...input,
            id,
            key,
            ownerTokenHash,
            contentType,
            sizeBytes,
            sha256,
            status: "uploaded",
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          await storage().upload(key, createReadStream(path), {
            contentType,
            contentLength: sizeBytes,
            metadata: { sha256, tool: input.tool },
            signal: abortController.signal,
          });
          try {
            await repository.create(file);
          } catch {
            await storage().delete(key);
            throw new StorageRequestError(503);
          }
          return reply.code(201).send(metadata(file));
        } finally {
          request.raw.off("close", onRequestClose);
          await rm(directory, { recursive: true, force: true });
        }
      },
    );
    routes.get("/api/storage/files/:id", async (request, reply) => {
      const file = await find(request);
      const query = z
        .object({ metadata: z.enum(["true", "false"]).optional() })
        .strict()
        .parse(request.query);
      if (query.metadata === "true") return metadata(file);
      const range = request.headers.range;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        const start = match?.[1] ? Number(match[1]) : undefined;
        const end = match?.[2] ? Number(match[2]) : undefined;
        if (
          !match ||
          (start === undefined && (!end || !Number.isSafeInteger(end))) ||
          (start !== undefined &&
            (!Number.isSafeInteger(start) ||
              start >= file.sizeBytes ||
              (end !== undefined &&
                (!Number.isSafeInteger(end) || end < start))))
        ) {
          return reply
            .header("Content-Range", `bytes */${file.sizeBytes}`)
            .code(416)
            .send();
        }
      }
      const downloadAbort = new AbortController();
      const onClose = () => {
        if (!reply.raw.writableEnded) downloadAbort.abort();
      };
      request.raw.once("close", onClose);
      reply.raw.once("finish", () => request.raw.off("close", onClose));
      const download = await storage().download(file.key, {
        range,
        signal: downloadAbort.signal,
      });
      reply
        .header("Cache-Control", "public, max-age=0, must-revalidate")
        .header("X-Content-Type-Options", "nosniff")
        .header("Content-Security-Policy", "sandbox; default-src 'none'")
        .header("Accept-Ranges", "bytes")
        .header("ETag", `"${file.sha256}"`)
        .header(
          "Content-Disposition",
          `${file.contentType === "application/pdf" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.filename).replace(/'/g, "%27")}`,
        )
        .type(file.contentType);
      if (download.contentLength !== undefined)
        reply.header("Content-Length", download.contentLength);
      if (download.contentRange)
        reply.code(206).header("Content-Range", download.contentRange);
      return reply.send(download.body);
    });
    routes.get("/api/storage/files/:id/presigned", async (request) => {
      const file = await find(request);
      await owned(request, file);
      await quota(request, "sign", 60);
      const presignedUrl = await storage().getSignedDownloadUrl(file.key, 3600);
      return {
        url: presignedUrl ?? fileUrl(file.id),
        presignedUrl,
        expiresIn: presignedUrl ? 3600 : null,
      };
    });
    routes.delete("/api/storage/files/:id", async (request, reply) => {
      const file = await find(request, true);
      await owned(request, file);
      await quota(request, "delete", 60);
      await repository.markDeleted(file.id);
      await storage().delete(file.key);
      return reply.code(204).send();
    });
    routes.get("/api/storage/sessions/:code", async (request) => {
      const { code } = z
        .object({ code: StorageScopeSchema.shape.sessionCode })
        .parse(request.params);
      const query = StoragePageSchema.extend({
        tool: StorageScopeSchema.shape.tool,
      }).parse(request.query);
      await authorize(request, { tool: query.tool, sessionCode: code });
      const files = await repository.list(code, query.after);
      return {
        files: files.filter((file) => file.status === "uploaded").map(metadata),
        nextCursor: files.length === 100 ? files.at(-1)!.id : null,
      };
    });
    routes.post("/api/storage/reconcile", async (request) => {
      const input = StorageScopeSchema.extend({
        after: z.string().uuid().optional(),
      })
        .strict()
        .parse(request.body);
      await authorize(request, input);
      await quota(request, "reconcile", 5);
      const files = await repository.list(input.sessionCode, input.after);
      const missing: string[] = [];
      let deleted = 0;
      for (const file of files) {
        if (file.status === "deleted") {
          await storage().delete(file.key);
          deleted++;
        } else if (!(await storage().exists(file.key))) missing.push(file.id);
      }
      return {
        checked: files.length,
        missing,
        deleted,
        nextCursor: files.length === 100 ? files.at(-1)!.id : null,
      };
    });
  });
}
