import { z } from "zod";
import { SessionSchema } from "./session.js";
import { StorageAssetUrlSchema } from "./storage.js";

export const RaffleStateSchema = z.enum([
  "idle",
  "registering",
  "drawing",
  "revealed",
  "completed",
]);
export const RaffleCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(SessionSchema.shape.publicCode);
export const RaffleCreateSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    prizeImageUrl: StorageAssetUrlSchema.optional(),
    maxWinnersPerDraw: z.number().int().min(1).max(1000).default(1),
    allowRepeatWinners: z.boolean().default(false),
  })
  .strict();
export const RaffleParticipantInputSchema = z
  .object({
    name: z
      .string()
      .transform((value) => value.normalize("NFKC").trim().replace(/\s+/g, " "))
      .pipe(
        z
          .string()
          .min(2)
          .max(100)
          .regex(/^[^\p{Cc}\p{Cf}]+$/u),
      ),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s().-]*$/)
      .transform((value) => value.replace(/\D/g, ""))
      .pipe(z.string().regex(/^\d{7,15}$/))
      .optional(),
  })
  .strict();
export const RaffleDrawInputSchema = z
  .object({
    roundNumber: z.number().int().positive(),
    count: z.number().int().min(1).max(1000),
  })
  .strict();
export const RaffleRevealInputSchema = z
  .object({ roundNumber: z.number().int().positive() })
  .strict();
export const RaffleRegistrationInputSchema = z
  .object({ state: z.enum(["open", "closed"]) })
  .strict();
export const RaffleSocketAuthSchema = z
  .object({
    code: RaffleCodeSchema,
    role: z.enum(["host", "participant", "screen"]).default("participant"),
    hostToken: z.string().max(128).optional(),
  })
  .strict();
export const RaffleWinnerSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});
export const RafflePendingDrawSchema = z.object({
  roundNumber: z.number().int().positive(),
  drawnAt: z.string().datetime(),
  revealAt: z.string().datetime(),
});
export const RaffleHistoryRoundSchema = RafflePendingDrawSchema.extend({
  revealedAt: z.string().datetime(),
  winners: z.array(RaffleWinnerSchema),
});
export const RafflePublicSnapshotSchema = z.object({
  id: z.string().uuid(),
  code: RaffleCodeSchema,
  title: z.string(),
  prizeImageUrl: StorageAssetUrlSchema.optional(),
  state: RaffleStateSchema,
  totalParticipants: z.number().int().nonnegative(),
  currentRound: z.number().int().nonnegative(),
  allowRepeatWinners: z.boolean(),
  registrationsOpen: z.boolean(),
  maxWinnersPerDraw: z.number().int().positive(),
  pendingDraw: RafflePendingDrawSchema.nullable(),
});
export type RaffleCreateInput = z.input<typeof RaffleCreateSchema>;
export type RafflePublicSnapshot = z.infer<typeof RafflePublicSnapshotSchema>;
export type RaffleHistoryRound = z.infer<typeof RaffleHistoryRoundSchema>;
export type RaffleWinner = z.infer<typeof RaffleWinnerSchema>;
export const RaffleEvents = {
  snapshot: "raffle:snapshot",
  participantJoined: "participant:joined",
  state: "raffle:state",
  countdown: "raffle:countdown",
  winners: "raffle:winners",
} as const;
export interface RaffleServerEvents {
  "raffle:snapshot": (
    snapshot: RafflePublicSnapshot & { rounds: RaffleHistoryRound[] },
  ) => void;
  "participant:joined": (payload: {
    count: number;
    participantName: string;
  }) => void;
  "raffle:state": (payload: {
    state: RafflePublicSnapshot["state"];
    registrationsOpen: boolean;
  }) => void;
  "raffle:countdown": (payload: {
    roundNumber: number;
    revealAt: string;
    durationSeconds: number;
  }) => void;
  "raffle:winners": (payload: {
    roundNumber: number;
    winners: RaffleWinner[];
  }) => void;
}

/** Minimal raffle protocol for mascot-racer domain dependency */
export const RaffleProtocolSchema = z.object({
  create: z
    .object({
      input: RaffleCreateSchema,
      output: z.object({
        id: z.string().uuid(),
        code: RaffleCodeSchema,
        hostToken: z.string(),
        session: z.object({
          code: RaffleCodeSchema,
          status: RaffleStateSchema,
          registrationsOpen: z.boolean(),
        }),
      }),
    })
    .strict(),
  register: z
    .object({
      input: z.object({
        code: RaffleCodeSchema,
        raffleInput: RaffleParticipantInputSchema,
      }),
      output: z.object({
        participantId: z.string().uuid(),
        name: z.string(),
        racerNumber: z.number().int().positive(),
        species: z.string(),
        palette: z.string(),
      }),
    })
    .strict(),
  admin: z
    .object({
      input: z.object({ code: RaffleCodeSchema, hostToken: z.string() }),
      output: z.object({
        registrationsOpen: z.boolean(),
        currentRound: z.number().int().nonnegative(),
        state: RaffleStateSchema,
      }),
    })
    .strict(),
  reveal: z
    .object({
      input: z.object({
        code: RaffleCodeSchema,
        hostToken: z.string(),
        roundNumber: z.number().int().positive(),
      }),
      output: z.object({ winners: z.array(RaffleWinnerSchema) }),
    })
    .strict(),
  draw: z
    .object({
      input: z.object({
        code: RaffleCodeSchema,
        hostToken: z.string(),
        roundNumber: z.number().int().positive(),
        count: z.number().int().positive(),
      }),
      output: z.object({ winners: z.array(RaffleWinnerSchema) }),
    })
    .strict(),
  registration: z
    .object({
      input: z.object({
        code: RaffleCodeSchema,
        hostToken: z.string(),
        state: z.enum(["open", "closed"]),
      }),
      output: z.void(),
    })
    .strict(),
});

export type RaffleProtocol = z.infer<typeof RaffleProtocolSchema>;
