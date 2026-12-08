import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Wifi,
  AlertTriangle,
} from "lucide-react";
import { cn } from "./cn.js";
import { Button } from "./Button.js";
import { Badge } from "./Badge.js";
import { usePublicOrigin } from "./usePublicOrigin.js";

export interface SessionQRCodeProps extends React.HTMLAttributes<HTMLDivElement> {
  sessionCode: string;
  tool?: "live-presentations" | "live-raffle";
  customUrl?: string;
  size?: "sm" | "md" | "lg" | "hero";
  showCode?: boolean;
  showCopy?: boolean;
  showStatus?: boolean;
  theme?: "light" | "dark" | "projector";
}

export function SessionQRCode({
  sessionCode,
  tool: _tool,
  customUrl,
  size = "md",
  showCode = true,
  showCopy = true,
  showStatus = true,
  theme = "dark",
  className,
  ...props
}: SessionQRCodeProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [targetUrl, setTargetUrl] = useState<string>("");
  const [isLocalhost, setIsLocalhost] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const { origin: publicOrigin, tunnelUrl } = usePublicOrigin();

  useEffect(() => {
    try {
      const code = sessionCode.trim().toUpperCase();
      let fullUrl: string;

      if (customUrl) {
        const trimmed = customUrl.trim();
        // If customUrl already includes a path (like /session/CODE), upgrade localhost origin to tunnelUrl when active
        if (
          tunnelUrl &&
          /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(
            trimmed,
          )
        ) {
          const parsed = new URL(trimmed);
          fullUrl = `${tunnelUrl}${parsed.pathname}${parsed.search}`;
        } else if (
          /\/(session|raffle|sorteio|interactions|mascot-racer)\//i.test(
            trimmed,
          )
        ) {
          fullUrl = trimmed;
        } else {
          let base = trimmed;
          while (base.endsWith("/")) base = base.slice(0, -1);
          fullUrl = `${base}/session/${code}`;
        }
      } else {
        let base = publicOrigin || window.location.origin;
        while (base.endsWith("/")) base = base.slice(0, -1);
        fullUrl = `${base}/session/${code}`;
      }

      setTargetUrl(fullUrl);

      // Check if resolved target is localhost or 127.0.0.1
      let resolvedHost = window.location.hostname;
      try {
        resolvedHost = new URL(fullUrl).hostname;
      } catch {
        /* ignore */
      }
      const local =
        resolvedHost === "localhost" ||
        resolvedHost === "127.0.0.1" ||
        resolvedHost === "0.0.0.0" ||
        resolvedHost.endsWith(".local");
      setIsLocalhost(local);

      // Generate QR Code with appropriate dark/light palette
      const darkColor =
        theme === "projector"
          ? "#0F172A"
          : theme === "light"
            ? "#0F172A"
            : "#020617";
      const lightColor = "#FFFFFF";

      QRCode.toDataURL(fullUrl, {
        width:
          size === "hero"
            ? 360
            : size === "lg"
              ? 280
              : size === "sm"
                ? 160
                : 220,
        margin: 2,
        color: {
          dark: darkColor,
          light: lightColor,
        },
        errorCorrectionLevel: "M",
      })
        .then((url) => {
          setQrDataUrl(url);
          setQrError(null);
        })
        .catch(() => {
          setQrError("Não foi possível renderizar o QR code");
        });
    } catch {
      setQrError("Código de sessão inválido");
    }
  }, [sessionCode, customUrl, publicOrigin, tunnelUrl, size, theme]);

  const handleCopy = async () => {
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const qrDimensions = {
    sm: "w-36 h-36",
    md: "w-48 h-48",
    lg: "w-64 h-64",
    hero: "w-80 h-80",
  }[size];

  return (
    <div
      className={cn(
        "flex flex-col items-center text-center p-4 rounded-2xl border transition-all",
        theme === "projector"
          ? "bg-slate-900/90 border-slate-700/60 shadow-2xl backdrop-blur-md"
          : "bg-card border-border shadow-sm",
        className,
      )}
      {...props}
    >
      {/* QR Code Container with High-Contrast White Background for Camera Reading */}
      <div className="relative p-3 bg-white rounded-xl shadow-inner border border-slate-200">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`QR Code para entrar na sessão ${sessionCode}`}
            className={cn("object-contain rounded-lg", qrDimensions)}
            data-testid="session-qr-image"
          />
        ) : qrError ? (
          <div
            className={cn(
              "flex flex-col items-center justify-center p-4 text-xs text-rose-500",
              qrDimensions,
            )}
          >
            <AlertTriangle className="w-8 h-8 mb-2 opacity-80" />
            <span>{qrError}</span>
          </div>
        ) : (
          <div
            className={cn(
              "flex items-center justify-center animate-pulse bg-slate-100 rounded-lg",
              qrDimensions,
            )}
          >
            <span className="text-xs text-slate-400">Carregando QR...</span>
          </div>
        )}
      </div>

      {/* Prominent Session Code */}
      {showCode && (
        <div className="mt-4 flex flex-col items-center gap-1">
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Código da Sessão
          </span>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "font-mono font-black tracking-widest px-3 py-1 rounded-lg border",
                theme === "projector"
                  ? "text-3xl bg-slate-800 text-cyan-400 border-cyan-500/30"
                  : "text-2xl bg-muted text-foreground border-border",
              )}
            >
              {sessionCode.toUpperCase()}
            </span>
          </div>
        </div>
      )}

      {/* Localhost Warning when not tunneled */}
      {isLocalhost && (
        <div className="mt-3 max-w-xs flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs text-left">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Aviso Local:</strong> Dispositivos móveis externos requerem
            Wi-Fi local (LAN_URL) ou Cloudflare Tunnel.
          </span>
        </div>
      )}

      {/* Copy / Actions Bar */}
      {showCopy && targetUrl && (
        <div className="mt-4 flex items-center gap-2 w-full max-w-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1 text-xs gap-1.5"
            onClick={handleCopy}
            title="Copiar link de participação"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Link</span>
              </>
            )}
          </Button>
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            title="Abrir em nova aba"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Status Mode Indicator */}
      {showStatus && (
        <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          {isLocalhost ? (
            <Badge variant="warning" className="text-[10px] py-0 px-2">
              <Wifi className="w-3 h-3 mr-1" />
              Rede Local
            </Badge>
          ) : (
            <Badge variant="success" className="text-[10px] py-0 px-2">
              <Globe className="w-3 h-3 mr-1" />
              Público
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
