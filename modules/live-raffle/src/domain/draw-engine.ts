import { randomInt } from "node:crypto";
import { Participant } from "./participant.js";

export interface DrawResult {
  round: number;
  drawnAt: string;
  revealAt: string;
  winners: Participant[];
}

export class DrawEngine {
  /**
   * Cryptographically secure Fisher-Yates shuffle using node:crypto.randomInt.
   */
  public shuffle<T>(array: readonly T[]): T[] {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      // Pick a random index between 0 and i inclusive
      const j = randomInt(0, i + 1);
      const temp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = temp;
    }
    return copy;
  }

  /**
   * Selects N unique winners from eligible participants.
   *
   * @param participants - List of all participants
   * @param count - Number of winners to select
   * @param excludePreviousWinners - If true, ignores participants who already won
   * @param revealDelayMs - Milliseconds to delay the public reveal (default: 5000ms)
   */
  public draw(
    participants: readonly Participant[],
    count: number,
    excludePreviousWinners: boolean = true,
    revealDelayMs: number = 5000,
    roundNumber: number = 1,
  ): DrawResult {
    const eligible = excludePreviousWinners
      ? participants.filter((p) => !p.hasWon)
      : [...participants];

    if (eligible.length === 0) {
      throw new Error("No eligible participants available for drawing");
    }

    const actualCount = Math.min(count, eligible.length);
    const shuffled = this.shuffle(eligible);
    const winners = shuffled.slice(0, actualCount);

    const now = new Date();
    const drawnAt = now.toISOString();
    const revealAt = new Date(now.getTime() + revealDelayMs).toISOString();

    return {
      round: roundNumber,
      drawnAt,
      revealAt,
      winners,
    };
  }
}
