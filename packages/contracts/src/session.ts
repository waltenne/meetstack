import { z } from "zod";

export const SessionRoleSchema = z.enum(["host", "participant", "screen"]);
export type SessionRole = z.infer<typeof SessionRoleSchema>;

export const SessionStatusSchema = z.enum([
  "pending",
  "active",
  "paused",
  "finished",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const SessionSchema = z.object({
  id: z.string().uuid("Session ID must be a valid UUID"),
  publicCode: z
    .string()
    .length(6, "Public code must have exactly 6 characters")
    .regex(
      /^[A-Z0-9]{6}$/,
      "Public code must be 6 uppercase alphanumeric characters",
    ),
  toolId: z.string().min(2),
  status: SessionStatusSchema.default("pending"),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
  version: z.number().int().nonnegative().default(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type Session = z.infer<typeof SessionSchema>;

export const CreateSessionInputSchema = z.object({
  toolId: z.string().min(2),
  title: z.string().min(2).max(100).optional(),
  expiresInSeconds: z.number().int().positive().max(86400).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CreateSessionInput = z.infer<typeof CreateSessionInputSchema>;

export const JoinSessionInputSchema = z.object({
  publicCode: z
    .string()
    .length(6)
    .transform((val) => val.toUpperCase().trim()),
  participantName: z.string().min(2).max(50),
  role: SessionRoleSchema.default("participant"),
  clientInfo: z
    .object({
      userAgent: z.string().optional(),
      deviceId: z.string().optional(),
    })
    .optional(),
});
export type JoinSessionInput = z.infer<typeof JoinSessionInputSchema>;

export const SessionStateResponseSchema = z.object({
  session: SessionSchema,
  toolId: z.string(),
  participantCount: z.number().int().nonnegative(),
  isHost: z.boolean().default(false),
  state: z.record(z.string(), z.unknown()).optional(),
});
export type SessionStateResponse = z.infer<typeof SessionStateResponseSchema>;

export const AdminActionInputSchema = z.object({
  sessionId: z.string().uuid(),
  action: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).optional(),
});
export type AdminActionInput = z.infer<typeof AdminActionInputSchema>;
