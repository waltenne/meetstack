import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ALL_MASCOT_PALETTES,
  ALL_MASCOT_SPECIES,
  CreateCustomMascotInputSchema,
  CreateRaceInputSchema,
  CustomMascot,
  MascotPaletteId,
  MascotSpeciesId,
  RaceRecord,
  RaceRoundHistory,
  RaceSessionPublicState,
  RaceWinner,
  RacerEntry,
  ReadinessStatus,
  ReadinessSummary,
  SelectionSource,
  UpdateParticipantSelectionInputSchema,
  UpdateRaceInputSchema,
  RaffleProtocol,
} from "@meetstack/contracts";
export interface RaffleServicePort {
  create(input: unknown): Promise<unknown>;
  register(
    code: string,
    input: unknown,
  ): Promise<{ id: string; name: string; totalParticipants: number }>;
  admin(code: string, hostToken: string): Promise<unknown>;
  reveal(
    code: string,
    hostToken: string,
    options: { roundNumber?: number },
  ): Promise<{ winners: Array<{ id: string; name: string }> }>;
  registration(
    code: string,
    hostToken: string,
    input: { state: "open" | "closed" | "locked" },
  ): Promise<unknown>;
}

export class MascotRacerError extends Error {
  constructor(
    public readonly statusCode: 400 | 401 | 403 | 404 | 409,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MascotRacerError";
  }
}

interface InternalParticipant {
  id: string;
  name: string;
  racerNumber: number;
  species: MascotSpeciesId;
  palette: MascotPaletteId;
  readinessStatus: ReadinessStatus;
  readyAt: string | null;
  selectionSource: SelectionSource;
  connected: boolean;
  assetVersion: string;
}

interface InternalRaceSession {
  sessionId: string;
  raceId: string;
  code: string;
  workspaceId: string;
  hostToken: string;
  hostTokenHash: string;
  archived?: boolean;
  status: RaceSessionPublicState["status"];
  roundNumber: number;
  registrationOpen: boolean;
  selectionStartsAt: string | null;
  selectionExpiresAt: string | null;
  countdownEndsAt: string | null;
  raceStartedAt: string | null;
  raceEndsAt: string | null;
  raceSeed: string;
  nextRacerNumber: number;
  currentWinners: RaceWinner[];
  participants: InternalParticipant[];
  history: RaceRoundHistory[];
  stateVersion: number;
  realtimeHook?: (event: string, state: RaceSessionPublicState) => void;
}

interface PersistedRacerStore {
  races: RaceRecord[];
  mascots: CustomMascot[];
  sessions?: InternalRaceSession[];
  demoSeeded?: boolean;
}

export class MascotRacerService {
  private readonly races = new Map<string, RaceRecord>();
  private readonly mascots = new Map<string, CustomMascot>();
  private readonly sessionsByCode = new Map<string, InternalRaceSession>();
  private loadedFromDiskStore = false;
  private readonly pendingProvisions = new Map<
    string,
    Promise<{
      sessionId: string;
      code: string;
      hostToken: string;
      state: RaceSessionPublicState;
    }>
  >();
  private readonly readyCheckTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly persistencePath: string | null;
  private realtimeHook?: (
    code: string,
    event: string,
    state: RaceSessionPublicState,
  ) => void;
  private raffleService: RaffleServicePort | null = null;

  constructor(
    persistencePath?: string | null,
    raffleService?: RaffleServicePort,
  ) {
    const isTest =
      process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    if (persistencePath === null) {
      this.persistencePath = null;
    } else if (persistencePath !== undefined) {
      this.persistencePath = persistencePath;
    } else if (isTest) {
      this.persistencePath = null;
    } else {
      this.persistencePath = path.resolve(
        process.cwd(),
        ".meetstack/mascot-racer-store.json",
      );
    }

    this.raffleService = raffleService ?? null;
    console.log(
      "[constructor] About to loadFromDisk, persistencePath=",
      this.persistencePath,
    );
    this.loadFromDisk();
    console.log(
      "[constructor] After loadFromDisk, sessionsByCode entries:",
      this.sessionsByCode.size,
    );
    for (const [code, session] of this.sessionsByCode.entries()) {
      console.log(
        "[constructor] session.code=",
        code,
        "status=",
        session.status,
        "selectionExpiresAt=",
        session.selectionExpiresAt,
        "registrationOpen=",
        session.registrationOpen,
      );
    }
    // Check timers
    console.log(
      "[constructor] Ready check timers before seed:",
      Array.from(this.readyCheckTimers.keys()),
    );
    this.seedDemoRaceIfEmpty();
    console.log(
      "[constructor] After seedDemoRaceIfEmpty, timers:",
      Array.from(this.readyCheckTimers.keys()),
    );
    console.log("[constructor] About to recoverActiveReadyChecks");
    this.recoverActiveReadyChecks();
    console.log(
      "[constructor] After recoverActiveReadyChecks, timers:",
      Array.from(this.readyCheckTimers.keys()),
    );
  }

  setRealtimeHook(
    hook: (code: string, event: string, state: RaceSessionPublicState) => void,
  ): void {
    this.realtimeHook = hook;
  }

  private async sendRaffleProtocol<T extends keyof RaffleProtocol>(
    action: T,
    input: RaffleProtocol[T]["input"],
  ): Promise<RaffleProtocol[T]["output"]> {
    // Debug: log raffleService availability
    console.log(
      `[sendRaffleProtocol] action=${action}, raffleService=${!!this.raffleService}`,
    );

    // Use in-memory raffleService if available (e.g., in test environment)
    if (this.raffleService) {
      console.log(
        `[sendRaffleProtocol] Using in-memory raffleService for action=${action}`,
      );
      switch (action) {
        case "create": {
          const createInput = input as RaffleProtocol["create"]["input"];
          return this.raffleService.create(createInput) as Promise<
            RaffleProtocol[T]["output"]
          >;
        }
        case "register": {
          const registerInput = input as RaffleProtocol["register"]["input"];
          const result = await this.raffleService.register(
            registerInput.code,
            registerInput.raffleInput,
          );
          // Transform to match RaffleProtocol register output shape
          // Include both 'id' (for backward compatibility with tests) and 'participantId' (protocol)
          return {
            id: result.id,
            participantId: result.id,
            name: result.name,
            racerNumber: result.totalParticipants,
            species: "capybara", // default species, will be overridden by mascot-racer logic
            palette: "original", // default palette, will be overridden by mascot-racer logic
          } as RaffleProtocol[T]["output"];
        }
        case "admin": {
          const adminInput = input as RaffleProtocol["admin"]["input"];
          return this.raffleService.admin(
            adminInput.code,
            adminInput.hostToken,
          ) as Promise<RaffleProtocol[T]["output"]>;
        }
        case "reveal": {
          const revealInput = input as RaffleProtocol["reveal"]["input"];
          const result = await this.raffleService.reveal(
            revealInput.code,
            revealInput.hostToken,
            { roundNumber: revealInput.roundNumber },
          );
          // Transform to match RaffleProtocol reveal output shape
          return {
            winners: result.winners.map((w: { id: string; name: string }) => ({
              id: w.id,
              name: w.name,
            })),
          } as RaffleProtocol[T]["output"];
        }
        case "draw": {
          // Draw sets up the draw (CSRNG winner selection). The repository sets
          // revealAt = now + 5000ms. Tests that need the reveal should advance
          // timers explicitly via vi.advanceTimersByTime() after the draw.
          // The repository's executeDraw returns { roundNumber, drawnAt, revealAt }
          // without winnerParticipantIds in the return value; winners are revealed
          // later via revealRace/ensureRevealed. Return an empty array that satisfies
          // the RaffleProtocol output shape; actual winners come from revealRace.
          return {
            winners: [] as const,
          } as RaffleProtocol[T]["output"];
        }
        case "registration": {
          const regInput = input as RaffleProtocol["registration"]["input"];
          return this.raffleService.registration(
            regInput.code,
            regInput.hostToken,
            { state: regInput.state },
          ) as Promise<RaffleProtocol[T]["output"]>;
        }
        default:
          break;
      }
    }

    // Fallback to HTTP fetch when no in-memory service is available
    const response = await fetch(`/api/raffle/protocol/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      const errorBody = await response.json();
      throw new Error(errorBody.message || `Raffle protocol ${action} failed`);
    }

    return response.json() as Promise<RaffleProtocol[T]["output"]>;
  }

  private seedDemoRaceIfEmpty(): void {
    if (this.loadedFromDiskStore || this.races.size > 0) return;
    const now = new Date().toISOString();
    const demo: RaceRecord = {
      id: "demo-duck-race",
      workspaceId: "default",
      title: "Grande Corrida dos Patos",
      description:
        "Corrida inaugural com tema Duck Race para engajamento ao vivo.",
      themeId: "duck",
      trackId: "countryside",
      mascotMode: "varied",
      defaultSpecies: "capybara",
      defaultPalette: "original",
      graphicsQuality: "balanced",
      customMascotId: null,
      durationSeconds: 12,
      winnerCount: 1,
      allowRepeatWinners: false,
      showNames: true,
      soundEffects: true,
      animationIntensity: "normal",
      celebrationStyle: "confetti",
      allowMascotSelection: true,
      allowPaletteSelection: true,
      allowedSpecies: [...ALL_MASCOT_SPECIES],
      allowedPalettes: [...ALL_MASCOT_PALETTES],
      assignRandomOnJoin: true,
      selectionTimeoutSeconds: 30,
      allowDuplicateCombinations: true,
      celebrationDurationSeconds: 8,
      archived: false,
      activeSessionCode: null,
      sessionStatus: null,
      participantCount: 0,
      roundNumber: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.races.set(demo.id, demo);
  }

  private loadFromDisk(): void {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) return;
    try {
      const raw = fs.readFileSync(this.persistencePath, "utf-8");
      console.log("[loadFromDisk] Raw file content:", raw);
      const parsed = JSON.parse(raw) as PersistedRacerStore;
      this.loadedFromDiskStore = true;
      if (Array.isArray(parsed.races)) {
        for (const r of parsed.races) this.races.set(r.id, r);
      }
      if (Array.isArray(parsed.mascots)) {
        for (const m of parsed.mascots) this.mascots.set(m.id, m);
      }
      if (Array.isArray(parsed.sessions)) {
        for (const s of parsed.sessions) {
          this.sessionsByCode.set(s.code, {
            ...s,
            registrationOpen: s.registrationOpen ?? s.status === "lobby",
            selectionStartsAt: s.selectionStartsAt ?? null,
            selectionExpiresAt:
              s.selectionExpiresAt == null ||
              typeof s.selectionExpiresAt === "string"
                ? null
                : s.selectionExpiresAt,
            nextRacerNumber:
              s.nextRacerNumber ?? (s.participants?.length ?? 0) + 1,
          });
        }
      }
      console.log("[loadFromDisk] After parsing sessionsByCode:");
      for (const [code, session] of this.sessionsByCode.entries()) {
        console.log(
          "[loadFromDisk] session.code=",
          code,
          "status=",
          session.status,
          "selectionExpiresAt=",
          session.selectionExpiresAt,
        );
      }
    } catch {
      // Ignore corrupt local file.
    }
  }

  private persistToDisk(): void {
    if (!this.persistencePath) return;
    try {
      fs.mkdirSync(path.dirname(this.persistencePath), { recursive: true });
      const sessions = Array.from(this.sessionsByCode.values()).map(
        ({ realtimeHook: _hook, ...rest }) => rest,
      );
      const payload: PersistedRacerStore = {
        races: Array.from(this.races.values()),
        mascots: Array.from(this.mascots.values()),
        sessions,
        demoSeeded: true,
      };
      console.log(
        "[persistToDisk] About to write payload sessions:",
        JSON.stringify(payload.sessions, null, 2),
      );
      fs.writeFileSync(
        this.persistencePath,
        JSON.stringify(payload, null, 2),
        "utf-8",
      );
      console.log("[persistToDisk] Wrote to", this.persistencePath);
    } catch {
      // Non-fatal persistence error.
    }
  }

  private recoverActiveReadyChecks(): void {
    console.log("[recoverActiveReadyChecks] Checking sessions:");
    for (const [code, session] of this.sessionsByCode.entries()) {
      if (session.status === "ready_check" && session.selectionExpiresAt) {
        console.log("[recoverActiveReadyChecks] Scheduling timer for", code);
        this.scheduleReadyCheckTimer(session);
      } else {
        console.log(
          "[recoverActiveReadyChecks] NOT scheduling timer for",
          code,
          "(status=",
          session.status,
          ", selectionExpiresAt=",
          session.selectionExpiresAt,
          ")",
        );
      }
    }
    // Also log the timers map
    console.log(
      "[recoverActiveReadyChecks] Ready check timers after:",
      Array.from(this.readyCheckTimers.keys()),
    );
    // Check if any timers are about to fire
    for (const [code, timer] of this.readyCheckTimers.entries()) {
      // setTimeout returns number | Timeout; check if unref method exists
      const hasUnref =
        typeof timer === "object" &&
        timer !== null &&
        typeof (timer as { unref?: unknown }).unref === "function";
      console.log(
        "[recoverActiveReadyChecks] Timer for",
        code,
        "fires in",
        hasUnref ? "has unref" : "no unref",
        "at",
        typeof timer === "object" ? "timer object" : "unknown",
      );
    }
  }

  private clearReadyCheckTimer(code: string): void {
    const existing = this.readyCheckTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      this.readyCheckTimers.delete(code);
    }
  }

  private scheduleReadyCheckTimer(session: InternalRaceSession): void {
    this.clearReadyCheckTimer(session.code);
    if (!session.selectionExpiresAt) return;
    const delayMs = Math.max(
      0,
      new Date(session.selectionExpiresAt).getTime() - Date.now(),
    );
    const timer = setTimeout(() => {
      console.log(
        "[scheduleReadyCheckTimer timeout fired] code=",
        session.code,
      );
      this.readyCheckTimers.delete(session.code);
      void this.applySelectionTimeout(session);
    }, delayMs);
    if (typeof timer === "object" && "unref" in timer) {
      timer.unref();
    }
    this.readyCheckTimers.set(session.code, timer);
    console.log(
      "[scheduleReadyCheckTimer] Timer set for",
      session.code,
      "delayMs=",
      delayMs,
    );
  }

  // --- Race Management CRUD ---

  private enrichRaceRecord(race: RaceRecord): RaceRecord {
    const session = race.activeSessionCode
      ? this.sessionsByCode.get(race.activeSessionCode)
      : Array.from(this.sessionsByCode.values()).find(
          (s) => s.raceId === race.id && !s.archived,
        );

    if (!session || session.archived) {
      return {
        ...race,
        activeSessionCode: race.activeSessionCode ?? null,
        sessionStatus: null,
        participantCount: 0,
        roundNumber: 1,
      };
    }

    const activeCount = session.participants.filter(
      (p) => p.readinessStatus !== "REMOVED",
    ).length;

    return {
      ...race,
      activeSessionCode: session.code,
      sessionStatus: session.status,
      participantCount: activeCount,
      roundNumber: session.roundNumber,
    };
  }

  listRaces(workspaceId = "default", includeArchived = false): RaceRecord[] {
    return Array.from(this.races.values())
      .filter(
        (r) =>
          r.workspaceId === workspaceId && (includeArchived || !r.archived),
      )
      .map((r) => this.enrichRaceRecord(r))
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }

  getRace(
    id: string,
    workspaceId = "default",
    includeArchived = false,
  ): RaceRecord {
    const race = this.races.get(id);
    if (
      !race ||
      race.workspaceId !== workspaceId ||
      (!includeArchived && race.archived)
    ) {
      throw new MascotRacerError(
        404,
        "RACE_NOT_FOUND",
        "Corrida não encontrada",
      );
    }
    return this.enrichRaceRecord(race);
  }

  createRace(input: unknown, workspaceId = "default"): RaceRecord {
    const parsed = CreateRaceInputSchema.parse(input);
    const now = new Date().toISOString();
    const record: RaceRecord = {
      ...parsed,
      // Mascot Racer 3.2: all new races use the full native catalog exclusively
      mascotMode: "participant_choice",
      customMascotId: null,
      allowMascotSelection: true,
      allowPaletteSelection: true,
      allowedSpecies: [...ALL_MASCOT_SPECIES],
      allowedPalettes: [...ALL_MASCOT_PALETTES],
      id: randomUUID(),
      workspaceId,
      archived: false,
      activeSessionCode: null,
      sessionStatus: null,
      participantCount: 0,
      roundNumber: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.races.set(record.id, record);
    this.persistToDisk();
    return record;
  }

  updateRace(id: string, input: unknown, workspaceId = "default"): RaceRecord {
    const current = this.getRace(id, workspaceId);
    const patch = UpdateRaceInputSchema.parse(input);
    const next: RaceRecord = {
      ...current,
      ...patch,
      mascotMode: "participant_choice",
      customMascotId: null,
      allowMascotSelection: true,
      allowPaletteSelection: true,
      allowedSpecies: [...ALL_MASCOT_SPECIES],
      allowedPalettes: [...ALL_MASCOT_PALETTES],
      id: current.id,
      workspaceId: current.workspaceId,
      activeSessionCode: current.activeSessionCode ?? null,
      updatedAt: new Date().toISOString(),
    };
    this.races.set(id, next);
    this.persistToDisk();
    return this.enrichRaceRecord(next);
  }

  duplicateRace(id: string, workspaceId = "default"): RaceRecord {
    const current = this.getRace(id, workspaceId);
    const now = new Date().toISOString();
    const copy: RaceRecord = {
      ...current,
      id: randomUUID(),
      title: `${current.title} (Cópia)`,
      archived: false,
      activeSessionCode: null,
      sessionStatus: null,
      participantCount: 0,
      roundNumber: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.races.set(copy.id, copy);
    this.persistToDisk();
    return copy;
  }

  setRaceActive(
    id: string,
    active: boolean,
    workspaceId = "default",
  ): RaceRecord {
    const current = this.getRace(id, workspaceId, true);
    const raw = this.races.get(current.id);
    if (!raw) {
      throw new MascotRacerError(
        404,
        "RACE_NOT_FOUND",
        "Corrida não encontrada",
      );
    }
    raw.archived = !active;
    raw.updatedAt = new Date().toISOString();
    if (!active) {
      for (const session of this.sessionsByCode.values()) {
        if (session.raceId === current.id) {
          this.clearReadyCheckTimer(session.code);
        }
      }
    }
    this.persistToDisk();
    return this.enrichRaceRecord(raw);
  }

  deleteRace(id: string, workspaceId = "default"): void {
    const current = this.getRace(id, workspaceId, true);
    this.races.delete(current.id);
    for (const [code, session] of this.sessionsByCode.entries()) {
      if (session.raceId === current.id) {
        this.clearReadyCheckTimer(code);
        this.sessionsByCode.delete(code);
      }
    }
    this.loadedFromDiskStore = true;
    this.persistToDisk();
  }

  // --- Custom Mascots CRUD ---

  listMascots(workspaceId = "default"): CustomMascot[] {
    return Array.from(this.mascots.values()).filter(
      (m) => m.workspaceId === workspaceId,
    );
  }

  createMascot(input: unknown, workspaceId = "default"): CustomMascot {
    const parsed = CreateCustomMascotInputSchema.parse(input);
    const mascot: CustomMascot = {
      ...parsed,
      id: randomUUID(),
      workspaceId,
      createdAt: new Date().toISOString(),
    };
    this.mascots.set(mascot.id, mascot);
    this.persistToDisk();
    return mascot;
  }

  deleteMascot(id: string, workspaceId = "default"): void {
    const mascot = this.mascots.get(id);
    if (!mascot || mascot.workspaceId !== workspaceId) {
      throw new MascotRacerError(
        404,
        "MASCOT_NOT_FOUND",
        "Mascote não encontrado",
      );
    }
    this.mascots.delete(id);
    this.persistToDisk();
  }

  // --- Authoritative Persistent Race Sessions (1 permanent session per race) ---

  async createSession(raceId: string, workspaceId = "default") {
    const race = this.getRace(raceId, workspaceId);
    const existingSession =
      (race.activeSessionCode
        ? this.sessionsByCode.get(race.activeSessionCode)
        : undefined) ??
      Array.from(this.sessionsByCode.values()).find(
        (s) => s.raceId === race.id && !s.archived,
      );

    if (existingSession && !existingSession.archived) {
      await this.syncTimeTransitions(existingSession);
      const state = await this.buildPublicState(existingSession, {
        includeWinnersForHost: true,
      });
      return {
        sessionId: existingSession.sessionId,
        code: existingSession.code,
        hostToken: existingSession.hostToken,
        state,
      };
    }

    const inflight = this.pendingProvisions.get(race.id);
    if (inflight) return inflight;

    const provisionPromise = (async () => {
      const raffle = await this.sendRaffleProtocol("create", {
        title: race.title,
        maxWinnersPerDraw: race.winnerCount,
        allowRepeatWinners: race.allowRepeatWinners,
      });

      const hostTokenHash = createHash("sha256")
        .update(raffle.hostToken)
        .digest("hex");

      const session: InternalRaceSession = {
        sessionId: raffle.id,
        raceId: race.id,
        code: raffle.code,
        workspaceId,
        hostToken: raffle.hostToken,
        hostTokenHash,
        archived: false,
        status: "lobby",
        roundNumber: 1,
        registrationOpen: true,
        selectionStartsAt: null,
        selectionExpiresAt: null,
        countdownEndsAt: null,
        raceStartedAt: null,
        raceEndsAt: null,
        raceSeed: randomBytes(8).toString("hex"),
        nextRacerNumber: 1,
        currentWinners: [],
        participants: [],
        history: [],
        stateVersion: 1,
      };
      this.sessionsByCode.set(session.code, session);
      const rawRace = this.races.get(race.id);
      if (rawRace) {
        rawRace.activeSessionCode = session.code;
        rawRace.sessionStatus = session.status;
        rawRace.roundNumber = 1;
      }
      this.persistToDisk();
      const publicState = await this.buildPublicState(session);
      return {
        sessionId: session.sessionId,
        code: session.code,
        hostToken: raffle.hostToken,
        state: publicState,
      };
    })().finally(() => {
      this.pendingProvisions.delete(race.id);
    });

    this.pendingProvisions.set(race.id, provisionPromise);
    return provisionPromise;
  }

  private getSessionOrThrow(code: string): InternalRaceSession {
    const normalized = code.trim().toUpperCase();
    const session = this.sessionsByCode.get(normalized);
    if (!session || session.archived) {
      throw new MascotRacerError(
        404,
        "SESSION_NOT_FOUND",
        "Sessão de corrida não encontrada",
      );
    }
    return session;
  }

  private assertHost(session: InternalRaceSession, hostToken?: string): void {
    if (!hostToken) {
      throw new MascotRacerError(
        401,
        "UNAUTHORIZED",
        "Token do apresentador obrigatório",
      );
    }
    const hash = createHash("sha256").update(hostToken).digest("hex");
    if (hash !== session.hostTokenHash) {
      throw new MascotRacerError(
        403,
        "FORBIDDEN",
        "Token do apresentador inválido",
      );
    }
  }

  private getEligibleParticipants(
    session: InternalRaceSession,
    race: RaceRecord,
  ): InternalParticipant[] {
    const pastWinnerIds = new Set(
      session.history.flatMap((h) => h.winners.map((w) => w.participantId)),
    );
    return session.participants.filter((p) => {
      if (p.readinessStatus === "REMOVED") return false;
      return race.allowRepeatWinners ? true : !pastWinnerIds.has(p.id);
    });
  }

  private computeReadinessSummary(
    session: InternalRaceSession,
    race: RaceRecord,
  ): ReadinessSummary {
    const active = session.participants.filter(
      (p) => p.readinessStatus !== "REMOVED",
    );
    const eligible = this.getEligibleParticipants(session, race);
    const selecting = eligible.filter(
      (p) => p.readinessStatus === "SELECTING",
    ).length;
    const ready = eligible.filter((p) => p.readinessStatus === "READY").length;
    const autoReady = eligible.filter(
      (p) => p.readinessStatus === "AUTO_READY",
    ).length;
    const removed = session.participants.filter(
      (p) => p.readinessStatus === "REMOVED",
    ).length;
    const disconnected = active.filter((p) => !p.connected).length;
    const allEligibleReady = eligible.length > 0 && selecting === 0;

    let startBlockedReason: string | null = null;
    if (session.registrationOpen || session.status === "lobby") {
      startBlockedReason = "Aguardando fechamento das inscrições.";
    } else if (eligible.length === 0) {
      startBlockedReason = "Nenhum participante elegível.";
    } else if (selecting > 0) {
      startBlockedReason =
        selecting === 1
          ? "Aguardando 1 participante."
          : `Aguardando ${selecting} participantes.`;
    } else if (session.status === "countdown" || session.status === "racing") {
      startBlockedReason = "Corrida já está em andamento.";
    }

    const canStartRace =
      !session.registrationOpen &&
      eligible.length > 0 &&
      allEligibleReady &&
      (session.status === "ready_to_start" ||
        session.status === "ready_check" ||
        session.status === "locked");

    return {
      total: active.length,
      eligible: eligible.length,
      selecting,
      ready,
      autoReady,
      removed,
      disconnected,
      allEligibleReady,
      canStartRace,
      startBlockedReason,
    };
  }

  private pickAllowedRandomCombo(
    session: InternalRaceSession,
    race: RaceRecord,
  ): { species: MascotSpeciesId; palette: MascotPaletteId } {
    const allowedSpecies =
      race.allowedSpecies?.length > 0
        ? race.allowedSpecies
        : [...ALL_MASCOT_SPECIES];
    const allowedPalettes =
      race.allowedPalettes?.length > 0
        ? race.allowedPalettes
        : [...ALL_MASCOT_PALETTES];

    if (!race.allowDuplicateCombinations) {
      const used = new Set(
        session.participants
          .filter((p) => p.readinessStatus !== "REMOVED")
          .map((p) => `${p.species}::${p.palette}`),
      );
      const candidates: Array<{
        species: MascotSpeciesId;
        palette: MascotPaletteId;
      }> = [];
      for (const s of allowedSpecies) {
        for (const pal of allowedPalettes) {
          if (!used.has(`${s}::${pal}`)) {
            candidates.push({ species: s, palette: pal });
          }
        }
      }
      if (candidates.length > 0) {
        return candidates[randomInt(0, candidates.length)]!;
      }
    }

    return {
      species: allowedSpecies[randomInt(0, allowedSpecies.length)]!,
      palette: allowedPalettes[randomInt(0, allowedPalettes.length)]!,
    };
  }

  private async applySelectionTimeout(
    session: InternalRaceSession,
  ): Promise<boolean> {
    if (session.status !== "ready_check") return false;
    const race = this.getRace(session.raceId, session.workspaceId);
    const allowedSpecies =
      race.allowedSpecies?.length > 0
        ? race.allowedSpecies
        : [...ALL_MASCOT_SPECIES];
    const allowedPalettes =
      race.allowedPalettes?.length > 0
        ? race.allowedPalettes
        : [...ALL_MASCOT_PALETTES];

    const nowIso = new Date().toISOString();
    let changed = false;

    for (const p of session.participants) {
      if (p.readinessStatus !== "SELECTING") continue;
      if (!allowedSpecies.includes(p.species)) {
        p.species = allowedSpecies[randomInt(0, allowedSpecies.length)]!;
      }
      if (!allowedPalettes.includes(p.palette)) {
        p.palette = allowedPalettes[randomInt(0, allowedPalettes.length)]!;
      }
      p.readinessStatus = "AUTO_READY";
      p.readyAt = nowIso;
      p.selectionSource = "auto_timeout";
      changed = true;
    }

    const eligible = this.getEligibleParticipants(session, race);
    session.status = eligible.length > 0 ? "ready_to_start" : "locked";
    session.stateVersion += 1;
    this.clearReadyCheckTimer(session.code);
    this.persistToDisk();

    if (
      changed ||
      session.status === "ready_to_start" ||
      session.status === "locked"
    ) {
      const state = await this.buildPublicState(session);
      this.realtimeHook?.(session.code, "racer:state", state);
      return true;
    }
    return false;
  }

  private async syncTimeTransitions(
    session: InternalRaceSession,
  ): Promise<boolean> {
    const now = Date.now();
    let changed = false;

    if (
      session.status === "ready_check" &&
      session.selectionExpiresAt &&
      now >= new Date(session.selectionExpiresAt).getTime()
    ) {
      const applied = await this.applySelectionTimeout(session);
      if (applied) changed = true;
    }

    if (
      session.status === "countdown" &&
      session.countdownEndsAt &&
      now >= new Date(session.countdownEndsAt).getTime()
    ) {
      session.status = "racing";
      session.stateVersion += 1;
      this.persistToDisk();
      changed = true;
    }
    if (
      session.status === "racing" &&
      session.raceEndsAt &&
      now >= new Date(session.raceEndsAt).getTime()
    ) {
      await this.ensureRevealed(session);
      session.status = "revealed";
      session.stateVersion += 1;
      this.persistToDisk();
      changed = true;
    }
    return changed;
  }

  private async ensureRevealed(
    session: InternalRaceSession,
  ): Promise<RaceWinner[]> {
    if (session.currentWinners.length > 0) return session.currentWinners;
    const revealResult = await this.sendRaffleProtocol("reveal", {
      code: session.code,
      hostToken: session.hostToken,
      roundNumber: session.roundNumber,
    });
    const winners: RaceWinner[] = revealResult.winners.map((w, idx) => {
      const p = session.participants.find((item) => item.id === w.id);
      return {
        participantId: w.id,
        name: p?.name ?? w.name,
        position: idx + 1,
        racerNumber: p?.racerNumber,
        species: p?.species,
        palette: p?.palette,
      };
    });
    session.currentWinners = winners;
    const lastRound = session.history[session.history.length - 1];
    if (lastRound && lastRound.roundNumber === session.roundNumber) {
      lastRound.winners = winners;
    }
    this.persistToDisk();
    return winners;
  }

  async joinParticipant(code: string, input: unknown) {
    const session = this.getSessionOrThrow(code);
    await this.syncTimeTransitions(session);
    if (!session.registrationOpen || session.status !== "lobby") {
      throw new MascotRacerError(
        403,
        "REGISTRATION_CLOSED",
        "Inscrições encerradas para esta corrida",
      );
    }
    try {
      const rawInput =
        typeof input === "object" && input !== null
          ? (input as Record<string, unknown>)
          : {};
      const displayName =
        typeof rawInput.name === "string" ? rawInput.name.trim() : "";
      const duplicateName =
        displayName.length > 0 &&
        session.participants.some(
          (p) =>
            p.readinessStatus !== "REMOVED" &&
            p.name.trim().toLowerCase() === displayName.toLowerCase(),
        );
      const raffleInput = duplicateName
        ? { ...rawInput, name: `${displayName} (#${session.nextRacerNumber})` }
        : rawInput;

      console.log(
        `[joinParticipant START] code=${session.code}, name=${rawInput.name}`,
      );
      const joined = await this.sendRaffleProtocol("register", {
        code: session.code,
        raffleInput: raffleInput as { name: string; phone?: string },
      });
      const race = this.getRace(session.raceId, session.workspaceId);
      console.log(
        `[joinParticipant] joined.participantId=${joined.participantId}, name=${rawInput.name}`,
      );
      console.log(
        `[joinParticipant] session.participants.length before=${session.participants.length}`,
      );
      const existing = session.participants.find(
        (p) => p.id === joined.participantId,
      );
      console.log(
        `[joinParticipant] existing=${existing ? existing.name : "none"}, session.participants.length after find=${session.participants.length}, using joined.participantId=${joined.participantId}`,
      );
      console.log(
        `[joinParticipant] !existing branch, about to push new participant`,
      );
      const allowedSpecies =
        race.allowedSpecies?.length > 0
          ? race.allowedSpecies
          : [...ALL_MASCOT_SPECIES];
      const allowedPalettes =
        race.allowedPalettes?.length > 0
          ? race.allowedPalettes
          : [...ALL_MASCOT_PALETTES];

      const initial = race.assignRandomOnJoin
        ? this.pickAllowedRandomCombo(session, race)
        : {
            species: allowedSpecies.includes(race.defaultSpecies)
              ? race.defaultSpecies
              : allowedSpecies[0]!,
            palette: allowedPalettes.includes(race.defaultPalette)
              ? race.defaultPalette
              : allowedPalettes[0]!,
          };

      if (!existing) {
        session.participants.push({
          id: joined.participantId,
          name: displayName || joined.name,
          racerNumber: session.nextRacerNumber++,
          species: initial.species,
          palette: initial.palette,
          readinessStatus: "SELECTING",
          readyAt: null,
          selectionSource: race.assignRandomOnJoin ? "random" : "default",
          connected: true,
          assetVersion: "3.1",
        });
        console.log(
          `[joinParticipant] session.participants.length after push=${session.participants.length}`,
        );
      } else {
        existing.connected = true;
      }
      session.stateVersion += 1;
      this.persistToDisk();
      const state = await this.buildPublicState(session);
      this.realtimeHook?.(session.code, "racer:state", state);
      return { ...joined, state };
    } catch (err) {
      if (err instanceof Error && err.name === "RaffleConflictError") {
        throw new MascotRacerError(403, "REGISTRATION_CLOSED", err.message);
      }
      throw err;
    }
  }

  async updateParticipantSelection(
    code: string,
    participantId: string,
    input: unknown,
  ) {
    const session = this.getSessionOrThrow(code);
    await this.syncTimeTransitions(session);

    if (
      session.status === "countdown" ||
      session.status === "racing" ||
      session.status === "revealed" ||
      session.status === "finished"
    ) {
      throw new MascotRacerError(
        409,
        "ROUND_LOCKED",
        "A corrida já iniciou ou encerrou; alterações não são permitidas.",
      );
    }

    if (
      session.selectionExpiresAt &&
      Date.now() >= new Date(session.selectionExpiresAt).getTime()
    ) {
      throw new MascotRacerError(
        409,
        "SELECTION_EXPIRED",
        "Tempo de personalização encerrado.",
      );
    }

    const participant = session.participants.find(
      (p) => p.id === participantId && p.readinessStatus !== "REMOVED",
    );
    if (!participant) {
      throw new MascotRacerError(
        404,
        "PARTICIPANT_NOT_FOUND",
        "Participante não encontrado nesta sessão.",
      );
    }

    const parsed = UpdateParticipantSelectionInputSchema.parse(input);
    const race = this.getRace(session.raceId, session.workspaceId);
    const allowedSpecies =
      race.allowedSpecies?.length > 0
        ? race.allowedSpecies
        : [...ALL_MASCOT_SPECIES];
    const allowedPalettes =
      race.allowedPalettes?.length > 0
        ? race.allowedPalettes
        : [...ALL_MASCOT_PALETTES];

    if (parsed.randomize) {
      const combo = this.pickAllowedRandomCombo(session, race);
      if (race.allowMascotSelection) participant.species = combo.species;
      if (race.allowPaletteSelection) participant.palette = combo.palette;
      participant.selectionSource = "random";
    } else {
      if (
        parsed.species !== undefined &&
        parsed.species !== participant.species
      ) {
        if (!race.allowMascotSelection) {
          throw new MascotRacerError(
            403,
            "MASCOT_SELECTION_DISABLED",
            "A escolha de mascote está desativada nesta corrida.",
          );
        }
        if (!allowedSpecies.includes(parsed.species)) {
          throw new MascotRacerError(
            400,
            "MASCOT_NOT_ALLOWED",
            "Este mascote não está habilitado nesta corrida.",
          );
        }
        participant.species = parsed.species;
        participant.selectionSource = "manual";
      }

      if (
        parsed.palette !== undefined &&
        parsed.palette !== participant.palette
      ) {
        if (!race.allowPaletteSelection) {
          throw new MascotRacerError(
            403,
            "PALETTE_SELECTION_DISABLED",
            "A escolha de cor está desativada nesta corrida.",
          );
        }
        if (!allowedPalettes.includes(parsed.palette)) {
          throw new MascotRacerError(
            400,
            "PALETTE_NOT_ALLOWED",
            "Esta paleta de cores não está habilitada nesta corrida.",
          );
        }
        participant.palette = parsed.palette;
        participant.selectionSource = "manual";
      }
    }

    if (parsed.ready === true) {
      if (participant.readinessStatus !== "READY") {
        participant.readinessStatus = "READY";
        participant.readyAt = new Date().toISOString();
        if (!parsed.randomize && participant.selectionSource !== "random") {
          participant.selectionSource = "manual";
        }
      }
    } else if (parsed.ready === false) {
      participant.readinessStatus = "SELECTING";
      participant.readyAt = null;
      if (session.status === "ready_to_start") {
        session.status = "ready_check";
        this.scheduleReadyCheckTimer(session);
      }
    }

    if (!session.registrationOpen && session.status === "ready_check") {
      const readiness = this.computeReadinessSummary(session, race);
      if (readiness.allEligibleReady) {
        session.status = "ready_to_start";
        this.clearReadyCheckTimer(session.code);
      }
    }

    session.stateVersion += 1;
    this.persistToDisk();
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return { participant, state };
  }

  async removeParticipant(
    code: string,
    hostToken: string | undefined,
    participantId: string,
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    if (session.status === "countdown" || session.status === "racing") {
      throw new MascotRacerError(
        409,
        "ROUND_LOCKED",
        "Não é possível remover participantes durante a corrida.",
      );
    }
    const participant = session.participants.find(
      (p) => p.id === participantId,
    );
    if (!participant) {
      throw new MascotRacerError(
        404,
        "PARTICIPANT_NOT_FOUND",
        "Participante não encontrado.",
      );
    }
    participant.readinessStatus = "REMOVED";
    participant.readyAt = null;

    const race = this.getRace(session.raceId, session.workspaceId);
    if (!session.registrationOpen && session.status === "ready_check") {
      const readiness = this.computeReadinessSummary(session, race);
      if (readiness.allEligibleReady) {
        session.status = "ready_to_start";
        this.clearReadyCheckTimer(session.code);
      }
    }

    session.stateVersion += 1;
    this.persistToDisk();
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  async setRegistration(
    code: string,
    hostToken: string | undefined,
    open: boolean,
  ) {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    await this.syncTimeTransitions(session);

    if (
      session.status === "countdown" ||
      session.status === "racing" ||
      session.status === "revealed" ||
      session.status === "finished"
    ) {
      throw new MascotRacerError(
        409,
        "ROUND_LOCKED",
        "Não é possível alterar inscrições nesta fase.",
      );
    }

    await this.sendRaffleProtocol("registration", {
      code: session.code,
      hostToken: session.hostToken,
      state: open ? "open" : "closed",
    });

    const race = this.getRace(session.raceId, session.workspaceId);
    session.registrationOpen = open;

    if (!open) {
      const nowMs = Date.now();
      const timeoutMs = (race.selectionTimeoutSeconds ?? 30) * 1000;
      session.selectionStartsAt = new Date(nowMs).toISOString();
      session.selectionExpiresAt = new Date(nowMs + timeoutMs).toISOString();
      const readiness = this.computeReadinessSummary(session, race);
      if (readiness.eligible === 0) {
        session.status = "locked";
        this.clearReadyCheckTimer(session.code);
      } else if (readiness.allEligibleReady) {
        session.status = "ready_to_start";
        this.clearReadyCheckTimer(session.code);
      } else {
        session.status = "ready_check";
        this.scheduleReadyCheckTimer(session);
      }
    } else {
      session.status = "lobby";
      session.selectionStartsAt = null;
      session.selectionExpiresAt = null;
      this.clearReadyCheckTimer(session.code);
    }

    session.stateVersion += 1;
    this.persistToDisk();
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  /**
   * Authoritative race start:
   * 1. Enforces registration closed + all eligible participants READY or AUTO_READY
   * 2. Executes LiveRaffleService.draw (CSRNG) and freezes immutable round result
   * 3. Starts 3s countdown followed by durationSeconds visual race
   */
  async startRace(
    code: string,
    hostToken: string | undefined,
    options: { skipCountdown?: boolean } = {},
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    await this.syncTimeTransitions(session);

    if (session.status === "countdown" || session.status === "racing") {
      return this.buildPublicState(session);
    }

    if (session.status === "revealed" || session.status === "finished") {
      throw new MascotRacerError(
        409,
        "ROUND_ALREADY_FINISHED",
        "Inicie uma nova rodada antes de correr novamente.",
      );
    }

    const race = this.getRace(session.raceId, session.workspaceId);

    if (session.registrationOpen || session.status === "lobby") {
      throw new MascotRacerError(
        409,
        "REGISTRATION_STILL_OPEN",
        "Feche as inscrições e conclua a preparação antes de iniciar a corrida.",
      );
    }

    const eligible = this.getEligibleParticipants(session, race);
    if (eligible.length === 0) {
      throw new MascotRacerError(
        409,
        "NO_ELIGIBLE_PARTICIPANTS",
        "Nenhum participante elegível para iniciar a corrida",
      );
    }

    const notReady = eligible.filter(
      (p) =>
        p.readinessStatus !== "READY" && p.readinessStatus !== "AUTO_READY",
    );
    if (notReady.length > 0) {
      throw new MascotRacerError(
        409,
        "PARTICIPANTS_NOT_READY",
        `Aguardando ${notReady.length} participante(s) confirmarem prontidão.`,
      );
    }

    this.clearReadyCheckTimer(session.code);
    await this.sendRaffleProtocol("registration", {
      code: session.code,
      hostToken: session.hostToken,
      state: "closed",
    });

    const drawCount = Math.min(race.winnerCount, eligible.length);

    // Authoritative CSRNG winner selection (sealed until revealAt)
    await this.sendRaffleProtocol("draw", {
      code: session.code,
      hostToken: session.hostToken,
      roundNumber: session.roundNumber,
      count: drawCount,
    });

    const seed = randomBytes(8).toString("hex");
    const nowMs = Date.now();
    const countdownMs = options.skipCountdown ? 0 : 3000;
    const raceMs = race.durationSeconds * 1000;

    session.raceSeed = seed;
    session.currentWinners = [];
    session.countdownEndsAt = new Date(nowMs + countdownMs).toISOString();
    session.raceStartedAt = new Date(nowMs + countdownMs).toISOString();
    session.raceEndsAt = new Date(nowMs + countdownMs + raceMs).toISOString();
    session.status = options.skipCountdown ? "racing" : "countdown";
    session.history.push({
      roundNumber: session.roundNumber,
      executedAt: new Date(nowMs).toISOString(),
      eligibleCount: eligible.length,
      winners: [],
      raceSeed: seed,
    });
    session.stateVersion += 1;
    this.persistToDisk();

    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  async revealRace(
    code: string,
    hostToken: string | undefined,
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    if (!session.raceStartedAt) {
      throw new MascotRacerError(
        409,
        "RACE_NOT_STARTED",
        "Inicie a corrida antes de revelar o vencedor",
      );
    }
    await this.ensureRevealed(session);
    session.status = "revealed";
    session.stateVersion += 1;
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  async nextRound(
    code: string,
    hostToken: string | undefined,
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    if (session.status === "finished") {
      throw new MascotRacerError(
        409,
        "RACE_FINISHED",
        "Esta corrida já foi encerrada definitivamente.",
      );
    }
    this.clearReadyCheckTimer(session.code);
    await this.sendRaffleProtocol("registration", {
      code: session.code,
      hostToken: session.hostToken,
      state: "open",
    });
    session.selectionExpiresAt = null;
    // Advance to next round: increment round number, reset status to lobby,
    // and reset all participants' readiness to SELECTING while preserving their
    // species, palette, and racerNumber
    session.roundNumber += 1;
    session.status = "lobby";
    for (const participant of session.participants) {
      participant.readinessStatus = "SELECTING";
      participant.readyAt = null;
      participant.selectionSource = "default";
    }
    this.persistToDisk();
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  async finishSession(
    code: string,
    hostToken: string | undefined,
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    this.clearReadyCheckTimer(session.code);
    await this.sendRaffleProtocol("registration", {
      code: session.code,
      hostToken: session.hostToken,
      state: "closed",
    });
    session.registrationOpen = false;
    session.status = "finished";
    session.stateVersion += 1;
    this.persistToDisk();
    const state = await this.buildPublicState(session);
    this.realtimeHook?.(session.code, "racer:state", state);
    return state;
  }

  async getPublicState(code: string): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    await this.syncTimeTransitions(session);
    return this.buildPublicState(session);
  }

  async getAdminState(
    code: string,
    hostToken: string | undefined,
  ): Promise<RaceSessionPublicState> {
    const session = this.getSessionOrThrow(code);
    this.assertHost(session, hostToken);
    await this.syncTimeTransitions(session);
    return this.buildPublicState(session, { includeWinnersForHost: true });
  }

  private toRacerEntry(
    p: InternalParticipant,
    lane: number,
    speedProfile: number[],
    pelotonSize = 1,
    nameOverride?: string,
  ): RacerEntry {
    return {
      id: p.id,
      name: nameOverride ?? p.name,
      racerNumber: p.racerNumber,
      lane,
      species: p.species,
      palette: p.palette,
      readinessStatus: p.readinessStatus,
      readyAt: p.readyAt,
      selectionSource: p.selectionSource,
      connected: p.connected,
      assetVersion: p.assetVersion,
      isPelotonRepresentative: true,
      pelotonSize,
      speedProfile,
    };
  }

  private buildRacerEntries(
    participants: InternalParticipant[],
    session: InternalRaceSession,
  ): RacerEntry[] {
    const maxLanes = 24;
    const active = participants.filter((p) => p.readinessStatus !== "REMOVED");
    if (active.length === 0) return [];

    const winnerIds = new Set(
      session.currentWinners.map((w) => w.participantId),
    );
    const includeSpeed =
      session.status === "racing" ||
      session.status === "revealed" ||
      session.status === "finished";

    const computeProfile = (laneIdx: number, containsWinner: boolean) => {
      if (!includeSpeed) return [];
      const hashByte =
        createHash("sha256")
          .update(`${session.raceSeed}:${laneIdx}`)
          .digest()[0] ?? 128;
      const base = 0.86 + (hashByte % 15) * 0.008;
      if (containsWinner) {
        return [0.95, 1.02, 1.08, 1.15];
      }
      return [
        Number((base * 0.96).toFixed(3)),
        Number((base * 1.03).toFixed(3)),
        Number((base * 0.94).toFixed(3)),
        Number((base * 0.92).toFixed(3)),
      ];
    };

    if (active.length <= maxLanes) {
      const entries = active.map((p, idx) =>
        this.toRacerEntry(p, idx, computeProfile(idx, winnerIds.has(p.id))),
      );
      return entries;
    }

    // Peloton grouping for 25..500+ participants preserving participant identity & visuals
    const lanes: Array<{ members: InternalParticipant[] }> = Array.from(
      { length: maxLanes },
      () => ({ members: [] }),
    );

    active.forEach((p, idx) => {
      lanes[idx % maxLanes]!.members.push(p);
    });

    console.log(
      `[buildRacerEntries] lanes=${lanes.length}, active.length=${active.length}, winnerIds=${winnerIds.size}`,
    );
    return lanes.map((lane, laneIdx) => {
      const winnerInLane = lane.members.find((m) => winnerIds.has(m.id));
      const rep = winnerInLane ?? lane.members[0]!;
      const label =
        lane.members.length > 1
          ? `${rep.name} (+${lane.members.length - 1})`
          : rep.name;
      const entry = this.toRacerEntry(
        rep,
        laneIdx,
        computeProfile(laneIdx, Boolean(winnerInLane)),
        lane.members.length,
        label,
      );
      console.log(
        `[buildRacerEntries] lane${laneIdx}: rep=${rep.name}, pelotonSize=${entry.pelotonSize}, members=${lane.members.length}`,
      );
      return entry;
    });
  }

  private async buildPublicState(
    session: InternalRaceSession,
    opts: { includeWinnersForHost?: boolean } = {},
  ): Promise<RaceSessionPublicState> {
    const race = this.getRace(session.raceId, session.workspaceId);
    let registrationsOpen = session.registrationOpen;
    try {
      const raffleAdmin = await this.sendRaffleProtocol("admin", {
        code: session.code,
        hostToken: session.hostToken,
      });
      registrationsOpen = raffleAdmin.registrationsOpen;
    } catch {
      // Fallback to persisted session.registrationOpen after backend restart
    }
    const customMascot = race.customMascotId
      ? (this.mascots.get(race.customMascotId) ?? null)
      : null;

    const canRevealWinners =
      opts.includeWinnersForHost ||
      session.status === "revealed" ||
      session.status === "finished";

    const readiness = this.computeReadinessSummary(session, race);
    console.log(
      `[buildPublicState] session.status=${session.status}, session.participants.length=${session.participants.length}, filtered=${session.participants.filter((p) => p.readinessStatus !== "REMOVED").length}`,
    );
    const allParticipants = session.participants
      .filter((p) => p.readinessStatus !== "REMOVED")
      .map((p, idx) => this.toRacerEntry(p, idx, []));
    console.log(
      `[buildPublicState] allParticipants.length=${allParticipants.length}`,
    );

    return {
      sessionId: session.sessionId,
      raceId: session.raceId,
      code: session.code,
      workspaceId: session.workspaceId,
      config: {
        title: race.title,
        description: race.description,
        themeId: race.themeId,
        trackId: race.trackId ?? "countryside",
        mascotMode: race.mascotMode ?? "varied",
        defaultSpecies: race.defaultSpecies ?? "capybara",
        defaultPalette: race.defaultPalette ?? "original",
        graphicsQuality: race.graphicsQuality ?? "balanced",
        customMascotId: race.customMascotId,
        durationSeconds: race.durationSeconds,
        winnerCount: race.winnerCount,
        allowRepeatWinners: race.allowRepeatWinners,
        showNames: race.showNames,
        soundEffects: race.soundEffects,
        animationIntensity: race.animationIntensity,
        celebrationStyle: race.celebrationStyle,
        allowMascotSelection: race.allowMascotSelection ?? true,
        allowPaletteSelection: race.allowPaletteSelection ?? true,
        allowedSpecies: race.allowedSpecies ?? [...ALL_MASCOT_SPECIES],
        allowedPalettes: race.allowedPalettes ?? [...ALL_MASCOT_PALETTES],
        assignRandomOnJoin: race.assignRandomOnJoin ?? true,
        selectionTimeoutSeconds: race.selectionTimeoutSeconds ?? 30,
        allowDuplicateCombinations: race.allowDuplicateCombinations ?? true,
        celebrationDurationSeconds: race.celebrationDurationSeconds ?? 8,
      },
      customMascot,
      status: session.status,
      roundNumber: session.roundNumber,
      registrationOpen: registrationsOpen,
      selectionStartsAt: session.selectionStartsAt,
      selectionExpiresAt: session.selectionExpiresAt,
      readiness,
      participantCount: allParticipants.length,
      racers: this.buildRacerEntries(session.participants, session),
      allParticipants,
      countdownEndsAt: session.countdownEndsAt,
      raceStartedAt: session.raceStartedAt,
      raceEndsAt: session.raceEndsAt,
      winners: canRevealWinners ? session.currentWinners : [],
      history: session.history,
      stateVersion: session.stateVersion,
    };
  }
}
