import { z } from "zod";
import { patchSchema } from "./patch-schema.js";
import { SessionSchema } from "./session.js";

export const PresentationSourceSchema = z.enum([
  "native",
  "pdf",
  "pptx",
  "markdown",
  "google_slides",
  "canva",
  "slidev",
]);
export type PresentationSource = z.infer<typeof PresentationSourceSchema>;

export const PresentationCapabilitiesSchema = z.object({
  offline: z.boolean(),
  remoteControl: z.boolean(),
  laser: z.boolean(),
  spotlight: z.boolean(),
  fragments: z.boolean(),
  speakerNotes: z.boolean(),
  editableContent: z.boolean(),
  exportable: z.boolean(),
});
export type PresentationCapabilities = z.infer<
  typeof PresentationCapabilitiesSchema
>;

export function getPresentationCapabilities(
  source: PresentationSource,
): PresentationCapabilities {
  switch (source) {
    case "native":
      return {
        offline: true,
        remoteControl: true,
        laser: true,
        spotlight: true,
        fragments: false,
        speakerNotes: true,
        editableContent: true,
        exportable: true,
      };
    case "pdf":
    case "pptx":
      return {
        offline: true,
        remoteControl: true,
        laser: true,
        spotlight: true,
        fragments: false,
        speakerNotes: true,
        editableContent: false,
        exportable: true,
      };
    case "markdown":
      return {
        offline: true,
        remoteControl: true,
        laser: true,
        spotlight: true,
        fragments: false,
        speakerNotes: true,
        editableContent: false,
        exportable: true,
      };
    case "google_slides":
    case "canva":
      return {
        offline: false,
        remoteControl: false,
        laser: true,
        spotlight: true,
        fragments: false,
        speakerNotes: false,
        editableContent: false,
        exportable: false,
      };
    case "slidev":
      return {
        offline: true,
        remoteControl: true,
        laser: true,
        spotlight: true,
        fragments: true,
        speakerNotes: true,
        editableContent: false,
        exportable: false,
      };
  }
}

export const SlideVisualTypeSchema = z.enum([
  "markdown",
  "code",
  "quote",
  "split",
  "image",
  "embed",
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
  thumbnailUrl: z.string().optional(),
  pageNumber: z.number().int().optional(),
  sourceType: PresentationSourceSchema.optional(),
  externalEmbedUrl: z.string().optional(),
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
  source: PresentationSourceSchema.default("pdf"),
  capabilities: PresentationCapabilitiesSchema.optional(),
  sourceUrl: z.string().optional(),
  slidevBridgeVersion: z.string().optional(),
  originalFileId: z.string().uuid().optional(),
  conversionStatus: z
    .enum(["idle", "processing", "completed", "failed"])
    .default("idle"),
  conversionError: z.string().optional(),
  offlineReady: z.boolean().default(false),
  targetDurationMinutes: z.number().int().min(1).max(300).default(30),
  slides: z
    .array(SlideContentSchema)
    .min(1, "A apresentação deve ter ao menos 1 slide"),
  links: z.array(PresentationLinkSchema).default([]),
});
export type PresentationDeckCreateInput = z.infer<
  typeof PresentationDeckCreateSchema
>;

export const PresentationDeckUpdateSchema = patchSchema(
  PresentationDeckCreateSchema,
);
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

// --- Live Q&A (Perguntas ao Vivo) Schemas ---
export const QuestionStatusSchema = z.enum([
  "pending",
  "approved",
  "highlighted",
  "answered",
  "dismissed",
]);
export type QuestionStatus = z.infer<typeof QuestionStatusSchema>;

export const PresentationQuestionSchema = z.object({
  id: z.string(),
  text: z.string().min(1).max(300),
  authorName: z.string().max(50).optional(),
  status: QuestionStatusSchema.default("pending"),
  createdAt: z.number(),
  answeredAt: z.number().optional(),
  reactions: z.record(z.string(), z.number()).default({}),
  senderCid: z.string().optional(),
});
export type PresentationQuestion = z.infer<typeof PresentationQuestionSchema>;

export const PresentationPublicQuestionSchema = PresentationQuestionSchema.omit(
  {
    senderCid: true,
  },
);
export type PresentationPublicQuestion = z.infer<
  typeof PresentationPublicQuestionSchema
>;

export const PresentationQaRoundSchema = z.object({
  open: z.boolean().default(false),
  acceptingSubmissions: z.boolean().default(false),
  targetAnswers: z.number().int().min(1).nullable().default(null),
  answeredCount: z.number().int().min(0).default(0),
  durationMinutes: z.number().int().min(1).nullable().default(null),
  startedAt: z.number().nullable().default(null),
  closesAt: z.number().nullable().default(null),
  moderation: z.enum(["manual", "auto"]).default("manual"),
  highlightedQuestionId: z.string().nullable().default(null),
  highlightedQuestion:
    PresentationPublicQuestionSchema.nullable().default(null),
  showOnStage: z.boolean().default(false),
});
export type PresentationQaRound = z.infer<typeof PresentationQaRoundSchema>;

export const SlidevColorModeSchema = z.enum(["light", "dark", "auto"]);
export type SlidevColorMode = z.infer<typeof SlidevColorModeSchema>;

export const PresentationPlaybackStateSchema = z.object({
  presentationId: z.string().min(1),
  presentationVersionId: z.string().min(1),
  sessionId: z.string().min(1),
  currentSlide: z.number().int().min(1),
  totalSlides: z.number().int().min(1),
  currentStep: z.number().int().min(0),
  totalSteps: z.number().int().min(0).nullable(),
  initialStep: z.number().int().min(0).default(0),
  hasNext: z.boolean().optional(),
  hasPrevious: z.boolean().optional(),
  lastCommand: z
    .enum([
      "NEXT_STEP",
      "PREVIOUS_STEP",
      "NEXT_SLIDE",
      "PREVIOUS_SLIDE",
      "GO_TO_SLIDE",
      "GO_TO_STEP",
      "FIRST_SLIDE",
      "LAST_SLIDE",
    ])
    .optional(),
  colorMode: SlidevColorModeSchema.default("auto"),
  revision: z.number().int().min(0),
  updatedAt: z.string().min(1),
});
export type PresentationPlaybackState = z.infer<
  typeof PresentationPlaybackStateSchema
>;

export const PresentationSessionStateSchema = z.object({
  code: z.string().trim().toUpperCase().pipe(SessionSchema.shape.publicCode),
  version: z.number().int().min(1).default(1),
  deckId: z.string().uuid().optional(),
  title: z.string(),
  author: z.string(),
  currentSlideIndex: z.number().int().min(0),
  currentStepIndex: z.number().int().min(0),
  playback: PresentationPlaybackStateSchema.optional(),
  playbackControl: z
    .object({
      runtimeId: z.string(),
      expiresAt: z.number(),
      pending: z
        .object({
          commandId: z.string().uuid(),
          revision: z.number(),
          expiresAt: z.number(),
          returnToQrEntry: z.boolean().optional(),
        })
        .optional(),
      completed: z.array(z.string().uuid()).default([]),
    })
    .optional(),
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
  // Live Q&A Round
  qa: PresentationQaRoundSchema.default({
    open: false,
    acceptingSubmissions: false,
    targetAnswers: null,
    answeredCount: 0,
    durationMinutes: null,
    startedAt: null,
    closesAt: null,
    moderation: "manual",
    highlightedQuestionId: null,
    highlightedQuestion: null,
    showOnStage: false,
  }),
  questions: z.array(PresentationQuestionSchema).default([]),
  publicQuestions: z.array(PresentationPublicQuestionSchema).default([]),
  connectedAudience: z.number().int().min(0).default(0),
  reactionsHeat: z.number().int().min(0).default(0),
  // Current slide public content
  currentSlide: SlideContentSchema.omit({ notes: true }),
  // Next slide preview title (host only: future slide content)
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
    questions: true,
    playbackControl: true,
    nextSlideTitle: true,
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
  /** Voter id issued by POST /api/presentations/:code/poll/voter. */
  cid: z.string().max(128).optional(),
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
  data: z
    .string()
    .min(1)
    .max(4 * 1024 * 1024),
});
export type PresentationShotInput = z.infer<typeof PresentationShotInputSchema>;

export const PresentationBotToggleInputSchema = z.object({
  on: z.boolean(),
});
export type PresentationBotToggleInput = z.infer<
  typeof PresentationBotToggleInputSchema
>;

// --- Live Q&A Input Schemas ---
export const PresentationQaOpenInputSchema = z.object({
  targetAnswers: z.number().int().min(1).nullable().optional(),
  durationMinutes: z.number().int().min(1).nullable().optional(),
  moderation: z.enum(["manual", "auto"]).default("manual"),
});
export type PresentationQaOpenInput = z.infer<
  typeof PresentationQaOpenInputSchema
>;

export const PresentationQaSubmissionsInputSchema = z.object({
  accept: z.boolean(),
  targetAnswers: z.number().int().min(1).nullable().optional(),
  durationMinutes: z.number().int().min(1).nullable().optional(),
});
export type PresentationQaSubmissionsInput = z.infer<
  typeof PresentationQaSubmissionsInputSchema
>;

export const PresentationQaSubmitQuestionInputSchema = z.object({
  text: z.string().trim().min(3).max(300),
  authorName: z.string().trim().max(50).optional(),
  cid: z.string().optional(),
});
export type PresentationQaSubmitQuestionInput = z.infer<
  typeof PresentationQaSubmitQuestionInputSchema
>;

export const PresentationQaReactInputSchema = z.object({
  questionId: z.string().min(1),
  emoji: z.enum(["👏", "❤️", "💡", "🙌"]),
  cid: z.string().optional(),
});
export type PresentationQaReactInput = z.infer<
  typeof PresentationQaReactInputSchema
>;

export const PresentationQaVisibilityInputSchema = z.object({
  showOnStage: z.boolean(),
});
export type PresentationQaVisibilityInput = z.infer<
  typeof PresentationQaVisibilityInputSchema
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
  QA_UPDATED: "presentation:qa_updated",
  QA_REACTION: "presentation:qa_reaction",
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
  "presentation:runtime_command": (
    command: PresentationRuntimeCommand,
    acknowledge: (reply: PresentationRuntimeReply) => void,
  ) => void;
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
  [PresentationEvents.BOT_TOGGLED]: (payload: { bot: PresentationBot }) => void;
  [PresentationEvents.AUDIENCE_COUNT]: (payload: {
    connectedAudience: number;
  }) => void;
  [PresentationEvents.QA_UPDATED]: (payload: {
    qa: PresentationQaRound;
    questions?: PresentationQuestion[];
    publicQuestions?: PresentationPublicQuestion[];
  }) => void;
  [PresentationEvents.QA_REACTION]: (payload: {
    questionId: string;
    emoji: string;
    reactions: Record<string, number>;
    burst?: Array<{ id: string; emoji: string }>;
  }) => void;
}

export function createEntranceSlide(_deckTitle?: string): SlideContent {
  return {
    id: "slide-0-qr",
    order: 0,
    title: "Acesso à Sessão",
    content: "",
    visualType: "markdown",
    kind: "title",
    block: "Abertura",
    minute: "0:00",
    pageNumber: 0,
    showAudienceQr: true,
    steps: [],
  };
}

export function normalizePresentationDeck(
  deck: PresentationDeck,
): PresentationDeck {
  if (!deck || !deck.slides || deck.slides.length === 0) return deck;
  if (deck.slides[0]?.id === "slide-0-qr") return deck;

  // Universal rule: Slidev decks also start with the virtual Audience QR entry
  // page (index 0) before the N original Slidev pages (indices 1..N). Strip any
  // legacy showAudienceQr flag on real slides so no original slide is consumed.
  if (deck.source === "slidev") {
    const entrance = createEntranceSlide(deck.title);
    const shiftedSlides = deck.slides.map((s, idx) => ({
      ...s,
      order: idx + 1,
      showAudienceQr: false,
    }));
    return {
      ...deck,
      slides: [entrance, ...shiftedSlides],
    };
  }

  // `source` defaults to "pdf" for backwards compatibility, including for
  // authored decks whose slides are not imported pages. An image artifact is
  // the canonical signal that the deck was rasterized by the import pipeline.
  const isImportedRaster = deck.slides.some((slide) => Boolean(slide.imageUrl));
  const isExternalEmbed = ["google_slides", "canva"].includes(deck.source);

  if (!isImportedRaster && !isExternalEmbed) {
    return deck;
  }

  const entrance = createEntranceSlide(deck.title);
  const shiftedSlides = deck.slides.map((s, idx) => ({
    ...s,
    order: idx + 1,
  }));

  return {
    ...deck,
    slides: [entrance, ...shiftedSlides],
  };
}

// ---------------------------------------------------------------------------
// Slidev Integration & Navigation Bridge Contracts
// ---------------------------------------------------------------------------

export const SlidevOfflineStatusSchema = z.enum([
  "fully_local",
  "local_with_optional_external",
  "requires_internet",
  "unsupported_resources",
]);
export type SlidevOfflineStatus = z.infer<typeof SlidevOfflineStatusSchema>;

export const SlidevManifestSchema = z.object({
  format: z.literal("meetstack-slidev"),
  formatVersion: z.number().int().positive(),
  title: z.string().min(1).max(200),
  slidevVersion: z.string().min(1),
  bridgeVersion: z.string().min(1),
  slideCount: z.number().int().positive(),
  entrypoint: z.string().min(1).default("dist/index.html"),
  aspectRatio: z.string().min(1).default("16:9"),
  capabilities: z.object({
    navigation: z.boolean(),
    clickSteps: z.boolean(),
    transitions: z.boolean(),
    darkMode: z.boolean(),
    offline: z.boolean(),
  }),
  offlineStatus: SlidevOfflineStatusSchema.default("fully_local"),
  externalResources: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  checksums: z.record(z.string(), z.string()).default({}),
  generatedAt: z.string().min(1),
});
export type SlidevManifest = z.infer<typeof SlidevManifestSchema>;

export const SlidevBridgeCommandTypeSchema = z.enum([
  "NEXT_STEP",
  "PREVIOUS_STEP",
  "NEXT_SLIDE",
  "PREVIOUS_SLIDE",
  "GO_TO_SLIDE",
  "GO_TO_STEP",
  "FIRST_SLIDE",
  "LAST_SLIDE",
  "GET_STATE",
  "SET_COLOR_MODE",
  "SET_SYNC_MODE",
  "PING",
]);
export type SlidevBridgeCommandType = z.infer<
  typeof SlidevBridgeCommandTypeSchema
>;

export const SlidevBridgeEventTypeSchema = z.enum([
  "BRIDGE_READY",
  "STATE_CHANGED",
  "SLIDE_CHANGED",
  "CLICK_STEP_CHANGED",
  "COLOR_MODE_CHANGED",
  "COMMAND_ACK",
  "COMMAND_FAILED",
  "RUNTIME_ERROR",
]);
export type SlidevBridgeEventType = z.infer<typeof SlidevBridgeEventTypeSchema>;

export const SlidevBridgeEnvelopeSchema = z.object({
  protocol: z.literal("meetstack-slidev-bridge"),
  version: z.literal("1.1.0"),
  channelId: z.string().min(1),
  nonce: z.string().min(1),
  messageId: z.string().min(1),
  kind: z.enum(["command", "event"]),
  type: z.union([SlidevBridgeCommandTypeSchema, SlidevBridgeEventTypeSchema]),
  payload: z.record(z.string(), z.unknown()).default({}),
  revision: z.number().int().min(0).optional(),
  timestamp: z.number().int().nonnegative(),
});
export type SlidevBridgeEnvelope = z.infer<typeof SlidevBridgeEnvelopeSchema>;

export const SlidevRuntimeStateSchema = PresentationPlaybackStateSchema.pick({
  currentSlide: true,
  totalSlides: true,
  currentStep: true,
  initialStep: true,
  totalSteps: true,
  hasNext: true,
  hasPrevious: true,
  colorMode: true,
})
  .extend({
    totalSteps: z.number().int().min(0),
    initialStep: z.number().int().min(0),
    hasNext: z.boolean(),
    hasPrevious: z.boolean(),
  })
  .refine(
    (s) =>
      s.currentSlide <= s.totalSlides &&
      s.currentStep >= s.initialStep &&
      s.currentStep <= s.totalSteps &&
      s.initialStep <= s.totalSteps,
    "Invalid runtime position",
  );
export type SlidevRuntimeState = z.infer<typeof SlidevRuntimeStateSchema>;
export const PresentationPlaybackCommandSchema = z
  .object({
    commandId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
    type: z.enum([
      "NEXT_STEP",
      "PREVIOUS_STEP",
      "NEXT_SLIDE",
      "PREVIOUS_SLIDE",
      "GO_TO_SLIDE",
      "GO_TO_STEP",
      "FIRST_SLIDE",
      "LAST_SLIDE",
    ]),
    payload: z
      .object({
        slide: z.number().int().positive().optional(),
        step: z.number().int().nonnegative().optional(),
      })
      .strict()
      .default({}),
  })
  .strict()
  .refine(
    (c) =>
      !["GO_TO_SLIDE", "GO_TO_STEP"].includes(c.type) ||
      c.payload.slide !== undefined,
    "Missing slide",
  );
export type PresentationPlaybackCommand = z.infer<
  typeof PresentationPlaybackCommandSchema
>;
export interface PresentationRuntimeCommand {
  commandId: string;
  type: PresentationPlaybackCommand["type"];
  payload: { slide?: number; step?: number };
  playback: PresentationPlaybackState;
}
export type PresentationRuntimeReply =
  | { state: SlidevRuntimeState; result: "applied" | "suppressed" }
  | { error: string };
