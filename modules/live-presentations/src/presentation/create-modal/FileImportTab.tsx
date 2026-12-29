import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@meetstack/ui";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Upload,
} from "lucide-react";

interface FileImportTabProps {
  fileTitle: string;
  onFileTitleChange: (value: string) => void;
  selectedFile: File | null;
  onClearFile: () => void;
  onFileSelect: (file: File) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isDragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  acceptAttribute: string;
  shortFormatsSummary: string;
  fileError: string | null;
  onClearError: () => void;
  isProcessingFile: boolean;
  onProcessFile: () => void;
}

export function FileImportTab({
  fileTitle,
  onFileTitleChange,
  selectedFile,
  onClearFile,
  onFileSelect,
  fileInputRef,
  isDragging,
  onDraggingChange,
  acceptAttribute,
  shortFormatsSummary,
  fileError,
  onClearError,
  isProcessingFile,
  onProcessFile,
}: FileImportTabProps) {
  const { t } = useTranslation(["presentations", "common"]);

  return (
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
          onChange={(e) => onFileTitleChange(e.target.value)}
          placeholder="Ex: Introdução ao MeetStack 2026"
          className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground"
        />
      </div>

      {/* Drag and Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          onDraggingChange(true);
        }}
        onDragLeave={() => onDraggingChange(false)}
        onDrop={(e) => {
          e.preventDefault();
          onDraggingChange(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onFileSelect(file);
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
            if (file) onFileSelect(file);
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
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onClearFile();
              }}
              className="h-auto p-0 text-[11px] text-red-400"
            >
              {t("presentations:changeFile", "Trocar arquivo")}
            </Button>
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
              Formatos aceitos: {shortFormatsSummary} · Limite máximo: 15 MiB
              (até 50 slides) · Resiliência 100% Offline com isolamento
              Bubblewrap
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
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClearFile();
                  onClearError();
                  fileInputRef.current?.click();
                }}
                className="h-7 px-2.5 text-[11px] border-red-500/30 bg-red-500/20 text-red-200 hover:bg-red-500/30"
              >
                {t("presentations:selectAnotherFile", "Trocar arquivo")}
              </Button>
              {selectedFile && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onProcessFile}
                  className="h-7 px-2.5 text-[11px]"
                >
                  {t("common:retry", "Tentar novamente")}
                </Button>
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
        <Button
          type="button"
          disabled={!selectedFile || isProcessingFile}
          onClick={onProcessFile}
          className="gap-2 bg-teal text-white hover:bg-teal/90 text-xs font-semibold"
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
        </Button>
      </div>
    </div>
  );
}
