import { createInitialPlaybackState } from "./presentation-adapter.js";
import {
  verifySlidevRuntimeCapability,
  withSlidevRuntimeCapability,
} from "./slidev-runtime-access.js";
import { issuePollVoterId, verifyPollVoterId } from "./poll-voter-id.js";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { generatePublicCode } from "@meetstack/core";
import {
  PresentationCodeCollisionError,
  PresentationConflictError,
  PresentationNotFoundError,
  type PresentationPersistence,
  type StoredPresentationSession,
} from "@meetstack/core/server";
import {
  PresentationPlaybackCommandSchema,
  SlidevRuntimeStateSchema,
  type PresentationPlaybackCommand,
  PresentationDeckCreateSchema,
  PresentationDeckUpdateSchema,
  PresentationDeckSchema,
  PresentationSessionStateSchema,
  PresentationPublicStateSchema,
  PresentationSocketAuthSchema,
  PresentationNavInputSchema,
  PresentationBlackoutInputSchema,
  PresentationTimerInputSchema,
  PresentationLinkSchema,
  PresentationReleaseLinkInputSchema,
  PresentationReactionInputSchema,
  PresentationPollToggleInputSchema,
  PresentationPollVoteInputSchema,
  PresentationShareToggleInputSchema,
  PresentationShotInputSchema,
  PresentationBotToggleInputSchema,
  PresentationQaOpenInputSchema,
  PresentationQaSubmissionsInputSchema,
  PresentationQaSubmitQuestionInputSchema,
  PresentationQaReactInputSchema,
  PresentationQaVisibilityInputSchema,
  PresentationPublicQuestionSchema,
  normalizePresentationDeck,
  type PresentationDeck,
  type SlideContent,
  type PresentationSessionState,
  type PresentationPublicState,
  type PresentationQuestion,
  type PresentationPublicQuestion,
} from "@meetstack/contracts";

export class PresentationAccessError extends Error {
  constructor(
    public readonly statusCode: 401 | 403,
    message: string,
  ) {
    super(message);
  }
}

export interface PresentationMetricsPoint {
  t: number;
  slide: number;
  title: string;
  audience: number;
  reactions: number;
  botReactions: number;
  up: number;
  down: number;
}

export interface PresentationMetricsReport {
  code: string;
  deckTitle: string;
  author: string;
  startedAt: string;
  endedAt: string | null;
  totalSlides: number;
  peakAudience: number;
  totalReactions: number;
  humanReactions: number;
  botReactions: number;
  uniqueDevices: number;
  clicks: Record<string, number>;
  pollsCount: number;
  timeline: PresentationMetricsPoint[];
}

/** The audience never renders the Slidev runtime, so it never gets its URL. */
function publicSlide<T extends SlideContent>(deck: PresentationDeck, slide: T) {
  if (deck.source !== "slidev" && slide.sourceType !== "slidev") return slide;
  const { externalEmbedUrl: _runtimeUrl, ...rest } = slide;
  return rest;
}

export class LivePresentationService {
  private readonly shots = new Map<string, Buffer>();
  private readonly votes = new Map<string, Map<string, "up" | "down">>();
  private readonly metricsStore = new Map<
    string,
    {
      startedAt: string;
      peakAudience: number;
      devices: Set<string>;
      clicks: Record<string, number>;
      humanReactions: number;
      botReactions: number;
      pollsCount: number;
      timeline: PresentationMetricsPoint[];
    }
  >();

  constructor(
    private readonly repository: PresentationPersistence,
    private readonly now: () => number = Date.now,
    private readonly verifyRemoteToken?: (
      code: string,
      token: string,
    ) => Promise<boolean>,
  ) {}

  private hash(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private verify(hash: string, token?: string) {
    if (!token) throw new PresentationAccessError(401, "Token obrigatório");
    if (
      !/^[a-f0-9]{64}$/.test(token) ||
      !/^[a-f0-9]{64}$/.test(hash) ||
      !timingSafeEqual(
        Buffer.from(this.hash(token), "hex"),
        Buffer.from(hash, "hex"),
      )
    )
      throw new PresentationAccessError(403, "Token inválido");
  }

  private code(value: string) {
    return PresentationSocketAuthSchema.shape.code.parse(value);
  }

  private validateDeck(deck: PresentationDeck) {
    if (deck.slides.length > 500 || deck.links.length > 100)
      throw new PresentationConflictError("Deck excede o limite");
    for (const items of [
      deck.slides,
      deck.links,
      ...deck.slides.map((slide) => slide.steps),
    ]) {
      if (new Set(items.map((item) => item.id)).size !== items.length)
        throw new PresentationConflictError("Identificadores duplicados");
    }
    for (const link of deck.links) {
      const url = new URL(link.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        throw new PresentationConflictError("URL inválida");
    }
  }

  async createDeck(input: unknown, id = randomUUID()) {
    const now = new Date(this.now()).toISOString();
    const parsed = PresentationDeckCreateSchema.parse(input);
    const hostToken = randomBytes(32).toString("hex");
    const hostTokenHash = this.hash(hostToken);
    const deck = PresentationDeckSchema.parse({
      ...parsed,
      slides: withSlidevRuntimeCapability(parsed.slides, id, hostTokenHash),
      id,
      createdAt: now,
      updatedAt: now,
    });
    this.validateDeck(deck);
    await this.repository.createDeck({ deck, hostTokenHash });
    return { id: deck.id, deck, hostToken };
  }

  /** Checks the capability segment of a public Slidev runtime request. */
  async verifySlidevRuntimeAccess(deckId: string, capability: string) {
    const record = await this.repository.getDeck(deckId);
    return (
      record?.deck.source === "slidev" &&
      verifySlidevRuntimeCapability(record.hostTokenHash, deckId, capability)
    );
  }

  async getDeck(id: string, token?: string) {
    const record = await this.repository.getDeck(
      PresentationDeckSchema.shape.id.parse(id),
    );
    if (!record) throw new PresentationNotFoundError("Deck não encontrado");
    this.verify(record.hostTokenHash, token);
    return normalizePresentationDeck(record.deck);
  }

  async publicSlideArtifact(id: string, slideId: string) {
    const record = await this.repository.getDeck(
      PresentationDeckSchema.shape.id.parse(id),
    );
    const url = `/api/presentations/decks/${id}/slides/${slideId}/image`;
    if (
      !record?.deck.slides.some(
        (slide) => slide.id === slideId && slide.imageUrl === url,
      )
    )
      throw new PresentationNotFoundError("Slide não encontrado");
    return `presentations/${id}/${slideId}.png`;
  }

  async updateDeck(id: string, input: unknown, token?: string) {
    await this.getDeck(id, token);
    const changes = PresentationDeckUpdateSchema.parse(input);
    const record = await this.repository.updateDeck(id, (stored) => {
      this.verify(stored.hostTokenHash, token);
      stored.deck = PresentationDeckSchema.parse({
        ...stored.deck,
        ...changes,
        updatedAt: new Date(this.now()).toISOString(),
      });
      this.validateDeck(stored.deck);
    });
    return normalizePresentationDeck(record.deck);
  }

  async createSession(deckId: string, token?: string) {
    const rawDeck = await this.getDeck(deckId, token);
    const deck = normalizePresentationDeck(rawDeck);
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = generatePublicCode();
      const hostToken = randomBytes(32).toString("hex");
      const id = randomUUID();
      const state = PresentationSessionStateSchema.parse({
        code,
        deckId,
        ...(deck.source === "slidev"
          ? {
              playback: createInitialPlaybackState({
                presentationId: deck.id,
                presentationVersionId: deck.updatedAt,
                sessionId: id,
                totalSlides: deck.slides.length,
              }),
            }
          : {}),
        title: deck.title,
        author: deck.author,
        currentSlideIndex: 0,
        currentStepIndex: 0,
        totalSlides: deck.slides.length,
        slidesCount: deck.slides.length,
        currentSlide: deck.slides[0],
        targetDurationMinutes: deck.targetDurationMinutes,
      });
      try {
        await this.repository.createSession({
          session: {
            id,
            publicCode: code,
            toolId: "live-presentations",
            status: "active",
            createdAt: new Date(this.now()).toISOString(),
            version: 1,
          },
          deck,
          hostTokenHash: this.hash(hostToken),
          state,
          timerStartedAt: null,
        });
        return { id, code, hostToken };
      } catch (error) {
        if (!(error instanceof PresentationCodeCollisionError)) throw error;
      }
    }
    throw new PresentationConflictError("Não foi possível gerar código único");
  }

  private async stored(code: string) {
    const record = await this.repository.getSession(this.code(code));
    if (!record || record.session.toolId !== "live-presentations")
      throw new PresentationNotFoundError("Sessão não encontrada");
    const hadEntranceSlide = record.deck.slides[0]?.id === "slide-0-qr";
    record.deck = normalizePresentationDeck(record.deck);
    const addedEntranceSlide =
      !hadEntranceSlide && record.deck.slides[0]?.id === "slide-0-qr";
    if (addedEntranceSlide) {
      // Legacy active sessions may contain an unnormalized imported snapshot.
      // Preserve the currently displayed source slide when projecting the
      // virtual entrance slide at index zero during reads/reconnections.
      record.state.currentSlideIndex += 1;
    }
    record.state.totalSlides = record.deck.slides.length;
    record.state.slidesCount = record.deck.slides.length;
    return record;
  }

  async authorize(code: string, token?: string) {
    const record = await this.stored(code);
    this.verify(record.hostTokenHash, token);
    return record.session.id;
  }

  async authorizeControl(code: string, token?: string) {
    const normalized = this.code(code);
    const record = await this.stored(normalized);
    if (!token) throw new PresentationAccessError(401, "Token obrigatório");
    try {
      this.verify(record.hostTokenHash, token);
      return { sessionId: record.session.id, isPairedRemote: false };
    } catch (err) {
      if (this.verifyRemoteToken) {
        const ok = await this.verifyRemoteToken(normalized, token);
        if (ok) return { sessionId: record.session.id, isPairedRemote: true };
      }
      throw err;
    }
  }

  /**
   * Verifies a host bearer token against the session's host token hash.
   * Returns true when the token matches, false otherwise. Used by the metrics
   * endpoints, which accept either the IAM session or the session host token.
   */
  async verifySessionHostToken(code: string, token?: string): Promise<boolean> {
    try {
      const record = await this.getSession(code);
      if (!token) return false;
      this.verify(record.hostTokenHash, token);
      return true;
    } catch {
      return false;
    }
  }

  /** Returns the stored session record for the given code. */
  async getSession(code: string) {
    return this.stored(code);
  }

  private elapsed(record: StoredPresentationSession) {
    return (
      record.state.elapsedSeconds +
      (record.timerStartedAt === null
        ? 0
        : Math.max(0, Math.floor((this.now() - record.timerStartedAt) / 1000)))
    );
  }

  private snapshot(
    record: StoredPresentationSession,
    host: true,
  ): PresentationSessionState;
  private snapshot(
    record: StoredPresentationSession,
    host?: false,
  ): PresentationPublicState;
  private snapshot(record: StoredPresentationSession, host = false) {
    const slide = record.deck.slides[record.state.currentSlideIndex]!;
    const elapsedSeconds = this.elapsed(record);
    const nowMs = this.now();
    let qa = record.state.qa;
    if (
      qa &&
      qa.open &&
      qa.acceptingSubmissions &&
      qa.closesAt &&
      nowMs >= qa.closesAt
    ) {
      qa = { ...qa, acceptingSubmissions: false };
      record.state.qa = qa;
    }
    const publicQuestions = (record.state.questions || [])
      .filter((q) => ["approved", "highlighted", "answered"].includes(q.status))
      .map((q) => PresentationPublicQuestionSchema.parse(q));

    let highlightedQuestion: PresentationPublicQuestion | null = null;
    if (qa?.highlightedQuestionId) {
      const found = (record.state.questions || []).find(
        (q) => q.id === qa.highlightedQuestionId,
      );
      if (found) {
        highlightedQuestion = PresentationPublicQuestionSchema.parse(found);
      }
    }

    const qaState = qa
      ? { ...qa, highlightedQuestion }
      : {
          open: false,
          acceptingSubmissions: false,
          targetAnswers: null,
          answeredCount: 0,
          durationMinutes: null,
          startedAt: null,
          closesAt: null,
          moderation: "manual" as const,
          highlightedQuestionId: null,
          highlightedQuestion: null,
          showOnStage: false,
        };

    const state = {
      ...record.state,
      qa: qaState,
      questions: record.state.questions || [],
      publicQuestions,
      version: record.session.version,
      elapsedSeconds,
      pacingDeviationSeconds: Math.round(
        elapsedSeconds -
          (record.state.currentSlideIndex *
            record.deck.targetDurationMinutes *
            60) /
            record.deck.slides.length,
      ),
      currentSlide: host ? slide : publicSlide(record.deck, slide),
      nextSlideTitle:
        record.deck.slides[record.state.currentSlideIndex + 1]?.title,
      activeLinks: record.deck.links.filter((link) => link.released),
      speakerNotes: host ? slide.notes : undefined,
    };
    return host
      ? PresentationSessionStateSchema.parse(state)
      : PresentationPublicStateSchema.parse(state);
  }

  async publicState(code: string) {
    return this.snapshot(await this.stored(code));
  }
  async admin(code: string, token?: string) {
    const record = await this.stored(code);
    this.verify(record.hostTokenHash, token);
    return this.snapshot(record, true);
  }
  async hostState(code: string): Promise<PresentationSessionState> {
    const record = await this.stored(code);
    return this.snapshot(record, true);
  }
  async publicDeck(code: string) {
    const record = await this.stored(code);
    if (!record.state.isPresenting || record.session.status === "finished") {
      throw new PresentationNotFoundError("Sessão encerrada");
    }
    const maxVisibleIndex = Math.max(0, record.state.currentSlideIndex);
    return {
      ...record.deck,
      slides: record.deck.slides
        .slice(0, maxVisibleIndex + 1)
        .map(({ notes: _notes, ...slide }) => publicSlide(record.deck, slide)),
      links: record.deck.links.filter((link) => link.released),
    };
  }

  async stageDeck(code: string, token?: string) {
    const record = await this.stored(code);
    this.verify(record.hostTokenHash, token);
    if (!record.state.isPresenting || record.session.status === "finished") {
      throw new PresentationNotFoundError("Sessão encerrada");
    }
    return {
      ...record.deck,
      slides: record.deck.slides.map(({ notes: _notes, ...slide }) => slide),
      links: record.deck.links.filter((link) => link.released),
    };
  }

  private async command(
    code: string,
    token: string | undefined,
    update: (record: StoredPresentationSession) => void,
    allowRemoteControl = true,
  ): Promise<PresentationSessionState> {
    const auth = allowRemoteControl
      ? await this.authorizeControl(code, token)
      : { sessionId: await this.authorize(code, token), isPairedRemote: false };
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!auth.isPairedRemote) this.verify(stored.hostTokenHash, token);
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        update(stored);
      },
    );
    return this.snapshot(record, true);
  }

  async navigate(code: string, input: unknown, token?: string) {
    const { slideIndex, stepIndex = 0 } =
      PresentationNavInputSchema.parse(input);
    return this.command(code, token, (record) => {
      if (record.deck.source === "slidev")
        throw new PresentationConflictError(
          "Slidev requires confirmed runtime navigation",
        );
      const slide = record.deck.slides[slideIndex];
      if (!slide || stepIndex > slide.steps.length)
        throw new PresentationConflictError("Slide ou passo fora dos limites");
      record.state.currentSlideIndex = slideIndex;
      record.state.currentStepIndex = stepIndex;
    });
  }

  private requireSlidev(record: StoredPresentationSession) {
    if (
      record.deck.source !== "slidev" ||
      record.deck.slidevBridgeVersion !== "1.1.0"
    )
      throw new PresentationConflictError(
        "Repackage this deck with bridge 1.1.0",
      );
    record.state.playback ??= createInitialPlaybackState({
      presentationId: record.deck.id,
      presentationVersionId: record.deck.updatedAt,
      sessionId: record.session.id,
      totalSlides: record.deck.slides.length,
    });
    return record.state.playback;
  }

  async claimPlaybackRuntime(code: string, runtimeId: string, token?: string) {
    return this.command(code, token, (record) => {
      this.requireSlidev(record);
      const control = record.state.playbackControl;
      if (
        control &&
        control.runtimeId !== runtimeId &&
        control.expiresAt > this.now()
      )
        throw new PresentationConflictError(
          "A playback runtime is already active",
        );
      record.state.playbackControl = {
        runtimeId,
        expiresAt: this.now() + 30000,
        completed: [
          ...(control?.completed ?? []),
          ...(control?.pending && control.runtimeId !== runtimeId
            ? [control.pending.commandId]
            : []),
        ].slice(-128),
        ...(control?.runtimeId === runtimeId
          ? { pending: control.pending }
          : {}),
      };
    });
  }

  async renewPlaybackRuntime(code: string, runtimeId: string, token?: string) {
    return this.command(code, token, (record) => {
      const control = record.state.playbackControl;
      if (
        !control ||
        control.runtimeId !== runtimeId ||
        control.expiresAt <= this.now()
      )
        throw new PresentationConflictError("Runtime registration required");
      control.expiresAt = this.now() + 30000;
    });
  }

  async releasePlaybackRuntime(
    code: string,
    runtimeId: string,
    token?: string,
  ) {
    return this.command(code, token, (record) => {
      const control = record.state.playbackControl;
      if (control?.runtimeId === runtimeId) {
        control.expiresAt = 0;
        if (control.pending)
          control.completed = [
            ...control.completed,
            control.pending.commandId,
          ].slice(-128);
        delete control.pending;
      }
    });
  }

  async beginPlaybackCommand(code: string, input: unknown, token?: string) {
    const command = PresentationPlaybackCommandSchema.parse(input);
    let effectiveCommand = command;
    let noop = false;
    const state = await this.command(code, token, (record) => {
      const playback = this.requireSlidev(record);
      const control = record.state.playbackControl;
      if (!control || control.expiresAt <= this.now())
        throw new PresentationConflictError("Playback runtime unavailable");
      if (control.completed.includes(command.commandId))
        throw new PresentationConflictError("Duplicate playback command");
      if (control.pending) {
        // Never retry an operation whose native outcome is unknown.
        throw new PresentationConflictError(
          "Playback command pending; reconnect runtime after timeout",
        );
      }
      if (playback.revision !== command.expectedRevision)
        throw new PresentationConflictError("Stale playback revision");
      const hasVirtualQr = record.deck.slides[0]?.id === "slide-0-qr";

      // Absolute lower boundary: on Audience QR Entry (index 0), reverse
      // navigation is a silent, side-effect-free no-op (no runtime command,
      // no revision bump, no error).
      if (
        hasVirtualQr &&
        record.state.currentSlideIndex === 0 &&
        (command.type === "PREVIOUS_STEP" || command.type === "PREVIOUS_SLIDE")
      ) {
        noop = true;
        return;
      }

      const maxRuntimeSlides = hasVirtualQr
        ? Math.max(1, record.deck.slides.length - 1)
        : playback.totalSlides;
      if (command.payload.slide && command.payload.slide > maxRuntimeSlides)
        throw new PresentationConflictError("Slide outside deck");

      // Universal Virtual QR Entry Page state machine for Slidev:
      // - From AUDIENCE_ENTRY (index 0), NEXT_STEP reveals original Slide 1 without consuming clicks.
      // - From Slide 1 at initialStep, PREVIOUS_STEP returns to AUDIENCE_ENTRY without invalid slide 0.
      let returnToQrEntry = false;
      if (hasVirtualQr) {
        if (
          record.state.currentSlideIndex === 0 &&
          command.type === "NEXT_STEP"
        ) {
          effectiveCommand = {
            ...command,
            type: "GO_TO_SLIDE",
            payload: { slide: 1 },
          };
        } else if (
          record.state.currentSlideIndex === 1 &&
          command.type === "PREVIOUS_STEP" &&
          record.state.currentStepIndex <= (playback.initialStep ?? 0)
        ) {
          returnToQrEntry = true;
          effectiveCommand = {
            ...command,
            type: "GO_TO_SLIDE",
            payload: { slide: 1 },
          };
        }
      }

      control.pending = {
        commandId: command.commandId,
        revision: playback.revision,
        expiresAt: this.now() + 10000,
        ...(returnToQrEntry ? { returnToQrEntry: true } : {}),
      };
      control.expiresAt = this.now() + 30000;
    });
    return {
      noop,
      state,
      command: effectiveCommand,
      playback: state.playback!,
      runtimeId: state.playbackControl!.runtimeId,
    };
  }

  async confirmPlaybackCommand(
    code: string,
    runtimeId: string,
    command: PresentationPlaybackCommand,
    input: unknown,
    token?: string,
  ) {
    const native = SlidevRuntimeStateSchema.parse(input);
    return this.command(code, token, (record) => {
      const playback = this.requireSlidev(record);
      const control = record.state.playbackControl;
      if (
        !control ||
        control.runtimeId !== runtimeId ||
        control.expiresAt <= this.now() ||
        control.pending?.commandId !== command.commandId ||
        control.pending.revision !== playback.revision ||
        control.pending.expiresAt <= this.now()
      )
        throw new PresentationConflictError("Stale runtime confirmation");
      const hasVirtualQr = record.deck.slides[0]?.id === "slide-0-qr";
      const expectedRuntimeSlides = hasVirtualQr
        ? record.deck.slides.length - 1
        : record.deck.slides.length;
      if (native.totalSlides !== expectedRuntimeSlides)
        throw new PresentationConflictError(
          "Runtime does not match deck version",
        );

      const stayOnQrEntry =
        hasVirtualQr &&
        command.payload.slide === 1 &&
        ((record.state.currentSlideIndex === 0 &&
          ((command.type === "GO_TO_SLIDE" && playback.revision === 0) ||
            command.type === "GO_TO_STEP")) ||
          Boolean(
            (control.pending as { returnToQrEntry?: boolean }).returnToQrEntry,
          ));

      record.state.playback = {
        ...playback,
        ...native,
        revision: playback.revision + 1,
        lastCommand: command.type,
        updatedAt: new Date(this.now()).toISOString(),
      };
      record.state.currentSlideIndex = stayOnQrEntry
        ? 0
        : hasVirtualQr
          ? native.currentSlide
          : native.currentSlide - 1;
      record.state.currentStepIndex = stayOnQrEntry ? 0 : native.currentStep;
      control.completed = [...control.completed, command.commandId].slice(-128);
      delete control.pending;
    });
  }

  async blackout(code: string, input: unknown, token?: string) {
    const { isBlackout } = PresentationBlackoutInputSchema.parse(input);
    return this.command(code, token, (record) => {
      record.state.isBlackout = isBlackout;
    });
  }

  async timer(code: string, input: unknown, token?: string) {
    const { action } = PresentationTimerInputSchema.parse(input);
    return this.command(code, token, (record) => {
      record.state.elapsedSeconds =
        action === "reset" ? 0 : this.elapsed(record);
      record.state.isTimerRunning = action === "start";
      record.timerStartedAt = action === "start" ? this.now() : null;
    });
  }

  async releaseLink(code: string, input: unknown, token?: string) {
    if (input && typeof input === "object" && "action" in input) {
      const payload = input as {
        action: "update" | "delete" | "sync";
        linkId?: string;
        title?: string;
        url?: string;
        links?: unknown;
      };
      if (payload.action === "sync") {
        const rawLinks = Array.isArray(payload.links) ? payload.links : [];
        if (rawLinks.length > 100) {
          throw new PresentationConflictError("Deck excede o limite");
        }
        const parsedLinks = rawLinks.map((entry) =>
          PresentationLinkSchema.parse(entry),
        );
        if (
          new Set(parsedLinks.map((item) => item.id)).size !==
          parsedLinks.length
        ) {
          throw new PresentationConflictError("Identificadores duplicados");
        }
        for (const link of parsedLinks) {
          const url = new URL(link.url);
          if (
            !["http:", "https:"].includes(url.protocol) ||
            url.username ||
            url.password
          ) {
            throw new PresentationConflictError("URL inválida");
          }
        }
        return this.command(code, token, (record) => {
          record.deck.links = parsedLinks;
        });
      }
      if (payload.action === "delete") {
        return this.command(code, token, (record) => {
          record.deck.links = (record.deck.links || []).filter(
            (entry) => entry.id !== payload.linkId,
          );
        });
      }
      if (payload.action === "update") {
        const cleanTitle = String(payload.title || "")
          .trim()
          .slice(0, 120);
        const cleanUrl = String(payload.url || "")
          .trim()
          .slice(0, 500);
        if (!cleanTitle || !cleanUrl) {
          throw new PresentationConflictError("Título e URL são obrigatórios");
        }
        return this.command(code, token, (record) => {
          const link = (record.deck.links || []).find(
            (entry) => entry.id === payload.linkId,
          );
          if (!link) throw new PresentationConflictError("Link não encontrado");
          link.title = cleanTitle;
          link.url = cleanUrl;
        });
      }
    }

    if (
      input &&
      typeof input === "object" &&
      "title" in input &&
      "url" in input
    ) {
      const { title, url } = input as { title: string; url: string };
      const cleanTitle = String(title || "")
        .trim()
        .slice(0, 120);
      const cleanUrl = String(url || "")
        .trim()
        .slice(0, 500);
      if (!cleanTitle || !cleanUrl) {
        throw new PresentationConflictError("Título e URL são obrigatórios");
      }
      return this.command(code, token, (record) => {
        if (!record.deck.links) record.deck.links = [];
        record.deck.links.push({
          id: randomUUID(),
          title: cleanTitle,
          url: cleanUrl,
          released: true,
          releasedAt: new Date(this.now()).toISOString(),
        });
      });
    }

    const { linkId, released } =
      PresentationReleaseLinkInputSchema.parse(input);
    return this.command(code, token, (record) => {
      const link = record.deck.links.find((entry) => entry.id === linkId);
      if (!link) throw new PresentationConflictError("Link não encontrado");
      link.released = released;
      link.releasedAt = released
        ? new Date(this.now()).toISOString()
        : undefined;
    });
  }

  async react(code: string, input: unknown) {
    const { emoji } = PresentationReactionInputSchema.parse(input);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        stored.state.reactions[emoji] =
          (stored.state.reactions[emoji] ?? 0) + 1;
        stored.state.recentReactions = [
          ...stored.state.recentReactions,
          { id: randomUUID(), emoji, timestamp: this.now() },
        ].slice(-50);
      },
    );
    return this.snapshot(record);
  }

  async end(code: string, token?: string) {
    return this.command(
      code,
      token,
      (record) => {
        record.state.elapsedSeconds = this.elapsed(record);
        record.timerStartedAt = null;
        record.state.isTimerRunning = false;
        record.state.isPresenting = false;
        record.session.status = "finished";
        if (record.state.qa) {
          record.state.qa = {
            ...record.state.qa,
            open: false,
            acceptingSubmissions: false,
            showOnStage: false,
            highlightedQuestionId: null,
          };
        }
      },
      false,
    );
  }

  // --- Live Q&A (Perguntas ao Vivo) State Machine ---
  async openQa(code: string, input: unknown, token?: string) {
    const { targetAnswers, durationMinutes, moderation } =
      PresentationQaOpenInputSchema.parse(input);
    const nowMs = this.now();
    const closesAt = durationMinutes
      ? nowMs + durationMinutes * 60 * 1000
      : null;
    return this.command(code, token, (record) => {
      record.state.qa = {
        open: true,
        acceptingSubmissions: true,
        targetAnswers: targetAnswers ?? null,
        answeredCount: 0,
        durationMinutes: durationMinutes ?? null,
        startedAt: nowMs,
        closesAt,
        moderation: moderation ?? "manual",
        highlightedQuestionId: null,
        highlightedQuestion: null,
        showOnStage: false,
      };
      record.state.questions = [];
    });
  }

  async toggleQaSubmissions(code: string, input: unknown, token?: string) {
    const { accept, targetAnswers, durationMinutes } =
      PresentationQaSubmissionsInputSchema.parse(input);
    const nowMs = this.now();
    return this.command(code, token, (record) => {
      const qa = record.state.qa;
      let closesAt = qa.closesAt;
      if (accept) {
        if (durationMinutes !== undefined) {
          closesAt = durationMinutes
            ? nowMs + durationMinutes * 60 * 1000
            : null;
        } else if (qa.durationMinutes && (!closesAt || nowMs >= closesAt)) {
          closesAt = nowMs + qa.durationMinutes * 60 * 1000;
        }
      }
      record.state.qa = {
        ...qa,
        acceptingSubmissions: accept,
        targetAnswers:
          targetAnswers !== undefined ? targetAnswers : qa.targetAnswers,
        durationMinutes:
          durationMinutes !== undefined ? durationMinutes : qa.durationMinutes,
        closesAt,
      };
    });
  }

  async submitQuestion(
    code: string,
    input: unknown,
  ): Promise<PresentationSessionState> {
    const { text, authorName, cid } =
      PresentationQaSubmitQuestionInputSchema.parse(input);
    const cleanText = text.trim();
    if (!cleanText) throw new PresentationConflictError("Pergunta vazia");
    const nowMs = this.now();
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        const qa = stored.state.qa;
        if (!qa || !qa.open)
          throw new PresentationConflictError(
            "Rodada de perguntas não está aberta",
          );
        if (!qa.acceptingSubmissions || (qa.closesAt && nowMs >= qa.closesAt)) {
          stored.state.qa.acceptingSubmissions = false;
          throw new PresentationConflictError("Envio de perguntas encerrado");
        }
        // Deduplication: prevent same cid from resending identical text within 10s
        const isDup = (stored.state.questions || []).some(
          (q) =>
            q.senderCid === cid &&
            q.text === cleanText &&
            nowMs - q.createdAt < 10000,
        );
        if (isDup) return;

        const newQuestion: PresentationQuestion = {
          id: randomUUID(),
          text: cleanText,
          authorName: authorName?.trim() || undefined,
          status: qa.moderation === "auto" ? "approved" : "pending",
          createdAt: nowMs,
          reactions: {},
          senderCid: cid,
        };
        if (!stored.state.questions) stored.state.questions = [];
        stored.state.questions.push(newQuestion);
        if (qa.moderation === "auto" && !qa.highlightedQuestionId) {
          qa.highlightedQuestionId = newQuestion.id;
        }
      },
    );
    return this.snapshot(record, true);
  }

  async publishQuestion(code: string, questionId: string, token?: string) {
    return this.command(code, token, (record) => {
      const q = (record.state.questions || []).find(
        (item) => item.id === questionId,
      );
      if (!q) throw new PresentationConflictError("Pergunta não encontrada");
      if (q.status === "pending") {
        q.status = "approved";
      }
    });
  }

  async highlightQuestion(code: string, questionId: string, token?: string) {
    return this.command(code, token, (record) => {
      const q = (record.state.questions || []).find(
        (item) => item.id === questionId,
      );
      if (!q) throw new PresentationConflictError("Pergunta não encontrada");
      for (const item of record.state.questions) {
        if (item.status === "highlighted" && item.id !== questionId) {
          item.status = "approved";
        }
      }
      q.status = "highlighted";
      record.state.qa.highlightedQuestionId = questionId;
      record.state.qa.showOnStage = true;
    });
  }

  async answerQuestion(code: string, questionId: string, token?: string) {
    return this.command(code, token, (record) => {
      const q = (record.state.questions || []).find(
        (item) => item.id === questionId,
      );
      if (!q) throw new PresentationConflictError("Pergunta não encontrada");
      const wasAnswered = q.status === "answered";
      q.status = "answered";
      q.answeredAt = q.answeredAt ?? this.now();
      if (!wasAnswered) {
        record.state.qa.answeredCount += 1;
        if (
          record.state.qa.targetAnswers !== null &&
          record.state.qa.answeredCount >= record.state.qa.targetAnswers
        ) {
          record.state.qa.acceptingSubmissions = false;
        }
      }
    });
  }

  async dismissQuestion(code: string, questionId: string, token?: string) {
    return this.command(code, token, (record) => {
      const q = (record.state.questions || []).find(
        (item) => item.id === questionId,
      );
      if (!q) throw new PresentationConflictError("Pergunta não encontrada");
      q.status = "dismissed";
      if (record.state.qa.highlightedQuestionId === questionId) {
        record.state.qa.highlightedQuestionId = null;
        record.state.qa.showOnStage = false;
      }
    });
  }

  async setQaVisibility(code: string, input: unknown, token?: string) {
    const { showOnStage } = PresentationQaVisibilityInputSchema.parse(input);
    return this.command(code, token, (record) => {
      record.state.qa.showOnStage = showOnStage;
    });
  }

  async reactQa(code: string, input: unknown) {
    const { questionId, emoji } = PresentationQaReactInputSchema.parse(input);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        const qa = stored.state.qa;
        if (!qa || !qa.open || qa.highlightedQuestionId !== questionId)
          throw new PresentationConflictError("Pergunta não está em destaque");
        const q = (stored.state.questions || []).find(
          (item) => item.id === questionId,
        );
        if (!q || q.status === "answered" || q.status === "dismissed")
          throw new PresentationConflictError("Pergunta não aceita reações");
        if (!q.reactions) q.reactions = {};
        q.reactions[emoji] = (q.reactions[emoji] ?? 0) + 1;
      },
    );
    const question = (record.state.questions || []).find(
      (q) => q.id === questionId,
    );
    return {
      questionId,
      emoji,
      reactions: question?.reactions ?? {},
    };
  }

  async closeQa(code: string, token?: string) {
    return this.command(code, token, (record) => {
      record.state.qa = {
        ...record.state.qa,
        open: false,
        acceptingSubmissions: false,
        showOnStage: false,
        highlightedQuestionId: null,
      };
    });
  }

  // --- Talk in Loop Parity: Poll State Machine ---
  async togglePoll(
    code: string,
    input: unknown,
    token?: string,
    allowRoomRole = false,
  ): Promise<PresentationSessionState> {
    const { open } = PresentationPollToggleInputSchema.parse(input);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!allowRoomRole || token) {
          if (token && token !== "undefined") {
            this.verify(stored.hostTokenHash, token);
          } else if (!allowRoomRole) {
            this.verify(stored.hostTokenHash, token);
          }
        }
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        if (open && !stored.state.poll.open) {
          stored.state.poll = {
            id: stored.state.poll.id + 1,
            open: true,
            up: 0,
            down: 0,
          };
          this.votes.delete(code);
          const m = this.metricsStore.get(code);
          if (m) m.pollsCount++;
        } else if (!open && stored.state.poll.open) {
          stored.state.poll.open = false;
        }
      },
    );
    return this.snapshot(record, true);
  }

  /** Issues an anonymous poll voter id; votes are only counted with one. */
  async issuePollVoter(code: string): Promise<{ voterId: string }> {
    const record = await this.stored(code);
    return {
      voterId: issuePollVoterId(record.hostTokenHash, record.session.id),
    };
  }

  async votePoll(
    code: string,
    input: unknown,
  ): Promise<PresentationSessionState> {
    const { choice, cid } = PresentationPollVoteInputSchema.parse(input);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        if (!verifyPollVoterId(stored.hostTokenHash, stored.session.id, cid))
          throw new PresentationAccessError(403, "Votante inválido");
        if (!stored.state.isPresenting)
          throw new PresentationConflictError("Sessão encerrada");
        if (!stored.state.poll.open)
          throw new PresentationConflictError("Enquete fechada");

        let sessionVotes = this.votes.get(code);
        if (!sessionVotes) {
          sessionVotes = new Map<string, "up" | "down">();
          this.votes.set(code, sessionVotes);
        }

        const prevChoice = sessionVotes.get(cid);
        if (prevChoice === choice) return;

        if (prevChoice) {
          stored.state.poll[prevChoice] = Math.max(
            0,
            stored.state.poll[prevChoice] - 1,
          );
        }
        stored.state.poll[choice] = (stored.state.poll[choice] ?? 0) + 1;
        sessionVotes.set(cid, choice);
      },
    );
    return this.snapshot(record, true);
  }

  // --- Talk in Loop Parity: Slide Mirroring & Screen Share ---
  async toggleShare(code: string, input: unknown, token?: string) {
    const { on } = PresentationShareToggleInputSchema.parse(input);
    if (!on) {
      this.shots.delete(code);
    }
    return this.command(code, token, (record) => {
      record.state.share = {
        on,
        v: on ? this.now() : 0,
      };
    });
  }

  async saveShot(code: string, input: unknown, token?: string) {
    await this.authorize(code, token);
    const { data } = PresentationShotInputSchema.parse(input);
    const prefix = /^data:image\/(jpeg|jpg|png);base64,/i;
    const match = prefix.exec(data);
    if (!match) {
      throw new PresentationConflictError("Formato de imagem inválido");
    }
    const base64Data = data.slice(match[0].length);
    const buf = Buffer.from(base64Data, "base64");
    if (buf.length < 4 || buf.length > 4 * 1024 * 1024) {
      throw new PresentationConflictError("Tamanho de screenshot inválido");
    }
    this.shots.set(code, buf);

    return this.command(code, token, (record) => {
      record.state.share = {
        on: true,
        v: this.now(),
      };
    });
  }

  getShot(code: string): Buffer | null {
    return this.shots.get(code) ?? null;
  }

  // --- Talk in Loop Parity: Icebreaker Bot ---
  async toggleBot(code: string, input: unknown, token?: string) {
    const { on } = PresentationBotToggleInputSchema.parse(input);
    return this.command(code, token, (record) => {
      record.state.bot = {
        on,
        enabled: on,
      };
    });
  }

  // --- Talk in Loop Parity: Post-Event Analytics & Metrics ---
  recordAudienceCount(code: string, count: number) {
    let m = this.metricsStore.get(code);
    if (!m) {
      m = {
        startedAt: new Date(this.now()).toISOString(),
        peakAudience: 0,
        devices: new Set(),
        clicks: {},
        humanReactions: 0,
        botReactions: 0,
        pollsCount: 0,
        timeline: [],
      };
      this.metricsStore.set(code, m);
    }
    if (count > m.peakAudience) {
      m.peakAudience = count;
    }
  }

  recordDevice(code: string, cid?: string) {
    if (!cid) return;
    const m = this.metricsStore.get(code);
    if (m) m.devices.add(cid);
  }

  recordClick(code: string, url: string) {
    const m = this.metricsStore.get(code);
    if (m) {
      m.clicks[url] = (m.clicks[url] ?? 0) + 1;
    }
  }

  recordMetricsTick(
    code: string,
    state: PresentationSessionState,
    audience: number,
  ) {
    let m = this.metricsStore.get(code);
    if (!m) {
      m = {
        startedAt: new Date(this.now()).toISOString(),
        peakAudience: 0,
        devices: new Set(),
        clicks: {},
        humanReactions: 0,
        botReactions: 0,
        pollsCount: 0,
        timeline: [],
      };
      this.metricsStore.set(code, m);
    }
    if (audience > m.peakAudience) {
      m.peakAudience = audience;
    }

    const reactionsTotal = Object.values(state.reactions).reduce(
      (a, b) => a + b,
      0,
    );

    m.timeline.push({
      t: this.now(),
      slide: state.currentSlideIndex,
      title: state.currentSlide.title,
      audience,
      reactions: reactionsTotal,
      botReactions: m.botReactions,
      up: state.poll.up,
      down: state.poll.down,
    });
  }

  async getMetrics(code: string): Promise<PresentationMetricsReport> {
    const record = await this.stored(code);
    let m = this.metricsStore.get(code);
    if (!m) {
      m = {
        startedAt: record.session.createdAt,
        peakAudience: 0,
        devices: new Set(),
        clicks: {},
        humanReactions: 0,
        botReactions: 0,
        pollsCount: 0,
        timeline: [],
      };
      this.metricsStore.set(code, m);
    }

    const totalReactions = Object.values(record.state.reactions).reduce(
      (a, b) => a + b,
      0,
    );

    return {
      code,
      deckTitle: record.deck.title,
      author: record.deck.author,
      startedAt: m.startedAt,
      endedAt: record.state.isPresenting
        ? null
        : new Date(this.now()).toISOString(),
      totalSlides: record.deck.slides.length,
      peakAudience: m.peakAudience,
      totalReactions,
      humanReactions: Math.max(0, totalReactions - m.botReactions),
      botReactions: m.botReactions,
      uniqueDevices: m.devices.size,
      clicks: m.clicks,
      pollsCount: m.pollsCount,
      timeline: m.timeline,
    };
  }

  async resetMetrics(code: string, token?: string) {
    await this.authorize(code, token);
    const archivedAt = new Date(this.now()).toISOString();
    this.metricsStore.set(code, {
      startedAt: archivedAt,
      peakAudience: 0,
      devices: new Set(),
      clicks: {},
      humanReactions: 0,
      botReactions: 0,
      pollsCount: 0,
      timeline: [],
    });
    return { ok: true, archivedAt };
  }
}
