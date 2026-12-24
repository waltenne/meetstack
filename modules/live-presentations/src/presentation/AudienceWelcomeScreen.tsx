import {
  BarChart3,
  Heart,
  MessageSquare,
  QrCode,
  Users,
  WifiOff,
} from "lucide-react";
import { MeetStackLogo } from "@meetstack/ui";

export type AudienceWelcomeStatus =
  "preview" | "waiting" | "live" | "reconnecting" | "ended" | "error";

export interface AudienceWelcomeFeatures {
  qa?: boolean;
  reactions?: boolean;
  polls?: boolean;
}

export interface AudienceWelcomeScreenProps {
  title: string;
  author?: string;
  eventName?: string;
  sessionCode?: string;
  joinUrl?: string;
  qrSvg?: string | null;
  qrDataUrl?: string | null;
  connectedAudience?: number;
  status?: AudienceWelcomeStatus;
  features?: AudienceWelcomeFeatures;
  prefersReducedMotion?: boolean;
  compact?: boolean;
  className?: string;
}

const STATUS_META: Record<
  AudienceWelcomeStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  live: {
    label: "Sessão ao vivo",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    badgeClass:
      "border-zinc-200 bg-zinc-100/80 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
  },
  waiting: {
    label: "Aguardando participantes",
    dotClass: "bg-zinc-500 dark:bg-zinc-400",
    badgeClass:
      "border-zinc-200 bg-zinc-100/80 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
  },
  reconnecting: {
    label: "Reconectando",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  ended: {
    label: "Sessão encerrada",
    dotClass: "bg-zinc-400 dark:bg-zinc-500",
    badgeClass:
      "border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400",
  },
  preview: {
    label: "Prévia do palco",
    dotClass: "bg-zinc-500 dark:bg-zinc-400",
    badgeClass:
      "border-zinc-200 bg-zinc-100/80 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
  },
  error: {
    label: "QR indisponível",
    dotClass: "bg-rose-500 dark:bg-rose-400",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

export function AudienceWelcomeScreen({
  title,
  author,
  eventName,
  sessionCode,
  joinUrl,
  qrSvg,
  qrDataUrl,
  connectedAudience = 0,
  status = "live",
  features,
  prefersReducedMotion = false,
  compact = false,
  className = "",
}: AudienceWelcomeScreenProps) {
  const meta = STATUS_META[status];
  const enabledFeatures = [
    features?.qa && {
      key: "qa",
      label: "Perguntas ao vivo",
      icon: MessageSquare,
    },
    features?.reactions && {
      key: "reactions",
      label: "Reações",
      icon: Heart,
    },
    features?.polls && {
      key: "polls",
      label: "Enquetes",
      icon: BarChart3,
    },
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    icon: typeof MessageSquare;
  }>;

  const displayUrl = joinUrl
    ? joinUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")
    : undefined;

  return (
    <section
      data-testid="audience-welcome-screen"
      aria-label="Tela de boas-vindas da plateia"
      className={`relative z-10 flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-950 select-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 ${
        compact ? "p-5 sm:p-6" : "px-8 py-7 sm:px-14 sm:py-10 lg:px-20 lg:py-12"
      } ${className}`}
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <MeetStackLogo className={compact ? "h-6 w-auto" : "h-7 w-auto"} />
          {eventName && (
            <>
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span className="truncate text-sm font-medium text-zinc-600 dark:text-zinc-400">
                {eventName}
              </span>
            </>
          )}
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium tracking-wide ${meta.badgeClass}`}
        >
          {status === "reconnecting" ? (
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <span
              className={`h-2 w-2 rounded-full ${meta.dotClass} ${
                !prefersReducedMotion && status === "live"
                  ? "animate-pulse"
                  : ""
              }`}
              aria-hidden="true"
            />
          )}
          <span>{meta.label}</span>
        </div>
      </header>

      {/* Main 16:9 Minimal Stage Split */}
      <div
        className={`my-auto grid items-center ${
          compact
            ? "grid-cols-1 gap-6 md:grid-cols-[1.1fr_0.9fr]"
            : "grid-cols-1 gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16"
        }`}
      >
        {/* Information Area */}
        <div className="flex flex-col items-start text-left space-y-6 min-w-0">
          <div className="space-y-3">
            <p
              className={`font-medium uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400 ${
                compact ? "text-xs" : "text-sm"
              }`}
            >
              Escaneie para Participar
            </p>
            <h1
              className={`font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.08] line-clamp-3 ${
                compact
                  ? "text-2xl sm:text-3xl"
                  : "text-4xl sm:text-5xl lg:text-6xl"
              }`}
            >
              {title}
            </h1>
          </div>

          <p
            className={`max-w-xl text-zinc-600 dark:text-zinc-400 leading-relaxed ${
              compact ? "text-xs sm:text-sm" : "text-base sm:text-xl"
            }`}
          >
            {status === "ended"
              ? "Esta sessão foi encerrada. Obrigado pela participação."
              : "Aponte a câmera do seu celular para acompanhar e interagir ao vivo."}
          </p>

          {author && (
            <div className="flex items-center gap-2 text-sm sm:text-base text-zinc-700 dark:text-zinc-300 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" />
              <span>{author}</span>
            </div>
          )}

          {enabledFeatures.length > 0 && status !== "ended" && (
            <div
              className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-zinc-600 dark:text-zinc-400"
              aria-label="Recursos de interação habilitados"
            >
              {enabledFeatures.map(({ key, label, icon: Icon }) => (
                <span
                  key={key}
                  className={`inline-flex items-center gap-2 font-medium ${
                    compact ? "text-xs" : "text-sm sm:text-base"
                  }`}
                >
                  <Icon
                    className="h-4 w-4 text-zinc-500 dark:text-zinc-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* QR Focal Area — white container exclusively for the QR Code */}
        <div className="flex flex-col items-center justify-center">
          <div
            data-testid="audience-welcome-qr-container"
            className={`flex items-center justify-center rounded-2xl bg-white ring-1 ring-zinc-200 dark:ring-zinc-800 shadow-sm ${
              compact ? "p-3.5 sm:p-4" : "p-5 sm:p-6"
            }`}
          >
            {status === "preview" ? (
              <div
                className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-500 ${
                  compact ? "h-44 w-44" : "h-72 w-72 sm:h-80 sm:w-80"
                }`}
              >
                <QrCode className="h-14 w-14 text-zinc-400 mb-2" />
                <span className="text-xs font-medium text-center px-4">
                  QR Code gerado ao iniciar a sessão
                </span>
              </div>
            ) : qrSvg ? (
              <div
                aria-label={`QR Code da sessão ${sessionCode ?? ""}`}
                className={`flex items-center justify-center overflow-hidden [&>svg]:h-full [&>svg]:w-full ${
                  compact ? "h-48 w-48" : "h-72 w-72 sm:h-80 sm:w-80"
                }`}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code da sessão ${sessionCode ?? ""}`}
                className={`object-contain ${
                  compact ? "h-48 w-48" : "h-72 w-72 sm:h-80 sm:w-80"
                }`}
              />
            ) : (
              <div
                className={`flex flex-col items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 ${
                  compact ? "h-48 w-48" : "h-72 w-72 sm:h-80 sm:w-80"
                }`}
              >
                <QrCode className="h-12 w-12 text-zinc-400 mb-2" />
                <span className="font-mono text-sm font-semibold">
                  {sessionCode ?? ""}
                </span>
              </div>
            )}
          </div>

          {sessionCode && (
            <div
              data-testid="audience-welcome-session-code"
              className={`text-center ${compact ? "mt-3" : "mt-5"}`}
            >
              <span className="block text-xs font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Código da sessão
              </span>
              <span
                className={`block font-mono font-bold tracking-[0.2em] text-zinc-950 dark:text-zinc-50 ${
                  compact ? "text-2xl mt-0.5" : "text-3xl sm:text-4xl mt-1"
                }`}
              >
                {sessionCode}
              </span>
              {displayUrl && (
                <span className="mt-1 block truncate max-w-[320px] text-xs sm:text-sm font-mono text-zinc-500 dark:text-zinc-400">
                  {displayUrl}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="flex items-center justify-between gap-4 border-t border-zinc-200 dark:border-zinc-800/80 pt-4 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-3">
          {status !== "preview" && (
            <span className="inline-flex items-center gap-2 font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              <Users
                className="h-4 w-4 text-zinc-500 dark:text-zinc-400"
                aria-hidden="true"
              />
              <span>
                {connectedAudience}{" "}
                {connectedAudience === 1
                  ? "participante conectado"
                  : "participantes conectados"}
              </span>
            </span>
          )}
        </div>
      </footer>
    </section>
  );
}
