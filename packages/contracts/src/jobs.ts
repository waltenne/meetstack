import { z } from "zod";

export const BackgroundJobStatusSchema = z.enum([
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCEL_REQUESTED",
  "CANCELLED",
]);
export type BackgroundJobStatus = z.infer<typeof BackgroundJobStatusSchema>;

export const BackgroundJobTypeSchema = z.enum([
  "presentation.import.pdf",
  "presentation.import.pptx",
  "presentation.import.slidev",
  "presentation.import.external",
  "storage.cleanup",
  "export.report",
]);
export type BackgroundJobType = z.infer<typeof BackgroundJobTypeSchema>;

export const BackgroundJobErrorSchema = z.object({
  code: z.string().min(1).max(64),
  message: z.string().min(1).max(500),
  retryable: z.boolean().default(false),
});
export type BackgroundJobError = z.infer<typeof BackgroundJobErrorSchema>;

export const BackgroundJobRecoveryInfoSchema = z.object({
  interruptedAt: z.string().datetime().optional(),
  recoveredCount: z.number().int().nonnegative().default(0),
  lastWorkerId: z.string().max(128).optional(),
  reason: z.string().max(200).optional(),
});
export type BackgroundJobRecoveryInfo = z.infer<
  typeof BackgroundJobRecoveryInfoSchema
>;

export const BackgroundJobSchema = z.object({
  id: z.string().uuid(),
  type: BackgroundJobTypeSchema,
  status: BackgroundJobStatusSchema,
  ownerId: z.string().min(1).max(128),
  workspaceId: z.string().min(1).max(128),
  idempotencyKey: z.string().max(128).nullable().optional(),
  /**
   * Reliable percentage (0-100) only when the processor can compute it
   * accurately (e.g. page N of M). Null indicates indeterminate progress.
   */
  progress: z.number().int().min(0).max(100).nullable(),
  currentStage: z.string().max(120).nullable(),
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  result: z.record(z.string(), z.unknown()).nullable(),
  error: BackgroundJobErrorSchema.nullable(),
  recoveryInfo: BackgroundJobRecoveryInfoSchema.nullable().optional(),
  createdAt: z.string().datetime(),
  startedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});
export type BackgroundJob = z.infer<typeof BackgroundJobSchema>;

export const BackgroundJobAcceptedResponseSchema = z.object({
  jobId: z.string().uuid(),
  status: BackgroundJobStatusSchema,
  pollUrl: z.string().min(1),
  cancelUrl: z.string().min(1),
});
export type BackgroundJobAcceptedResponse = z.infer<
  typeof BackgroundJobAcceptedResponseSchema
>;

export const BackgroundJobProgressEventSchema = z.object({
  jobId: z.string().uuid(),
  type: BackgroundJobTypeSchema,
  status: BackgroundJobStatusSchema,
  progress: z.number().int().min(0).max(100).nullable(),
  currentStage: z.string().max(120).nullable(),
  result: z.record(z.string(), z.unknown()).nullable().optional(),
  error: BackgroundJobErrorSchema.nullable().optional(),
  updatedAt: z.string().datetime(),
});
export type BackgroundJobProgressEvent = z.infer<
  typeof BackgroundJobProgressEventSchema
>;

export const BackgroundJobListQuerySchema = z
  .object({
    status: BackgroundJobStatusSchema.optional(),
    type: BackgroundJobTypeSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();
export type BackgroundJobListQuery = z.infer<
  typeof BackgroundJobListQuerySchema
>;
