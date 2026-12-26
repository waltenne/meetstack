import { useEffect, useState } from "react";

export function formatRaceClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Isolated leaf clock component for Mascot Racer.
 * Keeps the 500ms tick strictly local so parent stage/participant/shell views
 * incur ZERO root re-renders per clock tick.
 */
export function RaceClock({
  targetTimeMs,
  className,
  intervalMs = 500,
}: {
  targetTimeMs: number | null;
  className?: string;
  intervalMs?: number;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (targetTimeMs === null) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [targetTimeMs, intervalMs]);

  if (targetTimeMs === null) return null;
  return (
    <span className={className}>
      {formatRaceClock(targetTimeMs - nowMs)}
    </span>
  );
}
