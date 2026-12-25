import { useState, useEffect, useCallback } from "react";
import {
  Presentation,
  Tv,
  Smartphone,
  Layers,
  Users,
  ExternalLink,
} from "lucide-react";
import type { PresentationDeck, PresentationLink } from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import { PresentationLibrary } from "./PresentationLibrary.js";
import { PresentationCreateModal } from "./PresentationCreateModal.js";
import { AsyncImportJobsPanel } from "./AsyncImportJobsPanel.js";
import { DeckPreparationView } from "./DeckPreparationView.js";
import { StageView } from "./StageView.js";
import { RemoteControlView } from "./RemoteControlView.js";
import { AudienceView } from "./AudienceView.js";
import {
  presentationApi,
  connectPresentationSocket,
  type CreatePresentationSessionResult,
} from "./client.js";

function mergeActiveLinks(
  currentLinks: PresentationLink[] | undefined,
  activeLinks: PresentationLink[],
): PresentationLink[] | null {
  const prev = currentLinks ?? [];
  const activeIds = new Set(activeLinks.map((l) => l.id));
  const drafts = prev.filter((l) => !l.released && !activeIds.has(l.id));
  const merged: PresentationLink[] = [
    ...activeLinks.map((l) => ({ ...l, released: true })),
    ...drafts,
  ];
  if (
    merged.length === prev.length &&
    merged.every(
      (link, idx) =>
        prev[idx]?.id === link.id &&
        prev[idx]?.title === link.title &&
        prev[idx]?.url === link.url &&
        Boolean(prev[idx]?.released) === Boolean(link.released),
    )
  ) {
    return null;
  }
  return merged;
}

export interface PresentationEnabledFormatsConfig {
  pdf: boolean;
  pptx: boolean;
  markdown: boolean;
}

export function PresentationShell({
  betaImportModes = false,
  enabledFormats,
}: {
  betaImportModes?: boolean;
  enabledFormats?: PresentationEnabledFormatsConfig;
} = {}) {
  // Active view: "library" | "details" | "stage" | "remote" | "audience"
  const [activeTab, setActiveTab] = useState<
    "library" | "details" | "stage" | "remote" | "audience"
  >("library");

  // Decks library state
  const [decks, setDecks] = useState<PresentationDeck[]>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("meetstack_decks_library");
      if (stored !== null) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          /* ignore */
        }
      }
      const single = localStorage.getItem("meetstack_saved_deck");
      if (single) {
        try {
          return [JSON.parse(single)];
        } catch {
          /* ignore */
        }
      }
    }
    return [DEMO_PRESENTATION_DECK];
  });

  // Selected deck for details/preparation
  const [selectedDeck, setSelectedDeck] = useState<PresentationDeck | null>(
    () => decks[0] ?? null,
  );

  // Active Live Session state
  const [activeSession, setActiveSession] =
    useState<CreatePresentationSessionResult | null>(() => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("meetstack_active_session");
        if (saved) {
          try {
            return JSON.parse(saved);
          } catch {
            /* ignore */
          }
        }
      }
      return null;
    });

  // Create presentation modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<"file" | "link">(
    "file",
  );
  const [jobsRefreshSignal, setJobsRefreshSignal] = useState(0);

  // Sync decks to localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("meetstack_decks_library", JSON.stringify(decks));
    }
  }, [decks]);

  // Sync selected deck to meetstack_saved_deck for fallback compatibility
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (selectedDeck) {
        localStorage.setItem(
          "meetstack_saved_deck",
          JSON.stringify(selectedDeck),
        );
      } else {
        localStorage.removeItem("meetstack_saved_deck");
      }
    }
  }, [selectedDeck]);

  // Apply live session links (e.g. added/edited/deleted in RemoteControlView)
  // into the active Studio deck so /tools/live-presentations stays in sync
  const applyRemoteActiveLinks = useCallback(
    (activeLinks: PresentationLink[]) => {
      setSelectedDeck((prevDeck) => {
        if (!prevDeck) return prevDeck;
        const merged = mergeActiveLinks(prevDeck.links, activeLinks);
        if (!merged) return prevDeck;
        const updatedDeck: PresentationDeck = {
          ...prevDeck,
          links: merged,
          updatedAt: new Date().toISOString(),
        };
        setDecks((prevDecks) =>
          prevDecks.map((d) => (d.id === updatedDeck.id ? updatedDeck : d)),
        );
        return updatedDeck;
      });
    },
    [],
  );

  // Bidirectional real-time sync of links between Presenter Screen (RemoteControlView)
  // and Studio (/tools/live-presentations) while a session is active
  useEffect(() => {
    if (!activeSession?.code) return;
    let isMounted = true;

    const loadSessionLinks = async () => {
      try {
        const state = activeSession.hostToken
          ? await presentationApi
              .getAdminSession(activeSession.code, activeSession.hostToken)
              .catch(() => presentationApi.getPublicSession(activeSession.code))
          : await presentationApi.getPublicSession(activeSession.code);
        if (isMounted && Array.isArray(state.activeLinks)) {
          applyRemoteActiveLinks(state.activeLinks);
        }
      } catch {
        /* ignore offline or expired session */
      }
    };

    void loadSessionLinks();

    const disconnect = connectPresentationSocket(
      activeSession.code,
      activeSession.hostToken ? "host" : "audience",
      activeSession.hostToken,
      {
        onConnect: () => {
          void loadSessionLinks();
        },
        onLinksUpdated: (data) => {
          if (isMounted && Array.isArray(data.activeLinks)) {
            applyRemoteActiveLinks(data.activeLinks);
          }
        },
        onState: (state) => {
          if (isMounted && Array.isArray(state.activeLinks)) {
            applyRemoteActiveLinks(state.activeLinks);
          }
        },
      },
    );

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(`meetstack_deck_${activeSession.code}`);
        channel.onmessage = (e) => {
          if (
            isMounted &&
            e.data?.type === "links" &&
            Array.isArray(e.data.activeLinks)
          ) {
            applyRemoteActiveLinks(e.data.activeLinks);
          }
        };
      } catch {
        /* ignore */
      }
    }

    return () => {
      isMounted = false;
      disconnect();
      channel?.close();
    };
  }, [activeSession?.code, activeSession?.hostToken, applyRemoteActiveLinks]);

  const sessionCode = activeSession?.code || "DEMO01";

  // Actions
  const handleSelectDeck = (deck: PresentationDeck) => {
    setSelectedDeck(deck);
    setActiveTab("details");
  };

  const handleDeckCreated = (newDeck: PresentationDeck) => {
    setDecks((prev) => [newDeck, ...prev]);
    setSelectedDeck(newDeck);
    setActiveTab("details");
  };

  const handleDeckUpdated = (updatedDeck: PresentationDeck) => {
    setDecks((prev) =>
      prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d)),
    );
    setSelectedDeck(updatedDeck);
  };

  const terminateSessionCode = (code: string, hostToken?: string) => {
    if (hostToken) {
      void presentationApi.finishSession(code, hostToken).catch(() => {
        /* ignore if already ended or offline */
      });
    }
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(`meetstack_stage_cache_${code}`);
        localStorage.removeItem(`meetstack_host_token_${code}`);
      } catch {
        /* ignore */
      }
    }
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const ch = new BroadcastChannel(`meetstack_deck_${code}`);
        ch.postMessage({ type: "ended", code });
        ch.close();
      } catch {
        /* ignore */
      }
    }
  };

  const handleEndActiveSession = () => {
    const ending = activeSession;
    setActiveSession(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("meetstack_active_session");
    }
    if (ending?.code) {
      terminateSessionCode(ending.code, ending.hostToken);
    }
  };

  const handleDeleteDeck = (id: string) => {
    const remaining = decks.filter((d) => d.id !== id);
    if (activeSession && (selectedDeck?.id === id || remaining.length === 0)) {
      handleEndActiveSession();
    }
    // Terminate any cached sessions belonging to the deleted presentation
    if (typeof window !== "undefined") {
      try {
        const prefix = "meetstack_host_token_";
        const keysToCheck: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) keysToCheck.push(k);
        }
        for (const key of keysToCheck) {
          const code = key.slice(prefix.length);
          const token = localStorage.getItem(key) || undefined;
          const cachedRaw = localStorage.getItem(
            `meetstack_stage_cache_${code}`,
          );
          let belongsToDeleted = remaining.length === 0;
          if (!belongsToDeleted && cachedRaw) {
            try {
              const cachedDeck = JSON.parse(cachedRaw) as { id?: string };
              if (cachedDeck.id === id) belongsToDeleted = true;
            } catch {
              /* ignore */
            }
          }
          if (belongsToDeleted) {
            terminateSessionCode(code, token);
          }
        }
      } catch {
        /* ignore */
      }
    }
    setDecks(remaining);
    if (selectedDeck?.id === id) {
      setSelectedDeck(remaining[0] ?? null);
      setActiveTab("library");
    }
  };

  const handleLoadDemo = () => {
    const exists = decks.some((d) => d.id === DEMO_PRESENTATION_DECK.id);
    if (!exists) {
      setDecks((prev) => [DEMO_PRESENTATION_DECK, ...prev]);
    }
    setSelectedDeck(DEMO_PRESENTATION_DECK);
    setActiveTab("details");
  };

  const handleOpenCreateWithMode = (mode: "file" | "link") => {
    setCreateInitialMode(mode === "link" && !betaImportModes ? "file" : mode);
    setIsCreateModalOpen(true);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 space-y-4">
      {/* Module Header (Talk in Loop minimal design) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal/10 text-teal border border-teal/20">
            <Presentation className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Live Presentations
              </h1>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-teal/10 text-teal border border-teal/20">
                Talk in Loop
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Motor de apresentações interativas com sincronização de telão,
              controle remoto e resiliência offline.
            </p>
          </div>
        </div>

        {/* Tab Navigation - Somente exibido ao abrir uma apresentação */}
        {activeTab !== "library" && (
          <div className="flex flex-wrap bg-muted/50 p-1 rounded-lg border border-border">
            <button
              onClick={() => setActiveTab("library")}
              className="px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Layers className="w-3.5 h-3.5" /> Biblioteca
            </button>
            <button
              onClick={() => setActiveTab("details")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === "details"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Presentation className="w-3.5 h-3.5" /> Apresentação (Slides)
            </button>
            <button
              onClick={() => setActiveTab("stage")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === "stage"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Tv className="w-3.5 h-3.5" /> Telão (Stage)
            </button>
            <button
              onClick={() => setActiveTab("remote")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === "remote"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Controle Remoto
            </button>
            <button
              onClick={() => setActiveTab("audience")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === "audience"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Plateia (Mobile)
            </button>
          </div>
        )}
      </div>

      {/* VIEW: PRESENTATION LIBRARY */}
      {activeTab === "library" && (
        <PresentationLibrary
          decks={decks}
          activeSession={activeSession}
          onSelectDeck={handleSelectDeck}
          onOpenCreateModal={() => handleOpenCreateWithMode("file")}
          onLoadDemo={handleLoadDemo}
          onDeleteDeck={handleDeleteDeck}
          onEndSession={handleEndActiveSession}
        />
      )}

      {/* VIEW: PRESENTATION DETAILS & PREPARATION */}
      {activeTab === "details" && selectedDeck && (
        <DeckPreparationView
          deck={selectedDeck}
          onBackToLibrary={() => setActiveTab("library")}
          onDeckUpdated={handleDeckUpdated}
          activeSession={activeSession}
          onSessionStarted={(session) => {
            setActiveSession(session);
          }}
          onSessionEnded={handleEndActiveSession}
        />
      )}

      {/* VIEW: EMBEDDED STAGE PREVIEW */}
      {activeTab === "stage" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Visualização integrada do telão para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            <a
              href={`/stage/${sessionCode}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir em Nova Janela
              Fullscreen
            </a>
          </div>
          <div className="rounded-2xl overflow-hidden border border-border relative aspect-video max-h-[600px] bg-black">
            <StageView sessionCode={sessionCode} />
          </div>
        </div>
      )}

      {/* VIEW: EMBEDDED REMOTE PREVIEW */}
      {activeTab === "remote" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Controle remoto mobile para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            {activeSession && (
              <a
                href={`/remote/${sessionCode}?token=${activeSession.hostToken}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Abrir Controle no
                Celular
              </a>
            )}
          </div>
          <div className="rounded-2xl overflow-hidden border border-border relative aspect-video max-h-[600px]">
            <RemoteControlView
              sessionCode={sessionCode}
              initialToken={activeSession?.hostToken}
            />
          </div>
        </div>
      )}

      {/* VIEW: EMBEDDED AUDIENCE PREVIEW */}
      {activeTab === "audience" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Visão do participante mobile para a sessão:{" "}
              <strong className="text-foreground font-mono">
                {sessionCode}
              </strong>
            </span>
            <a
              href={`/session/${sessionCode}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Abrir Tela do
              Participante
            </a>
          </div>
          <div className="rounded-2xl overflow-hidden border border-border">
            <AudienceView sessionCode={sessionCode} />
          </div>
        </div>
      )}

      {/* ASYNC BACKGROUND IMPORT JOBS PANEL */}
      <AsyncImportJobsPanel
        refreshSignal={jobsRefreshSignal}
        onDeckReady={(deck) => {
          setDecks((prev) =>
            prev.some((d) => d.id === deck.id)
              ? prev.map((d) => (d.id === deck.id ? deck : d))
              : [deck, ...prev],
          );
        }}
      />

      {/* MODAL: CREATE PRESENTATION */}
      <PresentationCreateModal
        isOpen={isCreateModalOpen}
        initialMode={createInitialMode}
        betaImportModes={betaImportModes}
        enabledFormats={enabledFormats}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={handleDeckCreated}
        onJobQueued={() => setJobsRefreshSignal((n) => n + 1)}
      />
    </div>
  );
}
