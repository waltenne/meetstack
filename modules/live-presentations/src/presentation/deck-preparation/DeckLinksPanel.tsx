import type { FormEvent } from "react";
import { Badge, Button, Input } from "@meetstack/ui";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from "lucide-react";
import type { PresentationLink } from "@meetstack/contracts";
import { toSafeUrl } from "../safe-url.js";

interface DeckLinksPanelProps {
  deckLinks: PresentationLink[];
  newLinkTitle: string;
  onNewLinkTitleChange: (value: string) => void;
  newLinkUrl: string;
  onNewLinkUrlChange: (value: string) => void;
  newLinkReleased: boolean;
  onNewLinkReleasedChange: (value: boolean) => void;
  linkError: string | null;
  onAddLink: (e: FormEvent) => void;
  onToggleLinkReleased: (linkId: string) => void;
  onMoveLink: (index: number, direction: -1 | 1) => void;
  onRemoveLink: (linkId: string) => void;
  onPreviewAudience: () => void;
}

const LINK_PRESETS = [
  { label: "LinkedIn", url: "https://linkedin.com/in/" },
  { label: "GitHub", url: "https://github.com/" },
  { label: "Instagram", url: "https://instagram.com/" },
  { label: "Slides / Material", url: "https://" },
];

export function DeckLinksPanel({
  deckLinks,
  newLinkTitle,
  onNewLinkTitleChange,
  newLinkUrl,
  onNewLinkUrlChange,
  newLinkReleased,
  onNewLinkReleasedChange,
  linkError,
  onAddLink,
  onToggleLinkReleased,
  onMoveLink,
  onRemoveLink,
  onPreviewAudience,
}: DeckLinksPanelProps) {
  return (
    <div className="space-y-4 text-xs" data-testid="presentation-links-panel">
      <div className="space-y-1">
        <h3 className="font-semibold text-foreground">
          Links do Palestrante (estilo Linktree)
        </h3>
        <p className="text-[11px] text-muted-foreground">
          Adicione redes sociais, repositórios, formulários ou materiais para a
          plateia acessar pelo celular.
        </p>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-1.5">
        {LINK_PRESETS.map((preset) => (
          <Button
            key={preset.label}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onNewLinkTitleChange(preset.label);
              onNewLinkUrlChange(preset.url);
            }}
            className="h-6 rounded-full bg-muted/40 px-2.5 text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground"
          >
            + {preset.label}
          </Button>
        ))}
      </div>

      {/* Add Link Form */}
      <form
        onSubmit={onAddLink}
        className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-foreground">
            Título do botão
          </label>
          <Input
            value={newLinkTitle}
            onChange={(e) => onNewLinkTitleChange(e.target.value)}
            placeholder="Ex.: Meu LinkedIn, Repositório GitHub..."
            className="h-8 text-xs"
            data-testid="speaker-link-title-input"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-foreground">
            URL de destino
          </label>
          <Input
            value={newLinkUrl}
            onChange={(e) => onNewLinkUrlChange(e.target.value)}
            placeholder="https://..."
            className="h-8 text-xs"
            data-testid="speaker-link-url-input"
          />
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-2 pt-0.5 text-[11px] text-foreground">
          <span>Visível na plateia desde o início</span>
          <input
            type="checkbox"
            checked={newLinkReleased}
            onChange={(e) => onNewLinkReleasedChange(e.target.checked)}
            className="accent-primary"
          />
        </label>
        {linkError && (
          <p className="text-[11px] text-destructive">{linkError}</p>
        )}
        <Button
          type="submit"
          size="sm"
          className="w-full gap-1.5"
          data-testid="speaker-link-add-btn"
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar link
        </Button>
      </form>

      {/* Configured Links List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Links configurados ({deckLinks.length})</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={onPreviewAudience}
            className="h-auto p-0 text-[11px] text-primary"
          >
            Ver na Plateia →
          </Button>
        </div>

        {deckLinks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4 text-center text-[11px] text-muted-foreground">
            Nenhum link configurado ainda.
          </div>
        ) : (
          <div className="space-y-1.5">
            {deckLinks.map((link, idx) => (
              <div
                key={link.id}
                className="space-y-1.5 rounded-xl border border-border bg-background p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {link.title}
                    </p>
                    <p className="truncate font-mono text-[10px] text-muted-foreground">
                      {link.url}
                    </p>
                  </div>
                  <Badge
                    variant={link.released ? "default" : "secondary"}
                    className="shrink-0 text-[10px]"
                  >
                    {link.released ? "Visível" : "Sob demanda"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-1.5">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onToggleLinkReleased(link.id)}
                      className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                      title={
                        link.released
                          ? "Ocultar até liberação manual"
                          : "Tornar visível desde o início"
                      }
                    >
                      {link.released ? (
                        <Eye className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <EyeOff className="h-3 w-3" />
                      )}
                      <span>{link.released ? "Visível" : "Oculto"}</span>
                    </Button>
                    <a
                      href={toSafeUrl(link.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Testar link"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      onClick={() => onMoveLink(idx, -1)}
                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                      title="Mover para cima"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === deckLinks.length - 1}
                      onClick={() => onMoveLink(idx, 1)}
                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                      title="Mover para baixo"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemoveLink(link.id)}
                      className="h-6 w-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Remover link"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
