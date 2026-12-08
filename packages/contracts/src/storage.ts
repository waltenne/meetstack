import { z } from "zod";
import { SessionSchema } from "./session.js";

export const STORAGE_MAX_BYTES = 15 * 1024 * 1024;
export const StorageAssetUrlSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/^\/api\/storage\/files\/[a-f0-9-]{36}$/.test(value)) return true;
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "URL de arquivo inválida");
export const StorageContentTypeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
]);
export const StorageScopeSchema = z.object({
  tool: z.enum(["live-presentations", "live-raffle"]),
  sessionCode: SessionSchema.shape.publicCode,
});
export const StorageUploadSchema = StorageScopeSchema.extend({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\\/\p{Cc}\p{Cf}]+$/u),
}).strict();
export const StoragePageSchema = z
  .object({ after: z.string().uuid().optional() })
  .strict();
