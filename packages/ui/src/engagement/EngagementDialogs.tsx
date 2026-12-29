import * as React from "react";
import { Check, Copy, ExternalLink, QrCode, X } from "lucide-react";
import { Button } from "../Button.js";
import { Input } from "../Input.js";
import { SessionQRCode } from "../SessionQRCode.js";
import { useModalFocus } from "./useModalFocus.js";

export interface CreateResourceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  nameLabel?: string;
  namePlaceholder?: string;
  initialName?: string;
  submitLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  error?: string | null;
  extraFields?: React.ReactNode;
  onSubmit: (name: string) => void | Promise<void>;
}

export function CreateResourceDialog({
  open,
  onOpenChange,
  title,
  description,
  nameLabel = "Nome",
  namePlaceholder = "Ex.: Sessão principal",
  initialName = "",
  submitLabel = "Criar e abrir Studio",
  cancelLabel = "Cancelar",
  loading = false,
  error = null,
  extraFields,
  onSubmit,
}: CreateResourceDialogProps) {
  const [name, setName] = React.useState(initialName);
  const titleId = React.useId();
  const descId = React.useId();
  const inputId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setName(initialName);
  }, [open, initialName]);

  useModalFocus({
    open,
    containerRef,
    initialFocusRef: inputRef,
    onClose: () => onOpenChange(false),
    closeDisabled: loading,
  });

  if (!open) return null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || loading) return;
    await onSubmit(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={() => {
        if (!loading) onOpenChange(false);
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-lg rounded-xl border border-border bg-card text-card-foreground shadow-2xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h2
              id={titleId}
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleFormSubmit(e)}
          className="space-y-4 p-5"
        >
          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-xs font-medium text-foreground"
            >
              {nameLabel}
            </label>
            <Input
              id={inputId}
              ref={inputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={namePlaceholder}
              disabled={loading}
              required
            />
          </div>

          {extraFields}

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button type="submit" size="sm" disabled={loading || !name.trim()}>
              {loading ? "..." : submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface ShareSessionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  sessionCode: string;
  joinUrl: string;
  stageUrl?: string;
  copyLabel?: string;
  copiedLabel?: string;
  openStageLabel?: string;
}

export function ShareSessionDialog({
  open,
  onOpenChange,
  title = "Compartilhar sessão ao vivo",
  sessionCode,
  joinUrl,
  stageUrl,
  copyLabel = "Copiar link",
  copiedLabel = "Copiado",
  openStageLabel = "Abrir Telão",
}: ShareSessionDialogProps) {
  const [copied, setCopied] = React.useState(false);
  const titleId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);

  useModalFocus({
    open,
    containerRef,
    initialFocusRef: closeRef,
    onClose: () => onOpenChange(false),
  });

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard fallback */
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => onOpenChange(false)}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-primary" />
            <h2
              id={titleId}
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center gap-4">
          <div className="rounded-xl border border-border bg-white p-3">
            <SessionQRCode
              sessionCode={sessionCode}
              customUrl={joinUrl}
              size="md"
              showCode={false}
              showCopy={false}
              showStatus={false}
            />
          </div>
          <div className="text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Código da sessão
            </p>
            <p className="mt-0.5 font-mono text-2xl font-bold tracking-widest text-foreground">
              {sessionCode}
            </p>
          </div>
          <div className="flex w-full items-center gap-2">
            <Input value={joinUrl} readOnly className="font-mono text-xs" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              className="shrink-0 gap-1.5"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? copiedLabel : copyLabel}
            </Button>
          </div>
          {stageUrl && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full gap-1.5"
              onClick={() =>
                window.open(stageUrl, "_blank", "noopener,noreferrer")
              }
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {openStageLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
