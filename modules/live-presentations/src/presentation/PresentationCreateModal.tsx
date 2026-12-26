import { useState, useRef, useEffect } from "react";
import { Input } from "@meetstack/ui";
import { useTranslation } from "react-i18next";
import {
  X,
  Upload,
  Link2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Layers,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { PresentationDeck } from "@meetstack/contracts";
import { detectSlidevProjectStructure } from "../domain/slidev.js";
import { presentationApi } from "./client.js";

interface PresentationCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (deck: PresentationDeck) => void;
  onJobQueued?: (jobId: string) => void;
  initialMode?: "file" | "link" | "slidev";
  /**
   * Enables experimental link imports. Slidev availability comes from the
   * effective module settings.
   */
  betaImportModes?: boolean;
  /**
   * Controls which file formats are enabled for upload. Defaults to all enabled.
   */
  enabledFormats?: {
    pdf: boolean;
    pptx: boolean;
    markdown: boolean;
  };
}

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MiB

export function PresentationCreateModal({
  isOpen,
  onClose,
  onCreated,
  onJobQueued,
  initialMode = "file",
  betaImportModes = true,
  enabledFormats = { pdf: true, pptx: true, markdown: true },
}: PresentationCreateModalProps) {
  const { t } = useTranslation(["presentations", "common"]);
  const [step, setStep] = useState<"input" | "review">("input");
  const [requestedMode, setMode] = useState(initialMode);
  const [slidevEnabled, setSlidevEnabled] = useState(false);
  const mode =
    (requestedMode === "link" && !betaImportModes) ||
    (requestedMode === "slidev" && !slidevEnabled)
      ? "file"
      : requestedMode;

  // Slidev import state
  const [slidevZipFile, setSlidevZipFile] = useState<File | null>(null);
  const [slidevTitle, setSlidevTitle] = useState("");
  const [slidevFolderDetection, setSlidevFolderDetection] = useState<ReturnType<
    typeof detectSlidevProjectStructure
  > | null>(null);
  const [isProcessingSlidev, setIsProcessingSlidev] = useState(false);
  const [slidevError, setSlidevError] = useState<string | null>(null);

  // File import state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState("");
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const useBackgroundImport = true;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Link import state
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [isConnectingLink, setIsConnectingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [embedBlocked, setEmbedBlocked] = useState(false);

  // Review stage state
  const [preparedDeck, setPreparedDeck] = useState<PresentationDeck | null>(
    null,
  );
  const [editableTitle, setEditableTitle] = useState("");

  // Sync mode if initialMode changes
  useEffect(() => {
    if (isOpen) {
      setStep("input");
      setMode(initialMode);
      setFileError(null);
      setLinkError(null);
      setEmbedBlocked(false);
    }
  }, [isOpen, initialMode, betaImportModes]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setSlidevEnabled(false);
    presentationApi
      .getSourceSettings()
      .then((settings) => {
        if (!cancelled) setSlidevEnabled(settings.sources.slidev.enabled);
      })
      .catch(() => {
        if (!cancelled) setSlidevEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Provider detection
  const detectedProvider: "google_slides" | "canva" | null = (() => {
    const url = linkUrl.trim().toLowerCase();
    if (url.includes("docs.google.com/presentation")) return "google_slides";
    if (url.includes("canva.com/design") || url.includes("canva.link"))
      return "canva";
    return null;
  })();

  // 1. Handlers for File Import
  const acceptParts: string[] = [];
  const shortFormatLabels: string[] = [];
  const fullFormatLabels: string[] = [];
  if (enabledFormats.pdf) {
    acceptParts.push(".pdf", "application/pdf");
    shortFormatLabels.push("PDF");
    fullFormatLabels.push("PDF (.pdf)");
  }
  if (enabledFormats.pptx) {
    acceptParts.push(
      ".pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    shortFormatLabels.push("PPTX");
    fullFormatLabels.push("PowerPoint (.pptx)");
  }
  if (enabledFormats.markdown) {
    acceptParts.push(".md", ".markdown", "text/markdown");
    shortFormatLabels.push("MD");
    fullFormatLabels.push("Markdown (.md)");
  }
  const acceptAttribute = acceptParts.join(",");
  const shortFormatsSummary = shortFormatLabels.join(" / ") || "PDF";
  const fullFormatsSummary = fullFormatLabels.join(", ") || "PDF (.pdf)";

  const handleFileSelect = (file: File) => {
    setFileError(null);
    const lowerName = file.name.toLowerCase();
    const isPdf = lowerName.endsWith(".pdf");
    const isPptx = lowerName.endsWith(".pptx");
    const isMarkdown =
      lowerName.endsWith(".md") || lowerName.endsWith(".markdown");
    const isSupported =
      (isPdf && enabledFormats.pdf) ||
      (isPptx && enabledFormats.pptx) ||
      (isMarkdown && enabledFormats.markdown);
    if (!isSupported) {
      setFileError(
        t(
          "presentations:errorInvalidFormat",
          `Formato não suportado ou desativado nas configurações. Formatos habilitados: ${fullFormatsSummary}.`,
        ),
      );
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError(
        t(
          "presentations:errorFileTooLarge",
          "O arquivo excede o limite máximo permitido de 15 MiB.",
        ),
      );
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    if (!fileTitle.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      setFileTitle(cleanName);
    }
  };

  const handleProcessFile = async () => {
    if (!selectedFile) return;
    setIsProcessingFile(true);
    setFileError(null);

    const titleToUse =
      fileTitle.trim() || selectedFile.name.replace(/\.[^/.]+$/, "");
    const lowerName = selectedFile.name.toLowerCase();
    const isAsyncEligible =
      useBackgroundImport &&
      Boolean(onJobQueued) &&
      (lowerName.endsWith(".pdf") || lowerName.endsWith(".pptx"));

    try {
      if (isAsyncEligible) {
        const queued = await presentationApi.importFileAsync(
          selectedFile,
          titleToUse,
        );
        onJobQueued?.(queued.jobId);
        setSelectedFile(null);
        setFileTitle("");
        onClose();
        return;
      }
      const result = await presentationApi.importFile(selectedFile, titleToUse);
      setPreparedDeck(result.deck);
      setEditableTitle(result.deck.title);
      setStep("review");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFileError(
        `${t("presentations:errorConversionFailed", "Falha no processamento")}: ${msg}`,
      );
    } finally {
      setIsProcessingFile(false);
    }
  };

  // 2. Handlers for Link Import
  const handleConnectLink = async () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      setLinkError(
        t("presentations:errorEmptyUrl", "Insira a URL da apresentação."),
      );
      return;
    }

    setIsConnectingLink(true);
    setLinkError(null);
    setEmbedBlocked(false);

    try {
      const result = await presentationApi.importExternal({
        url: trimmed,
        title: linkTitle.trim() || undefined,
        mode: "auto",
      });

      const finalTitle =
        linkTitle.trim() ||
        result.deck.title ||
        (trimmed.includes("canva")
          ? "Canva Deck Test"
          : "Apresentação Externa");

      const loadedDeck: PresentationDeck = {
        ...result.deck,
        title: finalTitle,
        updatedAt: new Date().toISOString(),
      };

      setPreparedDeck(loadedDeck);
      setEditableTitle(finalTitle);
      setStep("review");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setLinkError(msg);
      setEmbedBlocked(true);
    } finally {
      setIsConnectingLink(false);
    }
  };

  // Fallback to PDF preserving title
  const handleFallbackToPdf = () => {
    const preservedTitle = linkTitle.trim() || "Apresentação Importada";
    setFileTitle(preservedTitle);
    setMode("file");
    setLinkError(null);
    setEmbedBlocked(false);
  };

  // 4. Save and Finish
  const handleSaveAndFinish = () => {
    if (!preparedDeck) return;
    const finalDeck: PresentationDeck = {
      ...preparedDeck,
      title: editableTitle.trim() || preparedDeck.title,
      updatedAt: new Date().toISOString(),
    };
    onCreated(finalDeck);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-presentation-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-xl sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card border border-border p-4 sm:p-6 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal/10 text-teal border border-teal/20">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="create-presentation-title"
                className="text-base sm:text-lg font-bold text-foreground"
              >
                {step === "input"
                  ? t("presentations:createNewTitle", "Nova Apresentação")
                  : t("presentations:reviewTitle", "Revisão da Apresentação")}
              </h2>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                {step === "input"
                  ? t(
                      "presentations:createNewSubtitle",
                      "Escolha como deseja importar ou criar seu material",
                    )
                  : t(
                      "presentations:reviewSubtitle",
                      "Confira os detalhes e metadados antes de preparar a sessão",
                    )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label={t("common:close", "Fechar")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: INPUT MODES */}
        {step === "input" && (
          <div className="space-y-6">
            {/* Primary Mode Switcher */}
            <div
              className={`grid grid-cols-1 gap-2 p-1 rounded-xl bg-muted/50 border border-border ${
                betaImportModes && slidevEnabled
                  ? "sm:grid-cols-3"
                  : betaImportModes || slidevEnabled
                    ? "sm:grid-cols-2"
                    : ""
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setMode("file");
                  setFileError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  mode === "file"
                    ? "bg-background text-foreground shadow-sm border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Upload className="w-4 h-4 text-purple-400" />
                <span>
                  {t("presentations:tabUploadFile", "Enviar arquivo")}
                </span>
                <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted">
                  {shortFormatsSummary}
                </span>
              </button>

              {betaImportModes && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("link");
                    setLinkError(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                    mode === "link"
                      ? "bg-background text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Link2 className="w-4 h-4 text-cyan-400" />
                  <span>{t("presentations:tabPasteLink", "Colar link")}</span>
                  <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted">
                    Beta
                  </span>
                </button>
              )}

              {slidevEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("slidev");
                    setSlidevError(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                    mode === "slidev"
                      ? "bg-background text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Layers className="w-4 h-4 text-teal-400" />
                  <span>Slidev</span>
                  <span className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted">
                    Beta
                  </span>
                </button>
              )}
            </div>

            {/* TAB 1: FILE UPLOAD */}
            {mode === "file" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    {t(
                      "presentations:presentationTitleLabel",
                      "Título da Apresentação (Opcional)",
                    )}
                  </label>
                  <Input
                    type="text"
                    value={fileTitle}
                    onChange={(e) => setFileTitle(e.target.value)}
                    placeholder="Ex: Introdução ao MeetStack 2026"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                {/* Drag and Drop Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFileSelect(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                    isDragging
                      ? "border-teal bg-teal/5"
                      : selectedFile
                        ? "border-emerald-500/50 bg-emerald-500/5"
                        : "border-border hover:border-teal/50 hover:bg-muted/30"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={acceptAttribute}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileSelect(file);
                    }}
                  />

                  {selectedFile ? (
                    <div className="space-y-2">
                      <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-semibold text-foreground">
                        {selectedFile.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MiB ·{" "}
                        {selectedFile.name.endsWith(".pptx")
                          ? "PowerPoint PPTX"
                          : selectedFile.name.endsWith(".md") ||
                              selectedFile.name.endsWith(".markdown")
                            ? "Markdown"
                            : "Documento PDF"}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFile(null);
                        }}
                        className="text-[11px] text-red-400 hover:underline mt-1 inline-block"
                      >
                        {t("presentations:changeFile", "Trocar arquivo")}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="w-12 h-12 mx-auto rounded-full bg-purple-500/10 text-purple-400 flex items-center justify-center">
                        <Upload className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-semibold text-foreground">
                        Importação de Apresentação ({shortFormatsSummary})
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Formatos aceitos: {shortFormatsSummary} · Limite máximo:
                        15 MiB (até 50 slides) · Resiliência 100% Offline com
                        isolamento Bubblewrap
                      </p>
                    </div>
                  )}
                </div>

                {/* Error Banner with Retry */}
                {fileError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-2 flex-1">
                      <p>{fileError}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            setFileError(null);
                            fileInputRef.current?.click();
                          }}
                          className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-[11px] font-medium"
                        >
                          {t(
                            "presentations:selectAnotherFile",
                            "Trocar arquivo",
                          )}
                        </button>
                        {selectedFile && (
                          <button
                            type="button"
                            onClick={handleProcessFile}
                            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-foreground text-[11px] font-medium"
                          >
                            {t("common:retry", "Tentar novamente")}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Processing State Indicator */}
                {isProcessingFile && (
                  <div className="p-4 rounded-xl bg-teal/10 border border-teal/20 space-y-2 text-center">
                    <div className="flex items-center justify-center gap-2 text-teal text-xs font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {t(
                          "presentations:processingFileState",
                          "Processando documento em sandbox isolada...",
                        )}
                      </span>
                    </div>
                    {/* Indeterminate progress bar */}
                    <div className="w-full bg-teal/20 h-1.5 rounded-full overflow-hidden">
                      <div className="h-full bg-teal rounded-full animate-pulse w-3/4" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {t(
                        "presentations:processingSubtext",
                        "Convertendo páginas para alta resolução Full HD e garantindo resiliência offline.",
                      )}
                    </p>
                  </div>
                )}

                {/* Footer Submit Button */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={!selectedFile || isProcessingFile}
                    onClick={handleProcessFile}
                    className="px-4 py-2 rounded-xl bg-teal hover:opacity-90 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all"
                  >
                    {isProcessingFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Processando...</span>
                      </>
                    ) : (
                      <>
                        <span>{t("common:continue", "Continuar")}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: LINK IMPORT */}
            {betaImportModes && mode === "link" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-sm font-bold text-foreground">
                    Conectar Apresentação Externa
                  </h3>
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    {t(
                      "presentations:presentationTitleLabel",
                      "Título da Apresentação (Opcional)",
                    )}
                  </label>
                  <Input
                    type="text"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    placeholder="Ex: Pitch Deck 2026"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-foreground">
                      {t("presentations:linkUrlLabel", "Link da Apresentação")}
                    </label>
                    {detectedProvider && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                        {detectedProvider === "google_slides"
                          ? "Google Apresentações"
                          : "Canva"}
                      </span>
                    )}
                  </div>
                  <Input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      setLinkError(null);
                      setEmbedBlocked(false);
                    }}
                    placeholder="https://docs.google.com/presentation/d/... ou https://canva.link/..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground font-mono"
                  />
                </div>

                {/* Provider Quick Test / Helpers */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    Exemplos:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkUrl("https://canva.link/lvqol96sgc5ukmn");
                      setLinkTitle("Canva Deck Test");
                      setLinkError(null);
                    }}
                    className="px-2 py-1 rounded-md bg-muted hover:bg-muted/80 text-[11px] text-foreground font-medium transition-colors"
                  >
                    Testar Canva Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinkUrl(
                        "https://docs.google.com/presentation/d/1g4K9QWk7bXy7Z9/pub",
                      );
                      setLinkTitle("Google Slides Demo");
                      setLinkError(null);
                    }}
                    className="px-2 py-1 rounded-md bg-muted hover:bg-muted/80 text-[11px] text-foreground font-medium transition-colors"
                  >
                    Testar Google Slides
                  </button>
                </div>

                {/* Sharing Instructions based on detected provider */}
                {detectedProvider === "google_slides" && (
                  <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-200 text-xs space-y-1">
                    <p className="font-semibold text-blue-300">
                      Orientações de Compartilhamento (Google Slides):
                    </p>
                    <p className="text-[11px] text-blue-200/90 leading-relaxed">
                      Certifique-se de que o documento está com permissão de
                      acesso para <strong>"Qualquer pessoa com o link"</strong>{" "}
                      (como Leitor) ou use o menu{" "}
                      <em>Arquivo → Compartilhar → Publicar na Web</em>.
                    </p>
                  </div>
                )}

                {detectedProvider === "canva" && (
                  <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-200 text-xs space-y-1">
                    <p className="font-semibold text-cyan-300">
                      Orientações de Compartilhamento (Canva):
                    </p>
                    <p className="text-[11px] text-cyan-200/90 leading-relaxed">
                      No Canva, clique em <strong>Compartilhar</strong> e
                      selecione <strong>"Link de visualização pública"</strong>{" "}
                      ou ative a opção de incorporar (embed) pública.
                    </p>
                  </div>
                )}

                {/* Capability disclosure */}
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <ShieldCheck className="w-4 h-4 text-teal" />
                    <span>Matriz de Capacidades e Limitações</span>
                  </div>
                  <ul className="text-[11px] text-muted-foreground space-y-1 list-disc list-inside">
                    <li>
                      Overlays de palco ativos: Apontador Laser, Holofote,
                      Cronômetro e Reações da Plateia.
                    </li>
                    <li className="text-amber-400/90">
                      Navegação remota de slides indisponível (o controle de
                      slides é feito no player embutido no telão).
                    </li>
                    <li className="text-amber-400/90">
                      Dependência de rede: O telão precisa de conexão à internet
                      ativa no local do evento.
                    </li>
                  </ul>
                </div>

                {/* Error Banner with fallback to PDF option */}
                {linkError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <p>{linkError}</p>
                    </div>

                    {embedBlocked && (
                      <div className="pt-2 border-t border-red-500/20 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-red-200">
                          O provedor impediu a incorporação ou o link é privado?
                        </span>
                        <button
                          type="button"
                          onClick={handleFallbackToPdf}
                          className="px-3 py-1.5 rounded-lg bg-teal text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Enviar como PDF (100% Offline)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Submit Button */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={!linkUrl.trim() || isConnectingLink}
                    onClick={handleConnectLink}
                    className="px-4 py-2 rounded-xl bg-teal hover:opacity-90 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all"
                  >
                    {isConnectingLink ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Validando Link...</span>
                      </>
                    ) : (
                      <>
                        <span>Conectar e Carregar</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2B: SLIDEV IMPORT */}
            {slidevEnabled && mode === "slidev" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    {t(
                      "presentations:presentationTitleLabel",
                      "Título da Apresentação (Opcional)",
                    )}
                  </label>
                  <Input
                    type="text"
                    value={slidevTitle}
                    onChange={(e) => setSlidevTitle(e.target.value)}
                    placeholder="Ex: Do caos ao churrasco perfeito"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-border hover:border-teal/50 bg-muted/20 cursor-pointer transition-colors text-center">
                    <Upload className="w-5 h-5 text-teal-400 mb-1.5" />
                    <span className="text-xs font-semibold text-foreground">
                      Enviar Bundle ZIP
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-0.5">
                      .meetstack.zip ou .zip
                    </span>
                    <input
                      type="file"
                      accept=".zip"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setSlidevZipFile(f);
                        setSlidevError(null);
                        if (f && !slidevTitle.trim()) {
                          setSlidevTitle(
                            f.name.replace(/\.meetstack\.zip$|\.zip$/i, ""),
                          );
                        }
                      }}
                    />
                  </label>

                  <label className="flex flex-col items-center justify-center p-4 rounded-xl border border-dashed border-border hover:border-teal/50 bg-muted/20 cursor-pointer transition-colors text-center">
                    <Layers className="w-5 h-5 text-cyan-400 mb-1.5" />
                    <span className="text-xs font-semibold text-foreground">
                      Analisar Pasta do Projeto
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-0.5">
                      slides.md, components/, dist/
                    </span>
                    <input
                      type="file"
                      webkitdirectory=""
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        const paths = files.map(
                          (f) => f.webkitRelativePath || f.name,
                        );
                        setSlidevFolderDetection(
                          detectSlidevProjectStructure(paths),
                        );
                        setSlidevError(null);
                      }}
                    />
                  </label>
                </div>

                {slidevZipFile && (
                  <div className="p-3 rounded-xl bg-teal/10 border border-teal/30 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-teal-400" />
                      <span className="font-medium text-foreground">
                        {slidevZipFile.name}
                      </span>
                      <span className="text-muted-foreground">
                        ({(slidevZipFile.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    </div>
                  </div>
                )}

                {slidevFolderDetection && (
                  <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-1.5 text-xs">
                    <div className="font-semibold text-foreground">
                      Estrutura detectada: {slidevFolderDetection.kind}
                    </div>
                    <div className="text-muted-foreground">
                      Entry points:{" "}
                      {slidevFolderDetection.entryPoints.join(", ") || "nenhum"}{" "}
                      · Gerenciador: {slidevFolderDetection.packageManager}
                    </div>
                    {slidevFolderDetection.kind === "source_project" && (
                      <div className="text-amber-400 text-[11px] pt-1">
                        Compilação automática de código-fonte no servidor está
                        desabilitada por segurança. Prepare o bundle localmente
                        com:{" "}
                        <code className="bg-background px-1.5 py-0.5 rounded">
                          pnpm slidev:pack --project &lt;pasta&gt; --output
                          presentation.meetstack.zip
                        </code>
                      </div>
                    )}
                    {slidevFolderDetection.kind === "compiled_bundle" &&
                      !slidevFolderDetection.hasBridge && (
                        <div className="text-amber-400 text-[11px] pt-1">
                          Build estático sem Navigation Bridge: o controle
                          remoto completo de etapas não estará disponível.
                        </div>
                      )}
                  </div>
                )}

                {slidevError && (
                  <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-xs text-destructive flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{slidevError}</span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={!slidevZipFile || isProcessingSlidev}
                    onClick={async () => {
                      if (!slidevZipFile) return;
                      setIsProcessingSlidev(true);
                      setSlidevError(null);
                      try {
                        const result = await presentationApi.importSlidevBundle(
                          slidevZipFile,
                          slidevTitle.trim() || undefined,
                        );
                        setPreparedDeck(result.deck);
                        setEditableTitle(result.deck.title);
                        setStep("review");
                      } catch (err) {
                        setSlidevError(
                          err instanceof Error
                            ? err.message
                            : "Erro ao importar pacote Slidev",
                        );
                      } finally {
                        setIsProcessingSlidev(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal text-white text-xs font-semibold hover:bg-teal/90 disabled:opacity-50 transition-colors"
                  >
                    {isProcessingSlidev ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>Importar Slidev</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: REVIEW BEFORE SAVING */}
        {step === "review" && preparedDeck && (
          <div className="space-y-5">
            {/* Editable Title */}
            <div>
              <label className="block text-xs font-medium text-foreground mb-1.5">
                {t(
                  "presentations:editTitleLabel",
                  "Título da Apresentação (editável)",
                )}
              </label>
              <Input
                type="text"
                value={editableTitle}
                onChange={(e) => setEditableTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground"
              />
            </div>

            {/* Deck Capabilities & Specs */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-0.5">
                  Origem
                </span>
                <span className="text-xs font-semibold text-foreground capitalize">
                  {preparedDeck.source}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-0.5">
                  Total de Slides
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {preparedDeck.slides.length} slides
                </span>
              </div>

              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-0.5">
                  Resiliência
                </span>
                <span className="text-xs font-semibold flex items-center gap-1 text-emerald-400">
                  {preparedDeck.source === "google_slides" ||
                  preparedDeck.source === "canva" ? (
                    <>
                      <Wifi className="w-3 h-3 text-cyan-400" />
                      <span className="text-cyan-400">Requer Web</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" />
                      <span>100% Offline</span>
                    </>
                  )}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-0.5">
                  Controle Remoto
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {preparedDeck.source === "google_slides" ||
                  preparedDeck.source === "canva"
                    ? "Laser / Timer"
                    : "Completo"}
                </span>
              </div>
            </div>

            {/* Origin Integration Explanation */}
            {preparedDeck.source === "canva" && (
              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-xs space-y-2">
                <div className="flex items-center gap-2 text-cyan-300 font-bold">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <span>Incorporação via Player do Canva (Embed Oficial)</span>
                </div>
                <p className="text-[11px] text-cyan-200/90 leading-relaxed">
                  O material será projetado no telão diretamente do player
                  oficial do Canva em alta definição. O apresentador dispõe de{" "}
                  <strong>
                    Laser virtual, Holofote, Cronômetro e Interações da plateia
                  </strong>
                  . A navegação de slides ocorre no player do Canva ou teclado
                  no palco.
                </p>
                <div className="p-2.5 rounded-lg bg-background/50 border border-cyan-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <span className="text-[11px] text-foreground font-medium">
                    Deseja controle sincronizado de avanço pelo celular do
                    orador?
                  </span>
                  <button
                    type="button"
                    onClick={handleFallbackToPdf}
                    className="px-2.5 py-1 text-xs rounded-lg bg-teal text-white font-semibold hover:opacity-90 shrink-0 transition-all"
                  >
                    Enviar como PDF
                  </button>
                </div>
              </div>
            )}

            {preparedDeck.source === "google_slides" && (
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs space-y-2">
                <div className="flex items-center gap-2 text-blue-300 font-bold">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <span>Google Apresentações</span>
                </div>
                <p className="text-[11px] text-blue-200/90 leading-relaxed">
                  {preparedDeck.slides.length > 2
                    ? "Os slides individuais foram extraídos com sucesso em alta definição. Você terá navegação 100% sincronizada (Anterior / Próximo) no celular do orador, projeção no telão e acompanhamento no celular da plateia, inclusive em modo offline."
                    : "Apresentação conectada via incorporação segura do Google Slides. O orador opera laser virtual e interações da plateia."}
                </p>
              </div>
            )}

            {/* Slide Preview / Thumbnails */}
            {(() => {
              const contentSlides = preparedDeck.slides.filter(
                (s) => !s.showAudienceQr,
              );
              const isEmbedOnly =
                contentSlides.length <= 1 &&
                contentSlides.some((s) => Boolean((s as any).embedUrl));

              if (isEmbedOnly) {
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-amber-300">
                        Quantidade de slides indisponível para este link
                      </span>
                      <button
                        type="button"
                        onClick={handleFallbackToPdf}
                        className="px-2.5 py-1 rounded-lg bg-teal text-white font-semibold hover:opacity-90 transition-all"
                      >
                        Enviar PDF
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/30 border border-border text-xs space-y-1">
                      <div className="font-semibold text-foreground">
                        Prévia da apresentação
                      </div>
                      <div className="text-muted-foreground truncate">
                        {preparedDeck.title}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-2">
                  <span className="text-xs font-medium text-foreground">
                    Pré-visualização dos Slides ({contentSlides.length}):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-2 rounded-xl bg-muted/20 border border-border">
                    {contentSlides.map((slide, idx) => (
                      <div
                        key={slide.id || idx}
                        className="p-2.5 rounded-lg bg-card border border-border text-left space-y-1 relative"
                      >
                        <span className="text-[10px] font-mono text-muted-foreground block">
                          #{idx + 1}
                        </span>
                        <p className="text-xs font-medium text-foreground truncate">
                          {slide.title || `Slide ${idx + 1}`}
                        </p>
                        {slide.imageUrl && (
                          <div className="aspect-video bg-muted rounded overflow-hidden mt-1 border border-border/50">
                            <img
                              src={slide.imageUrl}
                              alt={slide.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep("input")}
                  className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar / Ajustar</span>
                </button>

                {preparedDeck.source === "canva" && (
                  <button
                    type="button"
                    onClick={handleFallbackToPdf}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar como PDF</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveAndFinish}
                className="px-4 py-2 rounded-xl bg-teal hover:opacity-90 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Salvar e Preparar Apresentação</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
