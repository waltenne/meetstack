import { z } from "zod";
import { SessionSchema } from "./session.js";

export const SlideVisualTypeSchema = z.enum([
  "markdown",
  "code",
  "quote",
  "split",
  "image",
]);
export type SlideVisualType = z.infer<typeof SlideVisualTypeSchema>;

export const SlideStepSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(0),
  content: z.string().min(1),
});
export type SlideStep = z.infer<typeof SlideStepSchema>;

export const SlideContentSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(0),
  title: z.string().min(1).max(200),
  content: z.string().default(""),
  notes: z.string().optional(),
  visualType: SlideVisualTypeSchema.default("markdown"),
  kind: z.enum(["title", "statement", "final", "content"]).optional(),
  block: z.string().optional(),
  minute: z.string().optional(),
  top: z.boolean().optional(),
  showChrome: z.boolean().optional(),
  showAudienceQr: z.boolean().optional(),
  audienceQrSize: z.number().optional(),
  audienceQrPosition: z
    .object({
      x: z.number(),
      y: z.number(),
    })
    .optional(),
  hasVideo: z.boolean().optional(),
  codeLanguage: z.string().optional(),
  imageUrl: z.string().optional(),
  imageFileId: z.string().uuid().optional(),
  durationSeconds: z.number().int().positive().optional(),
  steps: z.array(SlideStepSchema).default([]),
});
export type SlideContent = z.infer<typeof SlideContentSchema>;

export const PresentationLinkSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(100),
  url: z.string().url(),
  released: z.boolean().default(false),
  releasedAt: z.string().optional(),
});
export type PresentationLink = z.infer<typeof PresentationLinkSchema>;

export const PresentationDeckCreateSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(500).optional(),
  author: z.string().trim().min(1).max(100).default("Apresentador"),
  targetDurationMinutes: z.number().int().min(1).max(300).default(30),
  slides: z
    .array(SlideContentSchema)
    .min(1, "A apresentação deve ter ao menos 1 slide"),
  links: z.array(PresentationLinkSchema).default([]),
});
export type PresentationDeckCreateInput = z.infer<
  typeof PresentationDeckCreateSchema
>;

export const PresentationDeckUpdateSchema =
  PresentationDeckCreateSchema.partial();
export type PresentationDeckUpdateInput = z.infer<
  typeof PresentationDeckUpdateSchema
>;

export const PresentationDeckSchema = PresentationDeckCreateSchema.extend({
  id: z.string().uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PresentationDeck = z.infer<typeof PresentationDeckSchema>;

export const PresentationPollSchema = z.object({
  id: z.number().int().min(0).default(0),
  open: z.boolean().default(false),
  up: z.number().int().min(0).default(0),
  down: z.number().int().min(0).default(0),
});
export type PresentationPoll = z.infer<typeof PresentationPollSchema>;

export const PresentationShareSchema = z.object({
  on: z.boolean().default(false),
  v: z.number().int().min(0).default(0),
});
export type PresentationShare = z.infer<typeof PresentationShareSchema>;

export const PresentationBotSchema = z.object({
  on: z.boolean().default(false),
  enabled: z.boolean().default(false),
});
export type PresentationBot = z.infer<typeof PresentationBotSchema>;

export const PresentationSessionStateSchema = z.object({
  code: z.string().trim().toUpperCase().pipe(SessionSchema.shape.publicCode),
  version: z.number().int().min(1).default(1),
  deckId: z.string().uuid().optional(),
  title: z.string(),
  author: z.string(),
  currentSlideIndex: z.number().int().min(0),
  currentStepIndex: z.number().int().min(0),
  totalSlides: z.number().int().min(1),
  isPresenting: z.boolean().default(true),
  isBlackout: z.boolean().default(false),
  isTimerRunning: z.boolean().default(false),
  elapsedSeconds: z.number().int().min(0).default(0),
  targetDurationMinutes: z.number().int().min(1).default(30),
  pacingDeviationSeconds: z.number().int().default(0),
  reactions: z.record(z.string(), z.number().int()).default({}),
  recentReactions: z
    .array(
      z.object({
        id: z.string(),
        emoji: z.string(),
        timestamp: z.number(),
      }),
    )
    .default([]),
  activeLinks: z.array(PresentationLinkSchema).default([]),
  slidesCount: z.number().int().min(1),
  // Poll, Share & Bot (Talk in loop parity)
  poll: PresentationPollSchema.default({ id: 0, open: false, up: 0, down: 0 }),
  share: PresentationShareSchema.default({ on: false, v: 0 }),
  bot: PresentationBotSchema.default({ on: false, enabled: false }),
  connectedAudience: z.number().int().min(0).default(0),
  reactionsHeat: z.number().int().min(0).default(0),
  // Current slide public content
  currentSlide: SlideContentSchema.omit({ notes: true }),
  // Next slide preview title (only for host or public preview)
  nextSlideTitle: z.string().optional(),
  // Private speaker notes (present only for authorized host)
  speakerNotes: z.string().optional(),
  publicUrl: z.string().optional(),
});
export type PresentationSessionState = z.infer<
  typeof PresentationSessionStateSchema
>;

export const PresentationPublicStateSchema =
  PresentationSessionStateSchema.omit({
    speakerNotes: true,
  });
export type PresentationPublicState = z.infer<
  typeof PresentationPublicStateSchema
>;

// Action Schemas
export const PresentationNavInputSchema = z.object({
  slideIndex: z.number().int().min(0),
  stepIndex: z.number().int().min(0).optional(),
});
export type PresentationNavInput = z.infer<typeof PresentationNavInputSchema>;

export const PresentationBlackoutInputSchema = z.object({
  isBlackout: z.boolean(),
});
export type PresentationBlackoutInput = z.infer<
  typeof PresentationBlackoutInputSchema
>;

export const PresentationReactionInputSchema = z.object({
  emoji: z.enum(["🔥", "👏", "❤️", "💡", "🚀", "🎉"]),
});
export type PresentationReactionInput = z.infer<
  typeof PresentationReactionInputSchema
>;

export const PresentationReleaseLinkInputSchema = z.object({
  linkId: z.string().min(1),
  released: z.boolean(),
});
export type PresentationReleaseLinkInput = z.infer<
  typeof PresentationReleaseLinkInputSchema
>;

export const PresentationTimerInputSchema = z.object({
  action: z.enum(["start", "pause", "reset"]),
  elapsedSeconds: z.number().int().min(0).optional(),
});
export type PresentationTimerInput = z.infer<
  typeof PresentationTimerInputSchema
>;

export const PresentationPollToggleInputSchema = z.object({
  open: z.boolean(),
});
export type PresentationPollToggleInput = z.infer<
  typeof PresentationPollToggleInputSchema
>;

export const PresentationPollVoteInputSchema = z.object({
  choice: z.enum(["up", "down"]),
  cid: z.string().optional(),
});
export type PresentationPollVoteInput = z.infer<
  typeof PresentationPollVoteInputSchema
>;

export const PresentationShareToggleInputSchema = z.object({
  on: z.boolean(),
});
export type PresentationShareToggleInput = z.infer<
  typeof PresentationShareToggleInputSchema
>;

export const PresentationShotInputSchema = z.object({
  data: z.string().min(1).max(4 * 1024 * 1024),
});
export type PresentationShotInput = z.infer<typeof PresentationShotInputSchema>;

export const PresentationBotToggleInputSchema = z.object({
  on: z.boolean(),
});
export type PresentationBotToggleInput = z.infer<
  typeof PresentationBotToggleInputSchema
>;

export const PresentationSocketAuthSchema = z
  .object({
    code: z.string().trim().toUpperCase().pipe(SessionSchema.shape.publicCode),
    role: z.enum(["host", "stage", "audience"]),
    hostToken: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export type PresentationSocketAuth = z.infer<
  typeof PresentationSocketAuthSchema
>;

// Realtime Event Names & Interfaces
export const PresentationEvents = {
  SNAPSHOT: "presentation:snapshot",
  SLIDE_CHANGED: "presentation:slide_changed",
  STEP_CHANGED: "presentation:step_changed",
  BLACKOUT_TOGGLED: "presentation:blackout_toggled",
  REACTION_BURST: "presentation:reaction_burst",
  LINKS_UPDATED: "presentation:links_updated",
  TIMER_UPDATED: "presentation:timer_updated",
  ENDED: "presentation:ended",
  POINTER: "presentation:pointer",
  REMOTE_KEY: "presentation:remote_key",
  POLL_UPDATED: "presentation:poll_updated",
  SHARE_UPDATED: "presentation:share_updated",
  BOT_TOGGLED: "presentation:bot_toggled",
  AUDIENCE_COUNT: "presentation:audience_count",
} as const;

export type PresentationPointerData =
  | { x: number; y: number; mode: "laser" | "spot"; tap: boolean; off?: false }
  | { off: true };

export type PresentationRemoteKeyData = {
  key:
    | "ArrowRight"
    | "ArrowLeft"
    | "ArrowDown"
    | "ArrowUp"
    | "b"
    | "v"
    | "f"
    | " "
    | "PageDown"
    | "PageUp"
    | "Home"
    | "End";
};

export interface PresentationServerEvents {
  [PresentationEvents.SNAPSHOT]: (
    state: PresentationPublicState | PresentationSessionState,
  ) => void;
  [PresentationEvents.SLIDE_CHANGED]: (payload: {
    currentSlideIndex: number;
    currentStepIndex: number;
    currentSlide: Omit<SlideContent, "notes">;
    nextSlideTitle?: string;
    isBlackout: boolean;
  }) => void;
  [PresentationEvents.STEP_CHANGED]: (payload: {
    currentSlideIndex: number;
    currentStepIndex: number;
  }) => void;
  [PresentationEvents.BLACKOUT_TOGGLED]: (payload: {
    isBlackout: boolean;
  }) => void;
  [PresentationEvents.REACTION_BURST]: (payload: {
    reactions: Record<string, number>;
    burst: Array<{ id: string; emoji: string }>;
  }) => void;
  [PresentationEvents.LINKS_UPDATED]: (payload: {
    activeLinks: PresentationLink[];
  }) => void;
  [PresentationEvents.TIMER_UPDATED]: (payload: {
    isTimerRunning: boolean;
    elapsedSeconds: number;
    pacingDeviationSeconds: number;
  }) => void;
  [PresentationEvents.ENDED]: (payload: {
    code: string;
    endedAt: string;
  }) => void;
  [PresentationEvents.POINTER]: (payload: PresentationPointerData) => void;
  [PresentationEvents.REMOTE_KEY]: (payload: PresentationRemoteKeyData) => void;
  [PresentationEvents.POLL_UPDATED]: (payload: {
    poll: PresentationPoll;
  }) => void;
  [PresentationEvents.SHARE_UPDATED]: (payload: {
    share: PresentationShare;
  }) => void;
  [PresentationEvents.BOT_TOGGLED]: (payload: {
    bot: PresentationBot;
  }) => void;
  [PresentationEvents.AUDIENCE_COUNT]: (payload: {
    connectedAudience: number;
  }) => void;
}
