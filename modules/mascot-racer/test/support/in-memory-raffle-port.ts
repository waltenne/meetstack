import type { RaffleServicePort } from "../../src/application/mascot-racer-service.js";

/**
 * Deterministic raffle backend for MascotRacerService tests. Winners default to
 * the first registered participants; set `winnerIds` to force a result.
 */
export class InMemoryRafflePort implements RaffleServicePort {
  createCalls = 0;
  drawInputs: Array<{ roundNumber: number; count: number }> = [];
  registeredNames: string[] = [];
  winnerIds: string[] | null = null;
  private registrationsOpen = true;
  private readonly participants: Array<{ id: string; name: string }> = [];

  async create() {
    this.createCalls += 1;
    return {
      id: `raffle-${this.createCalls}`,
      code: `RC${String(this.createCalls).padStart(4, "0")}`,
    };
  }

  async register(code: string, input: { name: string }) {
    const name = input.name;
    const participant = {
      id: `${code}-participant-${this.participants.length + 1}`,
      name,
    };
    this.registeredNames.push(name);
    this.participants.push(participant);
    return { ...participant, totalParticipants: this.participants.length };
  }

  async admin() {
    return {
      registrationsOpen: this.registrationsOpen,
      participants: this.participants,
    };
  }

  async draw(_code: string, input: { roundNumber: number; count: number }) {
    this.drawInputs.push(input);
    const now = new Date().toISOString();
    return { roundNumber: 1, drawnAt: now, revealAt: now };
  }

  async reveal() {
    const count = this.drawInputs.at(-1)?.count ?? 1;
    const winners = this.winnerIds
      ? this.participants.filter((p) => this.winnerIds!.includes(p.id))
      : this.participants.slice(0, count);
    return { winners };
  }

  async registration(_code: string, input: { state: "open" | "closed" }) {
    this.registrationsOpen = input.state === "open";
    return {};
  }
}
