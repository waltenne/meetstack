import { z } from "zod";

export const RaceThemeIdSchema = z.enum([
  "duck",
  "capybara",
  "penguin",
  "robot",
  "space",
  "retro",
]);
export type RaceThemeId = z.infer<typeof RaceThemeIdSchema>;

export const MascotSpeciesIdSchema = z.enum([
  "capybara",
  "duck",
  "frog",
  "cat",
  "pig",
  "hamster",
  "penguin",
  "rabbit",
  "ghost",
  "hedgehog",
  "mouse",
  "robot",
  "jacare",
  "picapau",
  "periquito",
  "cachorro-caramelo",
  "urso",
  "tigre",
]);
export type MascotSpeciesId = z.infer<typeof MascotSpeciesIdSchema>;

export const MascotPaletteIdSchema = z.enum([
  "original",
  "mint",
  "blue",
  "pink",
  "purple",
  "gold",
]);
export type MascotPaletteId = z.infer<typeof MascotPaletteIdSchema>;

export const MascotSelectionModeSchema = z.enum([
  "single",
  "varied",
  "custom_selection",
  "participant_choice",
  "community",
]);
export type MascotSelectionMode = z.infer<typeof MascotSelectionModeSchema>;

export const TrackIdSchema = z.enum([
  "countryside",
  "enchanted-forest",
  "community-festival",
  "cyber-city",
  "beach",
  "cerrado",
]);
export type TrackId = z.infer<typeof TrackIdSchema>;

export const GraphicsQualityProfileSchema = z.enum([
  "eco",
  "balanced",
  "cinematic",
]);
export type GraphicsQualityProfile = z.infer<
  typeof GraphicsQualityProfileSchema
>;

export const RendererModeSchema = z.enum(["three", "fallback_2d"]);
export type RendererMode = z.infer<typeof RendererModeSchema>;

export const RaceAnimationIntensitySchema = z.enum(["normal", "reduced"]);
export type RaceAnimationIntensity = z.infer<
  typeof RaceAnimationIntensitySchema
>;

export const RaceCelebrationStyleSchema = z.enum([
  "confetti",
  "podium",
  "minimal",
]);
export type RaceCelebrationStyle = z.infer<typeof RaceCelebrationStyleSchema>;

export const ReadinessStatusSchema = z.enum([
  "SELECTING",
  "READY",
  "AUTO_READY",
  "REMOVED",
]);
export type ReadinessStatus = z.infer<typeof ReadinessStatusSchema>;

export const SelectionSourceSchema = z.enum([
  "manual",
  "auto_timeout",
  "random",
  "default",
]);
export type SelectionSource = z.infer<typeof SelectionSourceSchema>;

export const RaceSessionStatusSchema = z.enum([
  "lobby",
  "ready_check",
  "ready_to_start",
  "locked",
  "countdown",
  "racing",
  "revealed",
  "finished",
]);
export type RaceSessionStatus = z.infer<typeof RaceSessionStatusSchema>;

export const CustomMascotSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1).default("default"),
  name: z.string().trim().min(1).max(60),
  mimeType: z.enum(["image/png", "image/webp"]),
  imageDataUrl: z
    .string()
    .min(10)
    .max(600_000)
    .refine(
      (val) =>
        val.startsWith("data:image/png;base64,") ||
        val.startsWith("data:image/webp;base64,"),
      "Only PNG or WebP data URLs are permitted",
    ),
  scale: z.number().min(0.5).max(2.0).default(1),
  orientation: z.enum(["right", "left"]).default("right"),
  createdAt: z.string(),
});
export type CustomMascot = z.infer<typeof CustomMascotSchema>;

export const CreateCustomMascotInputSchema = CustomMascotSchema.omit({
  id: true,
  workspaceId: true,
  createdAt: true,
});
export type CreateCustomMascotInput = z.infer<
  typeof CreateCustomMascotInputSchema
>;

export const ALL_MASCOT_SPECIES = MascotSpeciesIdSchema.options;
export const ALL_MASCOT_PALETTES = MascotPaletteIdSchema.options;

export const RaceConfigSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).default(""),
  themeId: RaceThemeIdSchema.default("duck"),
  trackId: TrackIdSchema.default("countryside"),
  mascotMode: MascotSelectionModeSchema.default("varied"),
  defaultSpecies: MascotSpeciesIdSchema.default("capybara"),
  defaultPalette: MascotPaletteIdSchema.default("original"),
  graphicsQuality: GraphicsQualityProfileSchema.default("balanced"),
  customMascotId: z.string().nullable().default(null),
  durationSeconds: z.number().int().min(5).max(60).default(12),
  winnerCount: z.number().int().min(1).max(20).default(1),
  allowRepeatWinners: z.boolean().default(false),
  showNames: z.boolean().default(true),
  soundEffects: z.boolean().default(true),
  animationIntensity: RaceAnimationIntensitySchema.default("normal"),
  celebrationStyle: RaceCelebrationStyleSchema.default("confetti"),
  // Mascot Racer 3.1 — Participant Readiness & Customization
  allowMascotSelection: z.boolean().default(true),
  allowPaletteSelection: z.boolean().default(true),
  allowedSpecies: z
    .array(MascotSpeciesIdSchema)
    .min(1)
    .default([...ALL_MASCOT_SPECIES]),
  allowedPalettes: z
    .array(MascotPaletteIdSchema)
    .min(1)
    .default([...ALL_MASCOT_PALETTES]),
  assignRandomOnJoin: z.boolean().default(true),
  selectionTimeoutSeconds: z.number().int().min(10).max(300).default(30),
  allowDuplicateCombinations: z.boolean().default(true),
  celebrationDurationSeconds: z.number().int().min(3).max(60).default(8),
});
export type RaceConfig = z.infer<typeof RaceConfigSchema>;

export const RaceRecordSchema = RaceConfigSchema.extend({
  id: z.string().min(1),
  workspaceId: z.string().min(1).default("default"),
  archived: z.boolean().default(false),
  activeSessionCode: z.string().nullable().default(null),
  sessionStatus: RaceSessionStatusSchema.nullable().default(null),
  participantCount: z.number().int().min(0).default(0),
  roundNumber: z.number().int().min(1).default(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RaceRecord = z.infer<typeof RaceRecordSchema>;

export const CreateRaceInputSchema = RaceConfigSchema;
export const UpdateRaceInputSchema = RaceConfigSchema.partial().extend({
  archived: z.boolean().optional(),
});

export const RacerEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  racerNumber: z.number().int().min(1).default(1),
  lane: z.number().int().min(0),
  species: MascotSpeciesIdSchema.default("duck"),
  palette: MascotPaletteIdSchema.default("original"),
  readinessStatus: ReadinessStatusSchema.default("SELECTING"),
  readyAt: z.string().nullable().default(null),
  selectionSource: SelectionSourceSchema.default("default"),
  connected: z.boolean().default(true),
  assetVersion: z.string().default("3.1"),
  isPelotonRepresentative: z.boolean().default(true),
  pelotonSize: z.number().int().min(1).default(1),
  speedProfile: z.array(z.number()).default([]),
});
export type RacerEntry = z.infer<typeof RacerEntrySchema>;

export const UpdateParticipantSelectionInputSchema = z.object({
  species: MascotSpeciesIdSchema.optional(),
  palette: MascotPaletteIdSchema.optional(),
  ready: z.boolean().optional(),
  randomize: z.boolean().optional(),
});
export type UpdateParticipantSelectionInput = z.infer<
  typeof UpdateParticipantSelectionInputSchema
>;

export const RaceWinnerSchema = z.object({
  participantId: z.string(),
  name: z.string(),
  position: z.number().int().min(1),
  racerNumber: z.number().int().min(1).optional(),
  species: MascotSpeciesIdSchema.optional(),
  palette: MascotPaletteIdSchema.optional(),
});
export type RaceWinner = z.infer<typeof RaceWinnerSchema>;

export const RaceRoundHistorySchema = z.object({
  roundNumber: z.number().int().min(1),
  executedAt: z.string(),
  eligibleCount: z.number().int().min(0),
  winners: z.array(RaceWinnerSchema),
  raceSeed: z.string(),
});
export type RaceRoundHistory = z.infer<typeof RaceRoundHistorySchema>;

export const ReadinessSummarySchema = z.object({
  total: z.number().int().min(0).default(0),
  eligible: z.number().int().min(0).default(0),
  selecting: z.number().int().min(0).default(0),
  ready: z.number().int().min(0).default(0),
  autoReady: z.number().int().min(0).default(0),
  removed: z.number().int().min(0).default(0),
  disconnected: z.number().int().min(0).default(0),
  allEligibleReady: z.boolean().default(false),
  canStartRace: z.boolean().default(false),
  startBlockedReason: z.string().nullable().default(null),
});
export type ReadinessSummary = z.infer<typeof ReadinessSummarySchema>;

export const RaceSessionPublicStateSchema = z.object({
  sessionId: z.string(),
  raceId: z.string(),
  code: z.string(),
  workspaceId: z.string(),
  config: RaceConfigSchema,
  customMascot: CustomMascotSchema.nullable().default(null),
  status: RaceSessionStatusSchema,
  roundNumber: z.number().int().min(1),
  registrationOpen: z.boolean(),
  selectionStartsAt: z.string().nullable().default(null),
  selectionExpiresAt: z.string().nullable().default(null),
  readiness: ReadinessSummarySchema.default({
    total: 0,
    eligible: 0,
    selecting: 0,
    ready: 0,
    autoReady: 0,
    removed: 0,
    disconnected: 0,
    allEligibleReady: false,
    canStartRace: false,
    startBlockedReason: null,
  }),
  participantCount: z.number().int().min(0),
  racers: z.array(RacerEntrySchema),
  allParticipants: z.array(RacerEntrySchema).default([]),
  countdownEndsAt: z.string().nullable().default(null),
  raceStartedAt: z.string().nullable().default(null),
  raceEndsAt: z.string().nullable().default(null),
  winners: z.array(RaceWinnerSchema).default([]),
  history: z.array(RaceRoundHistorySchema).default([]),
  stateVersion: z.number().int().min(1).default(1),
});
export type RaceSessionPublicState = z.infer<
  typeof RaceSessionPublicStateSchema
>;
