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
  PresentationDeckCreateSchema,
  PresentationDeckUpdateSchema,
  PresentationDeckSchema,
  PresentationSessionStateSchema,
  PresentationPublicStateSchema,
  PresentationSocketAuthSchema,
  PresentationNavInputSchema,
  PresentationBlackoutInputSchema,
  PresentationTimerInputSchema,
  PresentationReleaseLinkInputSchema,
  PresentationReactionInputSchema,
  PresentationPollToggleInputSchema,
  PresentationPollVoteInputSchema,
  PresentationShareToggleInputSchema,
  PresentationShotInputSchema,
  PresentationBotToggleInputSchema,
  type PresentationDeck,
  type PresentationSessionState,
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

  async createDeck(input: unknown) {
    const now = new Date(this.now()).toISOString();
    const deck = PresentationDeckSchema.parse({
      ...PresentationDeckCreateSchema.parse(input),
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
    this.validateDeck(deck);
    const hostToken = randomBytes(32).toString("hex");
    await this.repository.createDeck({
      deck,
      hostTokenHash: this.hash(hostToken),
    });
    return { id: deck.id, deck, hostToken };
  }

  async getDeck(id: string, token?: string) {
    const record = await this.repository.getDeck(
      PresentationDeckSchema.shape.id.parse(id),
    );
    if (!record) throw new PresentationNotFoundError("Deck não encontrado");
    this.verify(record.hostTokenHash, token);
    return record.deck;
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
    return record.deck;
  }

  async createSession(deckId: string, token?: string) {
    const deck = await this.getDeck(deckId, token);
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = generatePublicCode();
      const hostToken = randomBytes(32).toString("hex");
      const id = randomUUID();
      const state = PresentationSessionStateSchema.parse({
        code,
        deckId,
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
    return record;
  }

  async authorize(code: string, token?: string) {
    const record = await this.stored(code);
    this.verify(record.hostTokenHash, token);
    return record.session.id;
  }

  private elapsed(record: StoredPresentationSession) {
    return (
      record.state.elapsedSeconds +
      (record.timerStartedAt === null
        ? 0
        : Math.max(0, Math.floor((this.now() - record.timerStartedAt) / 1000)))
    );
  }

  private snapshot(record: StoredPresentationSession, host = false) {
    const slide = record.deck.slides[record.state.currentSlideIndex]!;
    const elapsedSeconds = this.elapsed(record);
    const state = {
      ...record.state,
      version: record.session.version,
      elapsedSeconds,
      pacingDeviationSeconds: Math.round(
        elapsedSeconds -
          (record.state.currentSlideIndex *
            record.deck.targetDurationMinutes *
            60) /
            record.deck.slides.length,
      ),
      currentSlide: slide,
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
  async publicDeck(code: string) {
    const record = await this.stored(code);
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
  ): Promise<PresentationSessionState> {
    await this.authorize(code, token);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
        this.verify(stored.hostTokenHash, token);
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
      const slide = record.deck.slides[slideIndex];
      if (!slide || stepIndex > slide.steps.length)
        throw new PresentationConflictError("Slide ou passo fora dos limites");
      record.state.currentSlideIndex = slideIndex;
      record.state.currentStepIndex = stepIndex;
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
    return this.command(code, token, (record) => {
      record.state.elapsedSeconds = this.elapsed(record);
      record.timerStartedAt = null;
      record.state.isTimerRunning = false;
      record.state.isPresenting = false;
      record.session.status = "finished";
    });
  }

  // --- Talk in Loop Parity: Poll State Machine ---
  async togglePoll(code: string, input: unknown, token?: string) {
    const { open } = PresentationPollToggleInputSchema.parse(input);
    return this.command(code, token, (record) => {
      if (open && !record.state.poll.open) {
        record.state.poll = {
          id: record.state.poll.id + 1,
          open: true,
          up: 0,
          down: 0,
        };
        this.votes.delete(code);
        const m = this.metricsStore.get(code);
        if (m) m.pollsCount++;
      } else if (!open && record.state.poll.open) {
        record.state.poll.open = false;
      }
    });
  }

  async votePoll(code: string, input: unknown) {
    const { choice, cid = `anon:${Math.random().toString(36).slice(2)}` } =
      PresentationPollVoteInputSchema.parse(input);
    const record = await this.repository.mutateSession(
      this.code(code),
      (stored) => {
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
    return this.snapshot(record);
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

  recordMetricsTick(code: string, state: PresentationSessionState, audience: number) {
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
      endedAt: record.state.isPresenting ? null : new Date(this.now()).toISOString(),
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
