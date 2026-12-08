import { DrawResult } from "./draw-engine.js";
import { Participant } from "./participant.js";

export interface RaffleSession {
  sessionId: string;
  publicCode: string;
  title: string;
  participants: Participant[];
  history: DrawResult[];
  isDrawing: boolean;
  currentRound: number;
}
