import { useTranslation } from "react-i18next";
import { Button, Input } from "@meetstack/ui";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";

interface LinkImportTabProps {
  linkTitle: string;
  onLinkTitleChange: (value: string) => void;
  linkUrl: string;
  onLinkUrlChange: (value: string) => void;
  detectedProvider: "google_slides" | "canva" | null;
  linkError: string | null;
  embedBlocked: boolean;
  isConnectingLink: boolean;
  onConnectLink: () => void;
  onFallbackToPdf: () => void;
  onApplyExample: (url: string, title: string) => void;
}

export function LinkImportTab({
  linkTitle,
  onLinkTitleChange,
  linkUrl,
  onLinkUrlChange,
  detectedProvider,
  linkError,
  embedBlocked,
  isConnectingLink,
  onConnectLink,
  onFallbackToPdf,
  onApplyExample,
}: LinkImportTabProps) {
  const { t } = useTranslation(["presentations", "common"]);

  return (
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
          onChange={(e) => onLinkTitleChange(e.target.value)}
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
          onChange={(e) => onLinkUrlChange(e.target.value)}
          placeholder="https://docs.google.com/presentation/d/... ou https://canva.link/..."
          className="w-full px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal text-foreground placeholder:text-muted-foreground font-mono"
        />
      </div>

      {/* Provider Quick Test / Helpers */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground">Exemplos:</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            onApplyExample(
              "https://canva.link/lvqol96sgc5ukmn",
              "Canva Deck Test",
            )
          }
          className="h-6 px-2 text-[11px]"
        >
          Testar Canva Link
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            onApplyExample(
              "https://docs.google.com/presentation/d/1g4K9QWk7bXy7Z9/pub",
              "Google Slides Demo",
            )
          }
          className="h-6 px-2 text-[11px]"
        >
          Testar Google Slides
        </Button>
      </div>

      {/* Sharing Instructions based on detected provider */}
      {detectedProvider === "google_slides" && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-200 text-xs space-y-1">
          <p className="font-semibold text-blue-300">
            Orientações de Compartilhamento (Google Slides):
          </p>
          <p className="text-[11px] text-blue-200/90 leading-relaxed">
            Certifique-se de que o documento está com permissão de acesso para{" "}
            <strong>"Qualquer pessoa com o link"</strong> (como Leitor) ou use o
            menu <em>Arquivo → Compartilhar → Publicar na Web</em>.
          </p>
        </div>
      )}

      {detectedProvider === "canva" && (
        <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-200 text-xs space-y-1">
          <p className="font-semibold text-cyan-300">
            Orientações de Compartilhamento (Canva):
          </p>
          <p className="text-[11px] text-cyan-200/90 leading-relaxed">
            No Canva, clique em <strong>Compartilhar</strong> e selecione{" "}
            <strong>"Link de visualização pública"</strong> ou ative a opção de
            incorporar (embed) pública.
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
            Overlays de palco ativos: Apontador Laser, Holofote, Cronômetro e
            Reações da Plateia.
          </li>
          <li className="text-amber-400/90">
            Navegação remota de slides indisponível (o controle de slides é
            feito no player embutido no telão).
          </li>
          <li className="text-amber-400/90">
            Dependência de rede: O telão precisa de conexão à internet ativa no
            local do evento.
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
              <Button
                type="button"
                size="sm"
                onClick={onFallbackToPdf}
                className="h-7 gap-1.5 bg-teal text-white text-xs font-semibold hover:bg-teal/90"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Enviar como PDF (100% Offline)</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Footer Submit Button */}
      <div className="flex justify-end pt-2">
        <Button
          type="button"
          disabled={!linkUrl.trim() || isConnectingLink}
          onClick={onConnectLink}
          className="gap-2 bg-teal text-white hover:bg-teal/90 text-xs font-semibold"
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
        </Button>
      </div>
    </div>
  );
}
