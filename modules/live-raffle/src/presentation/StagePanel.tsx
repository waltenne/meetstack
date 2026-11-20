import { useState, useEffect, useMemo, useCallback } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence } from "framer-motion";
import { raffleApi, type RaffleSocketCallbacks } from "./client.js";
import type { RafflePublicSnapshot, RaffleHistoryRound } from "@meetstack/contracts";
import {
  OrganizerScreen,
  Toast,
  type SessionData,
  type ParticipantItem,
  type WinnerItem,
  type DrawRoundItem,
  type ToastMessage,
} from "./SorteioScreens.js";
import {
  buildQrCodeUrl,
  normalizeCode,
} from "./sorteioClient.js";

interface StagePanelProps {
  sessionCode: string;
}

export function StagePanel({ sessionCode }: StagePanelProps) {
  const normCode = normalizeCode(sessionCode);
  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [participants, setParticipants] = useState<ParticipantItem[]>([]);
  const [historyRounds, setHistoryRounds] = useState<RaffleHistoryRound[]>([]);
  const [winners, setWinners] = useState<WinnerItem[]>([]);
  const [lastWinners, setLastWinners] = useState<WinnerItem[]>([]);
  const [winnersCount, setWinnersCount] = useState(1);
  const [newDrawCount, setNewDrawCount] = useState(1);
  const [excludePreviousWinners, setExcludePreviousWinners] = useState(true);
  const [newDrawModalOpen, setNewDrawModalOpen] = useState(false);
  const [loadingAction, setLoadingAction] = useState("");
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [celebratedDrawKey, setCelebratedDrawKey] = useState("");
  const isDrawing = snapshot?.state === "drawing";

  // Derive join URL and QR Code URL (matching PorteraTech)
  const joinUrl = useMemo(() => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/session/${normCode}`;
    }
    return `http://localhost:3000/session/${normCode}`;
  }, [normCode]);

  const qrCodeUrl = useMemo(() => buildQrCodeUrl(joinUrl), [joinUrl]);

  // Host token stored in localStorage (if created on this machine)
  const hostToken = useMemo(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("meetstack_host_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.code === normCode && parsed.hostToken) {
            return parsed.hostToken as string;
          }
        }
      } catch {
        /* ignore */
      }
    }
    return "";
  }, [normCode]);

  const showMessage = useCallback((text: string, type: ToastMessage["type"] = "info") => {
    setMessage({ text, type });
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  // Transform history rounds to SorteioScreen rounds
  const drawRounds: DrawRoundItem[] = useMemo(() => {
    return historyRounds.map((r) => ({
      id: `round-${r.roundNumber}`,
      roundNumber: r.roundNumber,
      requestedCount: r.winners.length,
      selectedCount: r.winners.length,
      totalParticipants: participants.length,
      winners: r.winners.map((w, idx) => ({
        id: w.id,
        name: w.name,
        drawId: w.id,
        position: idx + 1,
        roundNumber: r.roundNumber,
        roundPosition: idx + 1,
        drawnAt: r.drawnAt,
      })),
    }));
  }, [historyRounds, participants.length]);

  const winnerIds = useMemo(() => new Set(winners.map((w) => w.id)), [winners]);
  const eligibleParticipantsCount = useMemo(() => {
    return excludePreviousWinners
      ? participants.filter((p) => !winnerIds.has(p.id)).length
      : participants.length;
  }, [excludePreviousWinners, participants, winnerIds]);

  // Initial load of state and history
  const loadState = useCallback(async () => {
    try {
      const snap = await raffleApi.getPublicState(normCode);
      setSnapshot(snap);
      const hist = await raffleApi.getHistory(normCode);
      if (hist?.rounds) {
        setHistoryRounds(hist.rounds);
        const allWinners: WinnerItem[] = [];
        for (const r of hist.rounds) {
          if (r.winners) {
            r.winners.forEach((w, idx) => {
              allWinners.push({
                id: w.id,
                name: w.name,
                drawId: w.id,
                position: allWinners.length + 1,
                roundNumber: r.roundNumber,
                roundPosition: idx + 1,
                drawnAt: r.drawnAt,
              });
            });
          }
        }
        setWinners(allWinners);
      }
    } catch (err: unknown) {
      console.warn("Erro ao carregar estado do sorteio:", err);
    }
  }, [normCode]);

  useEffect(() => {
    loadState();

    const callbacks: RaffleSocketCallbacks = {
      onSnapshot: (data) => {
        setSnapshot(data);
        if (data.rounds) {
          setHistoryRounds(data.rounds);
        }
      },
      onParticipantJoined: (data) => {
        setSnapshot((prev) =>
          prev ? { ...prev, totalParticipants: data.count } : null,
        );
        setParticipants((prev) => {
          if (prev.some((p) => p.name === data.participantName)) return prev;
          return [
            ...prev,
            { id: `p-${Date.now()}-${Math.random()}`, name: data.participantName },
          ];
        });
      },
      onState: (data) => {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: data.state,
                registrationsOpen: data.registrationsOpen,
              }
            : null,
        );
      },
      onCountdown: (_data) => {
        setLastWinners([]);
        setCelebratedDrawKey("");
      },
      onWinners: (data) => {
        const nextWinners: WinnerItem[] = (data.winners || []).map((w, idx) => ({
          id: w.id,
          name: w.name,
          drawId: w.id,
          position: winners.length + idx + 1,
          roundNumber: data.roundNumber,
          roundPosition: idx + 1,
        }));
        setLastWinners(nextWinners);
        setWinners((prev) => [...prev, ...nextWinners]);
        loadState();
      },
      onError: (err) => {
        console.warn("Socket stage error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(normCode, "screen", undefined, callbacks);

    return () => {
      socket.disconnect();
    };
  }, [normCode, loadState, winners.length]);

  // Confetti explosion on draw finish
  useEffect(() => {
    if (snapshot?.state !== "completed" && winners.length === 0) return;
    const latestRound = drawRounds.length > 0 ? drawRounds[drawRounds.length - 1] : null;
    const latestRoundWinners = latestRound?.winners || lastWinners || winners;
    if (latestRoundWinners.length === 0) return;

    const drawKey = `${normCode}:${latestRound?.roundNumber || 1}:${latestRoundWinners
      .map((w) => w.drawId || w.id)
      .join(",")}`;

    if (drawKey === celebratedDrawKey) return;

    setCelebratedDrawKey(drawKey);
    confetti({ particleCount: 180, spread: 80, origin: { y: 0.58 } });
  }, [celebratedDrawKey, drawRounds, lastWinners, normCode, snapshot?.state, winners]);

  const handleDraw = async (options: { winnersCount?: number; excludePreviousWinners?: boolean } = {}) => {
    const nextCount = options.winnersCount || winnersCount;
    setLoadingAction("draw");
    setLastWinners([]);
    setCelebratedDrawKey("");

    try {
      const nextRoundNumber = (snapshot?.currentRound || historyRounds.length) + 1;
      await raffleApi.draw(normCode, hostToken, nextRoundNumber, nextCount);
      showMessage("Sorteio iniciado!", "success");
      setNewDrawModalOpen(false);
    } catch (err: unknown) {
      showMessage(err instanceof Error ? err.message : "Falha ao realizar sorteio", "error");
    } finally {
      setLoadingAction("");
    }
  };

  const handleOpenNewDrawModal = () => {
    setNewDrawCount(Math.max(1, Math.min(winnersCount, eligibleParticipantsCount || 1)));
    setExcludePreviousWinners(true);
    setNewDrawModalOpen(true);
  };

  const handleAdditionalDraw = () => {
    handleDraw({
      winnersCount: newDrawCount,
      excludePreviousWinners,
    });
  };

  const handleCopyLink = async () => {
    if (navigator?.clipboard) {
      await navigator.clipboard.writeText(joinUrl);
      showMessage("Link copiado para a área de transferência!", "success");
    }
  };

  const handleFinishDraw = () => {
    if (typeof window !== "undefined") {
      window.location.href = "/tools/live-raffle";
    }
  };

  const sessionObj: SessionData = {
    code: normCode,
    eventName: snapshot?.title || `Sorteio ${normCode}`,
    title: snapshot?.title || "Sorteio ao Vivo",
    status: isDrawing ? "drawing" : winners.length > 0 ? "drawn" : "open",
    participants,
    winners,
    drawRounds,
  };

  return (
    <>
      <AnimatePresence>
        {message && <Toast message={message} />}
      </AnimatePresence>

      <OrganizerScreen
        session={sessionObj}
        participants={participants}
        winners={winners}
        drawRounds={drawRounds}
        lastWinners={lastWinners}
        isDrawing={isDrawing}
        winnersCount={winnersCount}
        setWinnersCount={setWinnersCount}
        newDrawCount={newDrawCount}
        setNewDrawCount={setNewDrawCount}
        excludePreviousWinners={excludePreviousWinners}
        setExcludePreviousWinners={setExcludePreviousWinners}
        eligibleParticipantsCount={eligibleParticipantsCount}
        newDrawModalOpen={newDrawModalOpen}
        setNewDrawModalOpen={setNewDrawModalOpen}
        loadingAction={loadingAction}
        qrCodeUrl={qrCodeUrl}
        onDraw={() => handleDraw()}
        onOpenNewDraw={handleOpenNewDrawModal}
        onAdditionalDraw={handleAdditionalDraw}
        onCopy={handleCopyLink}
        onFinishDraw={handleFinishDraw}
      />
    </>
  );
}

export default StagePanel;
