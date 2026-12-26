import { useTranslation } from "react-i18next";
import { Button, Input } from "@meetstack/ui";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Layers,
  Loader2,
  Upload,
} from "lucide-react";
import { detectSlidevProjectStructure } from "../../domain/slidev.js";

interface SlidevImportTabProps {
  slidevTitle: string;
  onSlidevTitleChange: (value: string) => void;
  slidevZipFile: File | null;
  onZipFileChange: (file: File | null) => void;
  slidevFolderDetection: ReturnType<typeof detectSlidevProjectStructure> | null;
  onFolderDetected: (
    detection: ReturnType<typeof detectSlidevProjectStructure>,
  ) => void;
  slidevError: string | null;
  isProcessingSlidev: boolean;
  onImportSlidev: () => void;
}

export function SlidevImportTab({
  slidevTitle,
  onSlidevTitleChange,
  slidevZipFile,
  onZipFileChange,
  slidevFolderDetection,
  onFolderDetected,
  slidevError,
  isProcessingSlidev,
  onImportSlidev,
}: SlidevImportTabProps) {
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
          value={slidevTitle}
          onChange={(e) => onSlidevTitleChange(e.target.value)}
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
              onZipFileChange(f);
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
              const paths = files.map((f) => f.webkitRelativePath || f.name);
              onFolderDetected(detectSlidevProjectStructure(paths));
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
            {slidevFolderDetection.entryPoints.join(", ") || "nenhum"} ·
            Gerenciador: {slidevFolderDetection.packageManager}
          </div>
          {slidevFolderDetection.kind === "source_project" && (
            <div className="text-amber-400 text-[11px] pt-1">
              Compilação automática de código-fonte no servidor está
              desabilitada por segurança. Prepare o bundle localmente com:{" "}
              <code className="bg-background px-1.5 py-0.5 rounded">
                pnpm slidev:pack --project &lt;pasta&gt; --output
                presentation.meetstack.zip
              </code>
            </div>
          )}
          {slidevFolderDetection.kind === "compiled_bundle" &&
            !slidevFolderDetection.hasBridge && (
              <div className="text-amber-400 text-[11px] pt-1">
                Build estático sem Navigation Bridge: o controle remoto completo
                de etapas não estará disponível.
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
        <Button
          type="button"
          disabled={!slidevZipFile || isProcessingSlidev}
          onClick={onImportSlidev}
          className="gap-2 bg-teal text-white hover:bg-teal/90 text-xs font-semibold"
        >
          {isProcessingSlidev ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowRight className="w-4 h-4" />
          )}
          <span>Importar Slidev</span>
        </Button>
      </div>
    </div>
  );
}
