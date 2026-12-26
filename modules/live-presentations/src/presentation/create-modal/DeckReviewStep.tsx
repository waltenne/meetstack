import { useTranslation } from "react-i18next";
import { Button, Input } from "@meetstack/ui";
import {
  ArrowLeft,
  CheckCircle2,
  Layers,
  Upload,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { PresentationDeck } from "@meetstack/contracts";

interface DeckReviewStepProps {
  preparedDeck: PresentationDeck;
  editableTitle: string;
  onEditableTitleChange: (value: string) => void;
  onBack: () => void;
  onFallbackToPdf: () => void;
  onSaveAndFinish: () => void;
}

export function DeckReviewStep({
  preparedDeck,
  editableTitle,
  onEditableTitleChange,
  onBack,
  onFallbackToPdf,
  onSaveAndFinish,
}: DeckReviewStepProps) {
  const { t } = useTranslation(["presentations", "common"]);
  const contentSlides = preparedDeck.slides.filter((s) => !s.showAudienceQr);
  const isEmbedOnly =
    contentSlides.length <= 1 &&
    contentSlides.some((s) =>
      Boolean((s as { embedUrl?: string }).embedUrl),
    );

  return (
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
          onChange={(e) => onEditableTitleChange(e.target.value)}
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
            O material será projetado no telão diretamente do player oficial do
            Canva em alta definição. O apresentador dispõe de{" "}
            <strong>
              Laser virtual, Holofote, Cronômetro e Interações da plateia
            </strong>
            . A navegação de slides ocorre no player do Canva ou teclado no
            palco.
          </p>
          <div className="p-2.5 rounded-lg bg-background/50 border border-cyan-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <span className="text-[11px] text-foreground font-medium">
              Deseja controle sincronizado de avanço pelo celular do orador?
            </span>
            <Button
              type="button"
              size="sm"
              onClick={onFallbackToPdf}
              className="h-7 px-2.5 text-xs bg-teal text-white font-semibold hover:bg-teal/90 shrink-0"
            >
              Enviar como PDF
            </Button>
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
      {isEmbedOnly ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-amber-300">
              Quantidade de slides indisponível para este link
            </span>
            <Button
              type="button"
              size="sm"
              onClick={onFallbackToPdf}
              className="h-7 px-2.5 text-xs bg-teal text-white font-semibold hover:bg-teal/90"
            >
              Enviar PDF
            </Button>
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
      ) : (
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
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onBack}
            className="gap-1.5 text-xs font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar / Ajustar</span>
          </Button>

          {preparedDeck.source === "canva" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onFallbackToPdf}
              className="gap-1.5 text-xs font-semibold border-cyan-500/20 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar como PDF</span>
            </Button>
          )}
        </div>

        <Button
          type="button"
          onClick={onSaveAndFinish}
          className="gap-2 bg-teal text-white hover:bg-teal/90 text-xs font-semibold"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Salvar e Preparar Apresentação</span>
        </Button>
      </div>
    </div>
  );
}
