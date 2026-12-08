import React, { useState, useEffect, useCallback } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence } from "framer-motion";
import {
  raffleApi,
  type RaffleSocketCallbacks,
  type ParticipantOutcome,
} from "./client.js";
import type { RafflePublicSnapshot } from "@meetstack/contracts";
import {
  ParticipantScreen,
  Toast,
  type SessionData,
  type ParticipantItem,
  type WinnerItem,
  type ToastMessage,
} from "./SorteioScreens.js";
import { normalizeCode, participantStorageKey } from "./sorteioClient.js";

interface ParticipantViewProps {
  sessionCode?: string;
  initialCode?: string;
}

export function ParticipantView({
  sessionCode,
  initialCode,
}: ParticipantViewProps) {
  const [activeCode, setActiveCode] = useState<string>(() => {
    if (sessionCode) return normalizeCode(sessionCode);
    if (initialCode) return normalizeCode(initialCode);
    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(
        /\/(?:session|raffle|sorteio)\/([A-Za-z0-9]{6})/i,
      );
      if (match && match[1]) return normalizeCode(match[1]);
    }
    return "";
  });

  const [manualCode, setManualCode] = useState<string>(activeCode);
  const [participantName, setParticipantName] = useState("");
  const [participantId, setParticipantId] = useState<string>(() => {
    if (typeof window !== "undefined" && activeCode) {
      return localStorage.getItem(participantStorageKey(activeCode)) || "";
    }
    return "";
  });
  const [registeredName, setRegisteredName] = useState<string>(() => {
    if (typeof window !== "undefined" && activeCode) {
      return (
        localStorage.getItem(`${participantStorageKey(activeCode)}:name`) || ""
      );
    }
    return "";
  });

  const [snapshot, setSnapshot] = useState<RafflePublicSnapshot | null>(null);
  const [outcome, setOutcome] = useState<ParticipantOutcome | null>(null);
  const [loadingAction, setLoadingAction] = useState("");
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [celebratedWin, setCelebratedWin] = useState(false);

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

  // Load session state
  const loadSession = useCallback(
    async (codeToLoad: string) => {
      const code = normalizeCode(codeToLoad);
      if (!code || code.length !== 6) return;

      try {
        const snap = await raffleApi.getPublicState(code);
        setSnapshot(snap);
        setActiveCode(code);
      } catch (err: unknown) {
        showMessage(
          err instanceof Error ? err.message : "Sessão não encontrada",
          "error",
        );
      }
    },
    [showMessage],
  );

  // Check outcome if participant is registered
  const checkOutcome = useCallback(
    async (codeToCheck: string, pId: string) => {
      if (!codeToCheck || !pId) return;
      try {
        const res = await raffleApi.getResult(codeToCheck, pId);
        setOutcome(res);
        if (res.hasWon && !celebratedWin) {
          setCelebratedWin(true);
          confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
        }
      } catch {
        // not yet revealed or drawn
      }
    },
    [celebratedWin],
  );

  useEffect(() => {
    if (activeCode) {
      loadSession(activeCode);
    }
  }, [activeCode, loadSession]);

  useEffect(() => {
    if (
      activeCode &&
      participantId &&
      snapshot &&
      (snapshot.state === "completed" ||
        snapshot.state === "revealed" ||
        (snapshot.currentRound || 0) > 0)
    ) {
      checkOutcome(activeCode, participantId);
    }
  }, [
    activeCode,
    participantId,
    snapshot?.state,
    snapshot?.currentRound,
    checkOutcome,
  ]);

  // Socket connection
  useEffect(() => {
    if (!activeCode || activeCode.length !== 6) return;

    const callbacks: RaffleSocketCallbacks = {
      onSnapshot: (data) => {
        setSnapshot(data);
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
        setOutcome(null);
        setCelebratedWin(false);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: "drawing",
                currentRound: data.roundNumber,
              }
            : null,
        );
      },
      onWinners: async (data) => {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                state: "revealed",
                currentRound: data.roundNumber,
              }
            : null,
        );
        if (participantId) {
          await checkOutcome(activeCode, participantId);
        }
      },
      onError: (err) => {
        console.warn("Socket participante error:", err.message);
      },
    };

    const socket = raffleApi.connectSocket(
      activeCode,
      "participant",
      participantId || undefined,
      callbacks,
    );

    return () => {
      socket.disconnect();
    };
  }, [activeCode, participantId, checkOutcome]);

  const handleLoadSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode || manualCode.length !== 6) {
      showMessage("Informe um código de 6 caracteres", "warning");
      return;
    }
    loadSession(manualCode);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = activeCode || manualCode;
    if (!code || code.length !== 6) {
      showMessage("Código de sorteio inválido", "error");
      return;
    }
    if (!participantName.trim()) {
      showMessage("Por favor, digite seu nome", "warning");
      return;
    }

    setLoadingAction("join");
    try {
      const res = await raffleApi.registerParticipant(code, {
        name: participantName.trim(),
      });

      setParticipantId(res.id);
      setRegisteredName(res.name);

      if (typeof window !== "undefined") {
        localStorage.setItem(participantStorageKey(code), res.id);
        localStorage.setItem(`${participantStorageKey(code)}:name`, res.name);
      }

      showMessage("Nome cadastrado com sucesso!", "success");
      await loadSession(code);
    } catch (err: unknown) {
      showMessage(
        err instanceof Error ? err.message : "Falha ao cadastrar nome",
        "error",
      );
    } finally {
      setLoadingAction("");
    }
  };

  const isDrawing = snapshot?.state === "drawing";
  const hasRoundsDrawn = (snapshot?.currentRound || 0) > 0;
  const drawFinished =
    hasRoundsDrawn &&
    (snapshot?.state === "completed" || snapshot?.state === "revealed") &&
    outcome !== null;
  const participantWon = outcome?.hasWon === true;

  const participant: ParticipantItem | undefined = participantId
    ? { id: participantId, name: registeredName || participantName }
    : undefined;

  const participantWinner: WinnerItem | undefined = participantWon
    ? {
        id: participantId,
        name: registeredName || participantName,
        position: 1,
      }
    : undefined;

  const sessionObj: SessionData = {
    code: activeCode,
    eventName: snapshot?.title || `Sorteio ${activeCode}`,
    title: snapshot?.title || "Sorteio ao Vivo",
    status: isDrawing ? "drawing" : drawFinished ? "drawn" : "open",
    participants: [],
    winners: [],
    drawRounds: [],
  };

  return (
    <>
      <AnimatePresence>
        {message && <Toast message={message} />}
      </AnimatePresence>

      <ParticipantScreen
        session={sessionObj}
        activeCode={activeCode}
        manualCode={manualCode}
        setManualCode={setManualCode}
        participantName={participantName}
        setParticipantName={setParticipantName}
        participant={participant}
        participantWinner={participantWinner}
        participantWon={participantWon}
        isDrawing={isDrawing}
        drawFinished={drawFinished}
        loadingAction={loadingAction}
        onLoadSession={handleLoadSession}
        onRegister={handleRegister}
      />
    </>
  );
}

export default ParticipantView;
