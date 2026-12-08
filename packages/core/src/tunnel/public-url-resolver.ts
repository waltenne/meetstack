import { isIP } from "node:net";
import { toDataURL, toString } from "qrcode";
import { SessionSchema } from "@meetstack/contracts";
import { z } from "zod";

const optionsSchema = z.object({
  mode: z.enum(["auto", "quick", "named", "off"]).default("off"),
  publicUrl: z.string().optional(),
  tunnelUrl: z.string().optional(),
  lanUrl: z.string().optional(),
});
export type PublicUrlOptions = z.input<typeof optionsSchema>;

export interface EndpointInfo {
  mode: "auto" | "quick" | "named" | "off";
  url: string | null;
  isPublic: boolean;
  isLan: boolean;
  qrAvailable: boolean;
  message: string;
}

function isPrivateLanIp(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return false;
  }
  // 10.0.0.0 - 10.255.255.255
  if (parts[0] === 10) return true;
  // 172.16.0.0 - 172.31.255.255
  if (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) return true;
  // 192.168.0.0 - 192.168.255.255
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

export class PublicUrlResolver {
  private readonly options: z.output<typeof optionsSchema>;
  private discoveredTunnelUrl?: string;

  constructor(options: PublicUrlOptions = {}) {
    this.options = optionsSchema.parse(options);
  }

  getMode(): EndpointInfo["mode"] {
    return this.options.mode;
  }

  setDiscoveredTunnelUrl(url: string | null): void {
    this.discoveredTunnelUrl = url ?? undefined;
  }

  getEndpointInfo(code: string): EndpointInfo {
    const publicCode = SessionSchema.shape.publicCode.parse(
      code.trim().toUpperCase(),
    );
    const { mode, publicUrl, lanUrl } = this.options;
    const tunnelUrl = this.options.tunnelUrl ?? this.discoveredTunnelUrl;

    // 1. Off mode
    if (mode === "off") {
      if (publicUrl) {
        const validated = this.validatePublicOrigin(publicUrl);
        return {
          mode,
          url: `${validated}/session/${publicCode}`,
          isPublic: true,
          isLan: false,
          qrAvailable: true,
          message: "URL pública configurada manualmente para evento.",
        };
      }
      if (lanUrl) {
        const validatedLan = this.validateLanOrigin(lanUrl);
        return {
          mode,
          url: `${validatedLan}/session/${publicCode}`,
          isPublic: false,
          isLan: true,
          qrAvailable: true,
          message:
            "Acesso restrito à rede local (LAN). Dispositivos devem estar no mesmo Wi-Fi.",
        };
      }
      return {
        mode,
        url: null,
        isPublic: false,
        isLan: false,
        qrAvailable: false,
        message:
          "Compartilhamento público indisponível (modo local). Ative o Cloudflare Tunnel para liberar acesso à plateia.",
      };
    }

    // 2. Quick mode
    if (mode === "quick") {
      if (!tunnelUrl) {
        return {
          mode,
          url: null,
          isPublic: false,
          isLan: false,
          qrAvailable: false,
          message: "Quick Tunnel da Cloudflare inicializando ou não conectado.",
        };
      }
      const validated = this.validatePublicOrigin(tunnelUrl);
      return {
        mode,
        url: `${validated}/session/${publicCode}`,
        isPublic: true,
        isLan: false,
        qrAvailable: true,
        message: "Cloudflare Quick Tunnel ativo.",
      };
    }

    // 3. Named mode
    if (mode === "named") {
      const base = publicUrl ?? tunnelUrl;
      if (!base) {
        return {
          mode,
          url: null,
          isPublic: false,
          isLan: false,
          qrAvailable: false,
          message: "Named Tunnel configurado sem URL pública associada.",
        };
      }
      const validated = this.validatePublicOrigin(base);
      return {
        mode,
        url: `${validated}/session/${publicCode}`,
        isPublic: true,
        isLan: false,
        qrAvailable: true,
        message: "Cloudflare Named Tunnel ativo.",
      };
    }

    // 4. Auto mode
    const autoBase = publicUrl ?? tunnelUrl;
    if (autoBase) {
      const validated = this.validatePublicOrigin(autoBase);
      return {
        mode,
        url: `${validated}/session/${publicCode}`,
        isPublic: true,
        isLan: false,
        qrAvailable: true,
        message: "URL pública resolvida automaticamente.",
      };
    }
    if (lanUrl) {
      const validatedLan = this.validateLanOrigin(lanUrl);
      return {
        mode,
        url: `${validatedLan}/session/${publicCode}`,
        isPublic: false,
        isLan: true,
        qrAvailable: true,
        message: "Fallback para rede local (LAN).",
      };
    }
    return {
      mode,
      url: null,
      isPublic: false,
      isLan: false,
      qrAvailable: false,
      message: "Nenhuma URL pública ou túnel detectado.",
    };
  }

  resolve(code: string): string | null {
    const info = this.getEndpointInfo(code);
    return info.url;
  }

  resolveOrThrow(code: string): string {
    const url = this.resolve(code);
    if (!url) {
      throw new Error(
        "Public participant URL is not configured (running in local mode without public or LAN address)",
      );
    }
    return url;
  }

  async qrCode(
    code: string,
    format: "data-url" | "svg" = "data-url",
  ): Promise<string> {
    const info = this.getEndpointInfo(code);
    if (!info.qrAvailable || !info.url) {
      throw new Error(`QR Code unavailable: ${info.message}`);
    }
    return format === "svg"
      ? toString(info.url, { type: "svg", errorCorrectionLevel: "M" })
      : toDataURL(info.url, { errorCorrectionLevel: "M" });
  }

  private validatePublicOrigin(base: string): string {
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      throw new Error("Invalid public participant URL");
    }
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      url.port ||
      isIP(host) ||
      host.includes(":") ||
      !host.includes(".") ||
      /(^|\.)(localhost|local|internal|lan|home|test|invalid|onion)$/.test(
        host,
      ) ||
      /(^|\.)(nip\.io|sslip\.io|localtest\.me|lvh\.me)$/.test(host)
    ) {
      throw new Error(
        "Participant URL must use a public HTTPS origin without credentials, paths or query parameters",
      );
    }
    return url.origin;
  }

  private validateLanOrigin(base: string): string {
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      throw new Error("Invalid LAN URL");
    }
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1"
    ) {
      throw new Error(
        "Localhost or loopback addresses cannot be used as participant LAN URL",
      );
    }
    if (!isPrivateLanIp(host)) {
      throw new Error(
        "LAN URL must point to a private RFC1918 IPv4 address (e.g. 192.168.x.x, 10.x.x.x)",
      );
    }
    return url.origin;
  }
}
