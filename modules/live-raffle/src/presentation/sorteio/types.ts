export const screenVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: "easeOut" as const },
  },
};

export interface ParticipantItem {
  id: string;
  name: string;
  joinedAt?: string;
}

export interface WinnerItem {
  id: string;
  name: string;
  drawId?: string;
  position?: number;
  roundNumber?: number;
  roundPosition?: number;
  drawnAt?: string;
}

export interface DrawRoundItem {
  id: string;
  roundNumber: number;
  requestedCount?: number;
  selectedCount?: number;
  totalParticipants?: number;
  previousWinnersCount?: number;
  eligibleCount?: number;
  excludePreviousWinners?: boolean;
  startedAt?: string | null;
  drawnAt?: string | null;
  winners: WinnerItem[];
}

export interface SessionData {
  code: string;
  title?: string;
  eventName?: string;
  status?: "open" | "drawing" | "drawn" | "completed" | "closed";
  participants?: ParticipantItem[];
  winners?: WinnerItem[];
  drawRounds?: DrawRoundItem[];
  settings?: {
    maxParticipants?: number;
    maxWinnersPerDraw?: number;
    displayTheme?: string;
    registrationLocked?: boolean;
  };
}

export interface TunnelInfo {
  enabled?: boolean;
  mode?: string;
  isPublic?: boolean;
  tunnelUrl?: string | null;
  message?: string;
  active?: boolean;
  publicUrl?: string | null;
  status?: string;
}

export interface ToastMessage {
  text: string;
  type: "success" | "warning" | "error" | "info";
}
