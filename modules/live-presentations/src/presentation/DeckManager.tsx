import { studioFetch } from "@meetstack/ui";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Play,
  Tv,
  Smartphone,
  Sparkles,
  FileText,
  Clock,
  Layers,
  CheckCircle2,
  ExternalLink,
  Square,
  Image as ImageIcon,
  Upload,
} from "lucide-react";
import type {
  PresentationDeck,
  SlideContent,
  SlideVisualType,
} from "@meetstack/contracts";
import { DEMO_PRESENTATION_DECK } from "./demo-deck.js";
import {
  presentationApi,
  type CreatePresentationSessionResult,
} from "./client.js";

interface DeckManagerProps {
  onSessionStarted?: (session: CreatePresentationSessionResult) => void;
}

export function DeckManager({ onSessionStarted }: DeckManagerProps) {
  const { t } = useTranslation(["presentations", "common"]);
  const [deck, setDeck] = useState<PresentationDeck>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("meetstack_saved_deck");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // ignore error
        }
      }
    }
    return DEMO_PRESENTATION_DECK;
  });

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [activeSession, setActiveSession] =
    useState<CreatePresentationSessionResult | null>(() => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("meetstack_active_session");
        if (saved) {
          try {
            return JSON.parse(saved);
          } catch {
            // ignore
          }
        }
      }
      return null;
    });

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("meetstack_saved_deck", JSON.stringify(deck));
    }
  }, [deck]);

  const currentSlide: SlideContent | undefined = deck.slides[activeSlideIndex];

  const handleUpdateCurrentSlide = (
    field: keyof SlideContent,
    value: unknown,
  ) => {
    if (!currentSlide) return;
    const updatedSlides = [...deck.slides];
    updatedSlides[activeSlideIndex] = {
      ...currentSlide,
      [field]: value,
    };
    setDeck({
      ...deck,
      slides: updatedSlides,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      alert("O arquivo excede o limite máximo de 15 MiB.");
      return;
    }

    if (activeSession) {
      try {
        const uploadUrl = `/api/storage/upload?tool=live-presentations&sessionCode=${encodeURIComponent(
          activeSession.code,
        )}&filename=${encodeURIComponent(file.name)}`;
        const res = await studioFetch(uploadUrl, {
          method: "POST",
          headers: {
            "Content-Type": file.type || "image/png",
            Authorization: `Bearer ${activeSession.hostToken}`,
          },
          body: file,
        });

        if (!res.ok) {
          throw new Error(`Upload HTTP ${res.status}`);
        }

        const data = await res.json();
        handleUpdateCurrentSlide("imageUrl", data.url);
        handleUpdateCurrentSlide("imageFileId", data.id);
        setStatusMessage(
          `Imagem enviada ao RustFS com sucesso (${file.name})!`,
        );
      } catch (err) {
        console.warn(
          "Falha no upload para RustFS; usando fallback local:",
          err,
        );
        const reader = new FileReader();
        reader.onload = () => {
          handleUpdateCurrentSlide("imageUrl", reader.result as string);
          setStatusMessage(`Imagem salva em cache local (${file.name})!`);
        };
        reader.readAsDataURL(file);
      }
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        handleUpdateCurrentSlide("imageUrl", reader.result as string);
        setStatusMessage(`Imagem salva em rascunho local (${file.name})!`);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddSlide = () => {
    const newSlide: SlideContent = {
      id: `slide-${Date.now()}`,
      order: deck.slides.length,
      title: `Slide ${deck.slides.length + 1}`,
      content: "### Novo Slide\n\n- Ponto 1\n- Ponto 2",
      notes: "Anotações do orador para este slide...",
      visualType: "markdown",
      durationSeconds: 90,
      steps: [
        { id: `step-${Date.now()}-1`, order: 0, content: "Ponto 1" },
        { id: `step-${Date.now()}-2`, order: 1, content: "Ponto 2" },
      ],
    };
    const updated = [...deck.slides, newSlide];
    setDeck({ ...deck, slides: updated, updatedAt: new Date().toISOString() });
    setActiveSlideIndex(updated.length - 1);
  };

  const handleRemoveSlide = (index: number) => {
    if (deck.slides.length <= 1) {
      alert("A apresentação deve ter pelo menos 1 slide.");
      return;
    }
    const updated = deck.slides
      .filter((_, i) => i !== index)
      .map((s, i) => ({ ...s, order: i }));
    setDeck({ ...deck, slides: updated, updatedAt: new Date().toISOString() });
    if (activeSlideIndex >= updated.length) {
      setActiveSlideIndex(updated.length - 1);
    }
  };

  const handleMoveSlide = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= deck.slides.length) return;
    const updated = [...deck.slides];
    const temp = updated[index];
    const targetItem = updated[target];
    if (!temp || !targetItem) return;
    updated[index] = targetItem;
    updated[target] = temp;
    const reordered = updated.map((s, i) => ({ ...s, order: i }));
    setDeck({
      ...deck,
      slides: reordered,
      updatedAt: new Date().toISOString(),
    });
    setActiveSlideIndex(target);
  };

  const handleLoadDemo = () => {
    setDeck(DEMO_PRESENTATION_DECK);
    setActiveSlideIndex(0);
    setStatusMessage("Apresentação demo carregada!");
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleStartSession = async () => {
    setIsStarting(true);
    setStatusMessage(null);
    try {
      const result = await presentationApi.createSession(deck);
      setActiveSession(result);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          "meetstack_active_session",
          JSON.stringify(result),
        );
        localStorage.setItem(
          `meetstack_stage_cache_${result.code}`,
          JSON.stringify(deck),
        );
        localStorage.setItem(
          `meetstack_host_token_${result.code}`,
          result.hostToken,
        );
      }
      onSessionStarted?.(result);
      setStatusMessage(`Sessão ${result.code} iniciada com sucesso!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Erro ao iniciar sessão: ${msg}`);
    } finally {
      setIsStarting(false);
    }
  };

  const handleEndSession = async () => {
    if (!activeSession) return;
    try {
      await presentationApi.finishSession(
        activeSession.code,
        activeSession.hostToken,
      );
    } catch {
      // offline cleanup
    }
    setActiveSession(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("meetstack_active_session");
    }
    setStatusMessage("Sessão finalizada.");
    setTimeout(() => setStatusMessage(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Session Active Banner */}
      {activeSession && (
        <div className="p-4 rounded-xl bg-teal/10 border border-teal/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="font-semibold text-foreground text-sm">
                {t(
                  "presentations:activeSessionBanner",
                  "Sessão ao Vivo Ativa:",
                )}{" "}
                <span className="font-mono text-teal">
                  {activeSession.code}
                </span>
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("presentations:speakerTokenTitle", "Token do Orador")}:{" "}
              <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-[11px]">
                {activeSession.hostToken}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/stage/${activeSession.code}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Tv className="w-3.5 h-3.5" />{" "}
              {t("presentations:openStage", "Abrir Telão (Stage)")}
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>

            <a
              href={`/remote/${activeSession.code}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />{" "}
              {t("presentations:openRemote", "Controle Remoto")}
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>

            <button
              onClick={handleEndSession}
              className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />{" "}
              {t("common:close", "Encerrar Sessão")}
            </button>
          </div>
        </div>
      )}

      {/* Notifications */}
      {statusMessage && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            {t("presentations:title", "Live Presentations")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              "presentations:subtitle",
              "Crie e edite os slides, notas de orador e tempos estimados.",
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleLoadDemo}
            className="px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground border border-border text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />{" "}
            {t("presentations:loadDemoButton", "Carregar Demo MeetStack")}
          </button>

          <button
            onClick={handleStartSession}
            disabled={isStarting}
            className="px-4 py-1.5 rounded-lg bg-teal hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>
              {isStarting
                ? t("common:loading", "Iniciando...")
                : t(
                    "presentations:startSessionButton",
                    "Iniciar Sessão ao Vivo",
                  )}
            </span>
          </button>
        </div>
      </div>

      {/* Deck Metadata */}
      <div className="p-4 rounded-xl bg-card border border-border space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Título da Apresentação
            </label>
            <input
              type="text"
              value={deck.title}
              onChange={(e) => setDeck({ ...deck, title: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Palestrante / Autor
            </label>
            <input
              type="text"
              value={deck.author || ""}
              onChange={(e) => setDeck({ ...deck, author: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Slides Editor Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Slides Thumbnails List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Slides ({deck.slides.length})
            </span>
            <button
              onClick={handleAddSlide}
              className="px-2 py-1 rounded bg-muted hover:bg-muted/80 text-foreground text-xs flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" /> Adicionar
            </button>
          </div>

          <div className="space-y-2 max-h-[550px] overflow-y-auto pr-1">
            {deck.slides.map((slide, idx) => (
              <div
                key={slide.id}
                onClick={() => setActiveSlideIndex(idx)}
                className={`p-3 rounded-lg border transition-all cursor-pointer ${
                  activeSlideIndex === idx
                    ? "bg-teal/10 border-teal text-foreground shadow-sm"
                    : "bg-card border-border hover:border-border/80 text-muted-foreground"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded bg-muted/60 text-[10px] font-mono flex items-center justify-center font-bold text-foreground shrink-0">
                      {idx + 1}
                    </span>
                    <h4 className="text-xs font-medium truncate text-foreground">
                      {slide.title}
                    </h4>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => handleMoveSlide(idx, "up")}
                      disabled={idx === 0}
                      className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30"
                      title="Mover para cima"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleMoveSlide(idx, "down")}
                      disabled={idx === deck.slides.length - 1}
                      className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30"
                      title="Mover para baixo"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => handleRemoveSlide(idx)}
                      className="p-1 hover:bg-red-500/20 hover:text-red-400 rounded text-muted-foreground"
                      title="Remover slide"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {slide.durationSeconds || 60}s
                  </span>
                  <span className="capitalize">{slide.visualType}</span>
                  {slide.steps && slide.steps.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3" /> {slide.steps.length} passos
                    </span>
                  )}
                  {slide.imageUrl && (
                    <span className="flex items-center gap-1 text-blue-400 font-medium">
                      <ImageIcon className="w-3 h-3" /> Imagem
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Slide Detail Editor */}
        {currentSlide ? (
          <div className="lg:col-span-2 p-5 rounded-xl bg-card border border-border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-blue-500/20 text-blue-400 text-xs font-mono font-bold flex items-center justify-center">
                  #{activeSlideIndex + 1}
                </span>
                <span className="text-sm font-semibold text-foreground">
                  Editar Slide
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">
                  Tipo Visual:
                </label>
                <select
                  value={currentSlide.visualType}
                  onChange={(e) =>
                    handleUpdateCurrentSlide(
                      "visualType",
                      e.target.value as SlideVisualType,
                    )
                  }
                  className="px-2 py-1 rounded bg-background border border-border text-xs text-foreground"
                >
                  <option value="markdown">Markdown</option>
                  <option value="code">Código</option>
                  <option value="quote">Citação</option>
                  <option value="split">Dividido</option>
                  <option value="image">Imagem</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Título do Slide
                </label>
                <input
                  type="text"
                  value={currentSlide.title}
                  onChange={(e) =>
                    handleUpdateCurrentSlide("title", e.target.value)
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Tempo Alvo (segundos)
                </label>
                <input
                  type="number"
                  min="10"
                  step="5"
                  value={currentSlide.durationSeconds || 60}
                  onChange={(e) =>
                    handleUpdateCurrentSlide(
                      "durationSeconds",
                      parseInt(e.target.value, 10) || 60,
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Slide Media & Image Upload (RustFS / S3) */}
            <div className="p-3.5 rounded-lg bg-blue-500/5 border border-blue-500/20 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                  <label className="text-xs font-semibold text-blue-300">
                    Imagem do Slide (Armazenada no RustFS / S3)
                  </label>
                </div>
                {currentSlide.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      handleUpdateCurrentSlide("imageUrl", undefined);
                      handleUpdateCurrentSlide("imageFileId", undefined);
                    }}
                    className="text-[11px] text-red-400 hover:text-red-300 hover:underline"
                  >
                    Remover imagem
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="text"
                  value={currentSlide.imageUrl || ""}
                  onChange={(e) =>
                    handleUpdateCurrentSlide("imageUrl", e.target.value)
                  }
                  placeholder="URL da imagem (ex: /api/storage/files/:id ou https://...)"
                  className="w-full text-xs px-3 py-1.5 rounded-lg bg-background border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
                />

                <label className="shrink-0 px-3 py-1.5 rounded-lg bg-teal hover:opacity-90 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Enviar Arquivo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleUploadImage}
                  />
                </label>
              </div>

              {currentSlide.imageUrl && (
                <div className="mt-2 flex items-center gap-3 p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <img
                    src={currentSlide.imageUrl}
                    alt={currentSlide.title}
                    className="w-16 h-12 object-contain rounded bg-slate-900 border border-slate-800"
                  />
                  <div className="text-[11px] text-slate-300 truncate">
                    <span className="font-semibold block text-slate-200">
                      Pré-visualização
                    </span>
                    <span className="text-muted-foreground truncate block">
                      {currentSlide.imageUrl}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Markdown Content */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Conteúdo do Telão (Suporta Markdown & Listas)
              </label>
              <textarea
                rows={6}
                value={currentSlide.content}
                onChange={(e) =>
                  handleUpdateCurrentSlide("content", e.target.value)
                }
                placeholder="Insira o texto projetado no telão..."
                className="w-full font-mono text-xs p-3 rounded-lg bg-background border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Speaker Notes */}
            <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 space-y-2">
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                <label className="text-xs font-semibold text-amber-300">
                  Notas do Orador (Teleprompter Privado — Nunca Exposto à
                  Plateia)
                </label>
              </div>
              <textarea
                rows={3}
                value={currentSlide.notes || ""}
                onChange={(e) =>
                  handleUpdateCurrentSlide("notes", e.target.value)
                }
                placeholder="Insira suas dicas, tópicos de oratória e lembretes para este slide..."
                className="w-full text-xs p-2.5 rounded-md bg-background border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 p-12 text-center text-muted-foreground rounded-xl bg-card border border-border">
            Selecione ou adicione um slide para começar.
          </div>
        )}
      </div>
    </div>
  );
}
