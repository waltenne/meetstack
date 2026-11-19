import { isIP } from "node:net";
import { toDataURL, toString } from "qrcode";
import { SessionSchema } from "@meetstack/contracts";
import { z } from "zod";

const optionsSchema = z.object({
  mode: z.enum(["auto", "quick", "named", "off"]).default("auto"),
  publicUrl: z.string().optional(),
  tunnelUrl: z.string().optional(),
});
export type PublicUrlOptions = z.input<typeof optionsSchema>;

export class PublicUrlResolver {
  private readonly options: z.output<typeof optionsSchema>;

  constructor(options: PublicUrlOptions = {}) {
    this.options = optionsSchema.parse(options);
  }

  resolve(code: string): string {
    const publicCode = SessionSchema.shape.publicCode.parse(
      code.trim().toUpperCase(),
    );
    const { mode, publicUrl, tunnelUrl } = this.options;
    const base =
      mode === "quick"
        ? tunnelUrl
        : mode === "off"
          ? publicUrl
          : (publicUrl ?? tunnelUrl);
    if (!base) throw new Error("Public participant URL is not configured");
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
    url.pathname = `/session/${publicCode}`;
    return url.toString();
  }

  async qrCode(
    code: string,
    format: "data-url" | "svg" = "data-url",
  ): Promise<string> {
    const url = this.resolve(code);
    return format === "svg"
      ? toString(url, { type: "svg", errorCorrectionLevel: "M" })
      : toDataURL(url, { errorCorrectionLevel: "M" });
  }
}
