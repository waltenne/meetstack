import { z } from "zod";

export const EVENT_STATUSES = [
  "draft",
  "scheduled",
  "live",
  "ended",
  "archived",
] as const;

export const EventStatusSchema = z.enum(EVENT_STATUSES);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const EVENT_ENGAGEMENT_MODULES = [
  "live-presentations",
  "live-quiz",
  "word-cloud",
  "live-raffle",
  "mascot-racer",
] as const;

export const EventEngagementModuleSchema = z.enum(EVENT_ENGAGEMENT_MODULES);
export type EventEngagementModule = z.infer<typeof EventEngagementModuleSchema>;

export const EventSlugSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase alphanumeric with hyphens",
  );

export const EventBrandingSchema = z
  .object({
    primaryColor: z.string().trim().max(32).optional(),
    accentColor: z.string().trim().max(32).optional(),
    logoUrl: z.string().trim().max(512).optional(),
    coverUrl: z.string().trim().max(512).optional(),
    tagline: z.string().trim().max(160).optional(),
  })
  .strict();
export type EventBranding = z.infer<typeof EventBrandingSchema>;

export const EventPublicSettingsSchema = z
  .object({
    allowChannelSwitching: z.boolean().default(true),
    offlineBannerMessage: z.string().trim().max(240).optional(),
  })
  .strict();
export type EventPublicSettings = z.infer<typeof EventPublicSettingsSchema>;

export const EventSchema = z.object({
  id: z.string().uuid(),
  slug: EventSlugSchema,
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).nullable().default(null),
  branding: EventBrandingSchema.default({}),
  startsAt: z.string().datetime().nullable().default(null),
  endsAt: z.string().datetime().nullable().default(null),
  status: EventStatusSchema,
  publicSettings: EventPublicSettingsSchema.default({
    allowChannelSwitching: true,
  }),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type EventRecord = z.infer<typeof EventSchema>;

export const EventCreateInputSchema = z
  .object({
    slug: EventSlugSchema,
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).nullable().optional(),
    branding: EventBrandingSchema.optional(),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
    status: z.enum(["draft", "scheduled", "live"]).optional(),
    publicSettings: EventPublicSettingsSchema.partial().optional(),
    defaultChannelName: z.string().trim().min(2).max(80).optional(),
  })
  .strict();
export type EventCreateInput = z.infer<typeof EventCreateInputSchema>;

export const EventUpdateInputSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    branding: EventBrandingSchema.optional(),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
    status: EventStatusSchema.optional(),
    publicSettings: EventPublicSettingsSchema.partial().optional(),
  })
  .strict();
export type EventUpdateInput = z.infer<typeof EventUpdateInputSchema>;

export const EventChannelSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  slug: EventSlugSchema,
  name: z.string().trim().min(2).max(80),
  isDefault: z.boolean(),
  activeBindingId: z.string().uuid().nullable(),
  revision: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type EventChannelRecord = z.infer<typeof EventChannelSchema>;

export const EventChannelCreateInputSchema = z
  .object({
    slug: EventSlugSchema,
    name: z.string().trim().min(2).max(80),
    isDefault: z.boolean().optional(),
  })
  .strict();
export type EventChannelCreateInput = z.infer<
  typeof EventChannelCreateInputSchema
>;

export const EventSessionBindingSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  channelId: z.string().uuid(),
  moduleType: EventEngagementModuleSchema,
  sessionCode: z.string().trim().min(2).max(64),
  title: z.string().trim().min(1).max(160),
  isPublic: z.boolean(),
  createdAt: z.string().datetime(),
});
export type EventSessionBindingRecord = z.infer<
  typeof EventSessionBindingSchema
>;

export const EventSessionBindInputSchema = z
  .object({
    channelId: z.string().uuid(),
    moduleType: EventEngagementModuleSchema,
    sessionCode: z.string().trim().min(2).max(64),
    title: z.string().trim().min(1).max(160),
    isPublic: z.boolean().default(true),
  })
  .strict();
export type EventSessionBindInput = z.infer<typeof EventSessionBindInputSchema>;

export const EventPublicActivitySchema = z.object({
  bindingId: z.string().uuid(),
  moduleType: EventEngagementModuleSchema,
  sessionCode: z.string(),
  title: z.string(),
});
export type EventPublicActivity = z.infer<typeof EventPublicActivitySchema>;

export const EventPublicChannelProjectionSchema = z.object({
  id: z.string().uuid(),
  slug: EventSlugSchema,
  name: z.string(),
  isDefault: z.boolean(),
  revision: z.number().int().nonnegative(),
  activeActivity: EventPublicActivitySchema.nullable(),
});
export type EventPublicChannelProjection = z.infer<
  typeof EventPublicChannelProjectionSchema
>;

export const EventPublicProjectionSchema = z.object({
  id: z.string().uuid(),
  slug: EventSlugSchema,
  name: z.string(),
  description: z.string().nullable(),
  branding: EventBrandingSchema,
  startsAt: z.string().datetime().nullable(),
  endsAt: z.string().datetime().nullable(),
  status: EventStatusSchema,
  publicSettings: EventPublicSettingsSchema,
  channels: z.array(EventPublicChannelProjectionSchema),
});
export type EventPublicProjection = z.infer<typeof EventPublicProjectionSchema>;

export const ALLOWED_EVENT_STATUS_TRANSITIONS: Record<
  EventStatus,
  readonly EventStatus[]
> = {
  draft: ["scheduled", "live", "archived"],
  scheduled: ["live", "ended", "archived"],
  live: ["ended"],
  ended: ["archived"],
  archived: [],
};
