import { useState, useEffect, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import confetti from "canvas-confetti";
import { AnimatePresence } from "framer-motion";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { raffleApi, type RaffleSocketCallbacks } from "./client.js";
import type {
  RafflePublicSnapshot,
  RaffleHistoryRound,
} from "@meetstack/contracts";
import {
  OrganizerScreen,
  Toast,
  type SessionData,
  type ParticipantItem,
  type WinnerItem,
  type DrawRoundItem,
  type ToastMessage,
} from "./SorteioScreens.js";
import { buildQrCodeUrl, normalizeCode } from "./sorteioClient.js";

interface StagePanelProps {
  sessionCode?: string;
}

interface TunnelInfo {
  enabled: boolean;
  mode: string;
  isPublic: boolean;
  tunnelUrl: string | null;
  message?: string;
}

export function StagePanel({ sessionCode: initialCode }: StagePanelProps) {
  const { t } = useTranslation(["raffle", "common"]);
  const [activeCode, setActiveCode] = useState<string>(() => {
    if (initialCode && initialCode.length === 6 && initialCode !== "MEET26") {
      return normalizeCode(initialCode);
    }
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("meetstack_host_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.code && parsed.code.length === 6 && parsed.code !== "MEET26") {
            return normalizeCode(parsed.code);
          }
        }
      } catch {
        /* ignore */
      }
    }
    return "";
  });

  const [hostTokenState, setHostTokenState] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("meetstack_host_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          return (parsed.hostToken as string) || "";
        }
      } catch {
        /* ignore */
      }
    }
    return "";
  });

  const [tunnelInfo, setTunnelInfo] = useState<TunnelInfo | null>(null);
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

  const showMessage = useCallback(
    (text: string, type: ToastMessage["type"] = "info") => {
      setMessage({ text, type });
    },
    [],
  );

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  // Check Tunnel status from API
  useEffect(() => {
    let isMounted = true;
    fetch("/api/tunnel")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TunnelInfo | null) => {
        if (isMounted && data) {
          setTunnelInfo(data);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Derive join URL: Prioritize Cloudflare Tunnel if active, otherwise window origin
  const joinUrl = useMemo(() => {
    const code = activeCode || "------";
    if (tunnelInfo?.tunnelUrl) {
      return `${tunnelInfo.tunnelUrl}/session/${code}`;
    }
    if (typeof window !== "undefined") {
      return `${window.location.origin}/session/${code}`;
    }
    return `http://localhost:3000/session/${code}`;
  }, [activeCode, tunnelInfo]);

  const qrCodeUrl = useMemo(() => buildQrCodeUrl(joinUrl), [joinUrl]);

  // Guaranteed Session Auto-Initialization: Verify or Create Real Session in PostgreSQL
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      let confirmedCode = activeCode;
      let validSession = false;

      // 1. Verify existing session if code exists
      if (confirmedCode && confirmedCode.length === 6) {
        try {
          const snap = await raffleApi.getPublicState(confirmedCode);
          if (snap && snap.code) {
            validSession = true;
            if (isMounted) {
              setSnapshot(snap);
            }
          }
        } catch {
          validSession = false;
        }
      }

      // 2. If no valid session exists on the backend, create a real one right now!
      if (!validSession) {
        try {
          const created = await raffleApi.createSession({
            title: "Sorteio MeetStack",
          });
          if (created && created.code) {
            confirmedCode = created.code;
            if (typeof window !== "undefined") {
              localStorage.setItem(
                "meetstack_host_session",
                JSON.stringify({
                  id: created.id,
                  code: created.code,
                  hostToken: created.hostToken,
                }),
              );
            }
            if (isMounted) {
              setActiveCode(created.code);
              setHostTokenState(created.hostToken);
              const snap = await raffleApi.getPublicState(created.code);
              setSnapshot(snap);
            }
          }
        } catch (err) {
          console.error("Falha ao inicializar sessão de sorteio:", err);
          if (isMounted) {
            showMessage("Erro ao conectar com o serviço de sorteio", "error");
          }
        }
      }

      // 3. Load history for confirmed session
      if (confirmedCode && isMounted) {
        try {
          const hist = await raffleApi.getHistory(confirmedCode);
          if (hist?.rounds && isMounted) {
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
        } catch {
          /* ignore */
        }
      }
    }

    initSession();

    return () => {
      isMounted = false;
    };
  }, []); // Run on mount

  // Connect socket when activeCode is ready
  useEffect(() => {
    if (!activeCode || activeCode.length !== 6) return;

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
            {
              id: `p-${Date.now()}-${Math.random()}`,
              name: data.participantName,
            },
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
      onCountdown: (data) => {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: "drawing",
                currentRound: data.roundNumber,
              }
            : null,
        );
        setLastWinners([]);
        setCelebratedDrawKey("");

        // Auto-reveal after countdown window (5 seconds)
        if (activeCode && hostTokenState && data?.roundNumber) {
          const delayMs = data.durationSeconds
            ? data.durationSeconds * 1000 + 100
            : data.revealAt
              ? Math.max(500, new Date(data.revealAt).getTime() - Date.now() + 100)
              : 5100;
          setTimeout(async () => {
            try {
              await raffleApi.reveal(activeCode, hostTokenState, data.roundNumber);
            } catch {
              // Ignore if already revealed by backend auto-timer
            }
          }, delayMs);
        }
      },
      onWinners: (data) => {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: "revealed",
                currentRound: data.roundNumber,
              }
            : null,
        );
        const nextWinners: WinnerItem[] = (data.winners || []).map(
          (w, idx) => ({
            id: w.id,
            name: w.name,
            drawId: w.id,
            position: winners.length + idx + 1,
            roundNumber: data.roundNumber,
            roundPosition: idx + 1,
            drawnAt: new Date().toISOString(),
          }),
        );
        setLastWinners(nextWinners);
        setWinners((prev) => [...prev, ...nextWinners]);
        setHistoryRounds((prev) => [
          ...prev,
          {
            roundNumber: data.roundNumber,
            drawnAt: new Date().toISOString(),
            revealAt: new Date().toISOString(),
            revealedAt: new Date().toISOString(),
            winners: data.winners || [],
          },
        ]);
        const drawKey = `${activeCode}:${data.roundNumber}:${nextWinners.map((w) => w.id).join(",")}`;
        if (drawKey !== celebratedDrawKey) {
          setCelebratedDrawKey(drawKey);
          confetti({ particleCount: 180, spread: 80, origin: { y: 0.58 } });
        }
      },
    };

    const socket = raffleApi.connectSocket(
      activeCode,
      "screen",
      undefined,
      callbacks,
    );
    return () => {
      socket.disconnect();
    };
  }, [activeCode, celebratedDrawKey, winners.length]);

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

  const winnerIds = useMemo(
    () => new Set(winners.map((w) => w.id)),
    [winners],
  );
  const eligibleParticipantsCount = useMemo(() => {
    return excludePreviousWinners
      ? participants.filter((p) => !winnerIds.has(p.id)).length
      : participants.length;
  }, [excludePreviousWinners, participants, winnerIds]);

  // Handle draw action
  const handleDraw = async (options?: {
    winnersCount?: number;
    excludePreviousWinners?: boolean;
  }) => {
    const nextCount = options?.winnersCount || winnersCount;
    if (!activeCode || !hostTokenState) {
      showMessage(
        "Ação não autorizada. Sessão criada em outro dispositivo.",
        "error",
      );
      return;
    }

    setLoadingAction("draw");

    try {
      const nextRoundNumber =
        (snapshot?.currentRound || historyRounds.length) + 1;
      const drawRes = await raffleApi.draw(activeCode, hostTokenState, nextRoundNumber, nextCount);
      showMessage("Sorteio iniciado!", "success");
      setNewDrawModalOpen(false);

      // Client-side timer to trigger reveal once reveal window expires (5s)
      const delayMs = drawRes?.revealAt
        ? Math.max(500, new Date(drawRes.revealAt).getTime() - Date.now() + 100)
        : 5100;
      setTimeout(async () => {
        try {
          await raffleApi.reveal(activeCode, hostTokenState, nextRoundNumber);
        } catch {
          // Handled or already revealed by backend timer
        }
      }, delayMs);
    } catch (err: unknown) {
      showMessage(
        err instanceof Error ? err.message : "Falha ao realizar sorteio",
        "error",
      );
    } finally {
      setLoadingAction("");
    }
  };

  const handleOpenNewDrawModal = () => {
    setNewDrawCount(
      Math.max(1, Math.min(winnersCount, eligibleParticipantsCount || 1)),
    );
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

  // Reset or create a brand new session
  const handleCreateNewSession = async () => {
    try {
      setLoadingAction("new_session");
      const created = await raffleApi.createSession({
        title: "Novo Sorteio MeetStack",
      });
      if (created && created.code) {
        if (typeof window !== "undefined") {
          localStorage.setItem(
            "meetstack_host_session",
            JSON.stringify({
              id: created.id,
              code: created.code,
              hostToken: created.hostToken,
            }),
          );
        }
        setActiveCode(created.code);
        setHostTokenState(created.hostToken);
        setParticipants([]);
        setHistoryRounds([]);
        setWinners([]);
        setLastWinners([]);
        setCelebratedDrawKey("");
        const snap = await raffleApi.getPublicState(created.code);
        setSnapshot(snap);
        showMessage(`Novo sorteio gerado: ${created.code}`, "success");
      }
    } catch {
      showMessage("Erro ao gerar novo sorteio", "error");
    } finally {
      setLoadingAction("");
    }
  };

  const sessionObj: SessionData = {
    code: activeCode,
    eventName: snapshot?.title || `Sorteio ${activeCode}`,
    title: snapshot?.title || "Sorteio ao Vivo",
    status: isDrawing ? "drawing" : winners.length > 0 ? "drawn" : "open",
    participants,
    winners,
    drawRounds,
  };

  return (
    <div className="relative w-full min-h-screen">
      {/* Cloudflare Tunnel Status Bar */}
      <div className="absolute top-3 left-4 z-30 flex items-center gap-2">
        {tunnelInfo?.enabled && tunnelInfo.tunnelUrl ? (
          <div
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-emerald-400 font-mono text-[11px] shadow-sm backdrop-blur"
            title="Cloudflare Tunnel ativo: celulares fora da rede local podem escanear o QR Code"
          >
            <Cloud className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span>{t("raffle:tunnelActive", "Túnel Cloudflare Ativo")}</span>
          </div>
        ) : (
          <div
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1D2420]/70 border border-[#334139] text-[#A1AAA2] font-mono text-[11px] shadow-sm backdrop-blur"
            title="Túnel Desativado (Modo Local). Para habilitar para a plateia via 4G/5G, execute 'make tunnel-up' no terminal."
          >
            <CloudOff className="w-3.5 h-3.5 text-[#A1AAA2]" />
            <span>{t("raffle:localMode", "Túnel Desativado (Modo Local)")}</span>
          </div>
        )}

        <button
          onClick={handleCreateNewSession}
          disabled={loadingAction === "new_session" || isDrawing}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1D2420]/80 hover:bg-[#28312B] border border-[#334139] text-[#F1F3EE] font-mono text-[11px] transition-colors"
          title="Gerar uma nova sessão limpa de sorteio"
        >
          <RefreshCw
            className={`w-3 h-3 text-[#A8C5AE] ${
              loadingAction === "new_session" ? "animate-spin" : ""
            }`}
          />
          <span>{t("raffle:newCode", "Novo Código")}</span>
        </button>
      </div>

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
        onFinishDraw={handleCreateNewSession}
      />
    </div>
  );
}

export default StagePanel;
