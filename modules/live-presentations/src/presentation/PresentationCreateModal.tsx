import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@meetstack/ui";
import { Layers, Link2, Upload, X } from "lucide-react";
import type { PresentationDeck } from "@meetstack/contracts";
import { detectSlidevProjectStructure } from "../domain/slidev.js";
import { presentationApi } from "./client.js";
import { FileImportTab } from "./create-modal/FileImportTab.js";
import { LinkImportTab } from "./create-modal/LinkImportTab.js";
import { SlidevImportTab } from "./create-modal/SlidevImportTab.js";
import { DeckReviewStep } from "./create-modal/DeckReviewStep.js";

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

  const detectedProvider: "google_slides" | "canva" | null = (() => {
    const url = linkUrl.trim().toLowerCase();
    if (url.includes("docs.google.com/presentation")) return "google_slides";
    if (url.includes("canva.com/design") || url.includes("canva.link"))
      return "canva";
    return null;
  })();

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

  const handleImportSlidev = async () => {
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
        err instanceof Error ? err.message : "Erro ao importar pacote Slidev",
      );
    } finally {
      setIsProcessingSlidev(false);
    }
  };

  const handleFallbackToPdf = () => {
    const preservedTitle = linkTitle.trim() || "Apresentação Importada";
    setFileTitle(preservedTitle);
    setMode("file");
    setLinkError(null);
    setEmbedBlocked(false);
  };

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
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-full max-w-xl sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-6">
        <DialogHeader className="pb-4 border-b border-border">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal/10 text-teal border border-teal/20">
                <Layers className="w-5 h-5" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                  {step === "input"
                    ? t("presentations:createNewTitle", "Nova Apresentação")
                    : t("presentations:reviewTitle", "Revisão da Apresentação")}
                </DialogTitle>
                <DialogDescription className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                  {step === "input"
                    ? t(
                        "presentations:createNewSubtitle",
                        "Escolha como deseja importar ou criar seu material",
                      )
                    : t(
                        "presentations:reviewSubtitle",
                        "Confira os detalhes e metadados antes de preparar a sessão",
                      )}
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={t("common:close", "Fechar")}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DialogHeader>

        {step === "input" && (
          <div className="space-y-6">
            <div
              className={`grid grid-cols-1 gap-2 p-1 rounded-xl bg-muted/50 border border-border ${
                betaImportModes && slidevEnabled
                  ? "sm:grid-cols-3"
                  : betaImportModes || slidevEnabled
                    ? "sm:grid-cols-2"
                    : ""
              }`}
            >
              <Button
                type="button"
                variant={mode === "file" ? "secondary" : "ghost"}
                onClick={() => {
                  setMode("file");
                  setFileError(null);
                }}
                className={`gap-2 py-2.5 px-3 text-xs font-semibold ${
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
              </Button>

              {betaImportModes && (
                <Button
                  type="button"
                  variant={mode === "link" ? "secondary" : "ghost"}
                  onClick={() => {
                    setMode("link");
                    setLinkError(null);
                  }}
                  className={`gap-2 py-2.5 px-3 text-xs font-semibold ${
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
                </Button>
              )}

              {slidevEnabled && (
                <Button
                  type="button"
                  variant={mode === "slidev" ? "secondary" : "ghost"}
                  onClick={() => {
                    setMode("slidev");
                    setSlidevError(null);
                  }}
                  className={`gap-2 py-2.5 px-3 text-xs font-semibold ${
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
                </Button>
              )}
            </div>

            {mode === "file" && (
              <FileImportTab
                fileTitle={fileTitle}
                onFileTitleChange={setFileTitle}
                selectedFile={selectedFile}
                onClearFile={() => setSelectedFile(null)}
                onFileSelect={handleFileSelect}
                fileInputRef={fileInputRef}
                isDragging={isDragging}
                onDraggingChange={setIsDragging}
                acceptAttribute={acceptAttribute}
                shortFormatsSummary={shortFormatsSummary}
                fileError={fileError}
                onClearError={() => setFileError(null)}
                isProcessingFile={isProcessingFile}
                onProcessFile={() => void handleProcessFile()}
              />
            )}

            {betaImportModes && mode === "link" && (
              <LinkImportTab
                linkTitle={linkTitle}
                onLinkTitleChange={setLinkTitle}
                linkUrl={linkUrl}
                onLinkUrlChange={(val) => {
                  setLinkUrl(val);
                  setLinkError(null);
                  setEmbedBlocked(false);
                }}
                detectedProvider={detectedProvider}
                linkError={linkError}
                embedBlocked={embedBlocked}
                isConnectingLink={isConnectingLink}
                onConnectLink={() => void handleConnectLink()}
                onFallbackToPdf={handleFallbackToPdf}
                onApplyExample={(url, title) => {
                  setLinkUrl(url);
                  setLinkTitle(title);
                  setLinkError(null);
                }}
              />
            )}

            {slidevEnabled && mode === "slidev" && (
              <SlidevImportTab
                slidevTitle={slidevTitle}
                onSlidevTitleChange={setSlidevTitle}
                slidevZipFile={slidevZipFile}
                onZipFileChange={(f) => {
                  setSlidevZipFile(f);
                  setSlidevError(null);
                  if (f && !slidevTitle.trim()) {
                    setSlidevTitle(
                      f.name.replace(/\.meetstack\.zip$|\.zip$/i, ""),
                    );
                  }
                }}
                slidevFolderDetection={slidevFolderDetection}
                onFolderDetected={(detection) => {
                  setSlidevFolderDetection(detection);
                  setSlidevError(null);
                }}
                slidevError={slidevError}
                isProcessingSlidev={isProcessingSlidev}
                onImportSlidev={() => void handleImportSlidev()}
              />
            )}
          </div>
        )}

        {step === "review" && preparedDeck && (
          <DeckReviewStep
            preparedDeck={preparedDeck}
            editableTitle={editableTitle}
            onEditableTitleChange={setEditableTitle}
            onBack={() => setStep("input")}
            onFallbackToPdf={handleFallbackToPdf}
            onSaveAndFinish={handleSaveAndFinish}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
