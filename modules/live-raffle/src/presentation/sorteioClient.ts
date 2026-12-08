export const MESSAGE_TIMEOUT_MS = 5000;
export const POLLING_INTERVAL_MS = 2000;
export const WINNER_OPTIONS = [1, 2, 3, 5, 10];

export function normalizeCode(code?: string | null): string {
  return String(code || "")
    .trim()
    .toUpperCase();
}

export function buildQrCodeUrl(_url: string): string {
  // Local-First: external QR generation services are disabled.
  return "";
}

export function participantStorageKey(code: string): string {
  return `meetstack:raffle:${normalizeCode(code)}:participant`;
}

export function getWinnerPosition(
  winner: { position?: number | string },
  index: number,
): number {
  const position = Number.parseInt(String(winner?.position), 10);
  return Number.isFinite(position) && position > 0 ? position : index + 1;
}

export function sortWinnersByPosition<T extends { position?: number | string }>(
  winners: T[],
): T[] {
  return winners
    .map((winner, index) => ({
      winner,
      index,
      position: getWinnerPosition(winner, index),
    }))
    .sort((firstWinner, secondWinner) => {
      return (
        firstWinner.position - secondWinner.position ||
        firstWinner.index - secondWinner.index
      );
    })
    .map(({ winner }) => winner);
}

export function winnerPositionLabel(position: number): string {
  return `${position}º`;
}

export async function parseApiResponse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.message || data.error || "Erro ao processar solicitação",
    );
  }
  return data;
}
