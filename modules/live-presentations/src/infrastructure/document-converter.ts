import { execFile, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const DOCUMENT_CONVERTER_VERSION = "2.0.0";

export class DocumentConversionError extends Error {
  constructor(
    public readonly statusCode: 422 | 499 | 503,
    message: string,
    public readonly code: string = "DOCUMENT_CONVERSION_FAILED",
  ) {
    super(message);
  }
}

export interface DocumentConversionOptions {
  signal?: AbortSignal;
  maxDimension?: number;
  maxPages?: number;
  deadlineMs?: number;
  onProgress?: (
    page: number,
    totalPages: number,
    stage: string,
  ) => void | Promise<void>;
}

export interface DocumentConverterStats {
  activeProcesses: number;
  activePdfConversions: number;
  activePptxConversions: number;
  totalConversions: number;
  failedConversions: number;
  cancelledConversions: number;
  avgConversionMs: number;
}

export interface DocumentConverter {
  convert(
    directory: string,
    source: "pdf" | "pptx" | "markdown",
    onPage: (path: string, pageNumber: number) => Promise<void>,
    options?: DocumentConversionOptions,
  ): Promise<number>;
  getStats?(): DocumentConverterStats;
  shutdown?(): Promise<void>;
}

export interface SandboxedDocumentConverterConfig {
  maxPdfConcurrency?: number;
  maxPptxConcurrency?: number;
  defaultMaxDimension?: number;
  defaultDeadlineMs?: number;
}

export class SandboxedDocumentConverter implements DocumentConverter {
  private readonly maxPdfConcurrency: number;
  private readonly maxPptxConcurrency: number;
  private readonly defaultMaxDimension: number;
  private readonly defaultDeadlineMs: number;

  private activePdf = 0;
  private activePptx = 0;
  private totalConversions = 0;
  private failedConversions = 0;
  private cancelledConversions = 0;
  private totalConversionDurationMs = 0;

  private readonly activeChildren = new Set<ChildProcess>();
  private pdfToolsVerified = false;
  private libreOfficeVerified = false;
  private bwrapAvailable: boolean | null = null;

  constructor(config: SandboxedDocumentConverterConfig = {}) {
    this.maxPdfConcurrency = Math.max(1, config.maxPdfConcurrency ?? 2);
    this.maxPptxConcurrency = Math.max(1, config.maxPptxConcurrency ?? 1);
    this.defaultMaxDimension = Math.max(
      480,
      Math.min(2560, config.defaultMaxDimension ?? 1920),
    );
    this.defaultDeadlineMs = Math.max(
      30_000,
      config.defaultDeadlineMs ?? 300_000,
    );
  }

  getStats(): DocumentConverterStats {
    return {
      activeProcesses: this.activeChildren.size,
      activePdfConversions: this.activePdf,
      activePptxConversions: this.activePptx,
      totalConversions: this.totalConversions,
      failedConversions: this.failedConversions,
      cancelledConversions: this.cancelledConversions,
      avgConversionMs:
        this.totalConversions > 0
          ? Math.round(this.totalConversionDurationMs / this.totalConversions)
          : 0,
    };
  }

  async shutdown(): Promise<void> {
    for (const child of this.activeChildren) {
      this.terminateChild(child);
    }
    this.activeChildren.clear();
  }

  private terminateChild(child: ChildProcess): void {
    try {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGTERM");
        const forceTimer = setTimeout(() => {
          try {
            if (child.exitCode === null && child.signalCode === null) {
              child.kill("SIGKILL");
            }
          } catch {
            // Process already exited
          }
        }, 2000);
        forceTimer.unref();
      }
    } catch {
      // Ignore already terminated process
    }
  }

  private async checkBwrap(): Promise<boolean> {
    if (this.bwrapAvailable !== null) return this.bwrapAvailable;
    return new Promise<boolean>((resolve) => {
      execFile(
        "bwrap",
        [
          "--unshare-all",
          "--ro-bind",
          "/usr",
          "/usr",
          "--proc",
          "/proc",
          "--dev",
          "/dev",
          "true",
        ],
        { timeout: 3000 },
        (err) => {
          this.bwrapAvailable = !err;
          resolve(this.bwrapAvailable);
        },
      );
    });
  }

  private async run(
    directory: string,
    command: string,
    args: string[],
    signal?: AbortSignal,
  ): Promise<string> {
    if (signal?.aborted) {
      throw new DocumentConversionError(
        499,
        "Conversão cancelada",
        "CONVERSION_CANCELLED",
      );
    }
    const useBwrap = await this.checkBwrap();

    return new Promise<string>((resolve, reject) => {
      let child: ChildProcess;
      const onAbort = () => {
        if (child) this.terminateChild(child);
        reject(
          new DocumentConversionError(
            499,
            "Conversão cancelada",
            "CONVERSION_CANCELLED",
          ),
        );
      };

      const finish = (error: Error | null, stdout: string) => {
        if (child) this.activeChildren.delete(child);
        signal?.removeEventListener("abort", onAbort);
        if (signal?.aborted) {
          reject(
            new DocumentConversionError(
              499,
              "Conversão cancelada",
              "CONVERSION_CANCELLED",
            ),
          );
          return;
        }
        if (error) {
          reject(
            new DocumentConversionError(
              422,
              "Documento não pôde ser convertido",
              "CONVERSION_SUBPROCESS_FAILED",
            ),
          );
        } else {
          resolve(stdout);
        }
      };

      if (useBwrap) {
        child = execFile(
          "bwrap",
          [
            "--unshare-all",
            "--die-with-parent",
            "--new-session",
            "--cap-drop",
            "ALL",
            "--clearenv",
            "--ro-bind",
            "/usr",
            "/usr",
            "--ro-bind",
            "/bin",
            "/bin",
            "--ro-bind",
            "/lib",
            "/lib",
            "--ro-bind-try",
            "/lib64",
            "/lib64",
            "--ro-bind-try",
            "/etc/fonts",
            "/etc/fonts",
            "--ro-bind-try",
            "/etc/libreoffice",
            "/etc/libreoffice",
            "--proc",
            "/proc",
            "--dev",
            "/dev",
            "--tmpfs",
            "/tmp",
            "--bind",
            directory,
            "/work",
            "--chdir",
            "/work",
            "--setenv",
            "HOME",
            "/tmp",
            "--setenv",
            "PATH",
            "/usr/bin:/bin",
            "--setenv",
            "LANG",
            "C.UTF-8",
            "/usr/bin/prlimit",
            "--as=2147483648",
            "--cpu=60",
            "--fsize=67108864",
            "--nofile=256",
            "--",
            command,
            ...args,
          ],
          {
            timeout: 90_000,
            maxBuffer: 256 * 1024,
            env: { PATH: "/usr/bin:/bin" },
          },
          (error, stdout) => finish(error, stdout),
        );
      } else {
        const resolvedArgs = args.map((arg) => {
          if (arg === "/work") return directory;
          if (arg.startsWith("/work/")) return join(directory, arg.slice(6));
          return arg;
        });

        const executable = existsSync(command)
          ? command
          : command.split("/").pop() || command;

        child = execFile(
          executable,
          resolvedArgs,
          {
            cwd: directory,
            timeout: 90_000,
            maxBuffer: 256 * 1024,
            env: {
              ...process.env,
              HOME: directory,
              PATH: process.env.PATH || "/usr/bin:/bin",
              LANG: "C.UTF-8",
            },
          },
          (error, stdout) => finish(error, stdout),
        );
      }

      this.activeChildren.add(child);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  async convert(
    directory: string,
    source: "pdf" | "pptx" | "markdown",
    onPage: (path: string, pageNumber: number) => Promise<void>,
    options: DocumentConversionOptions = {},
  ): Promise<number> {
    const isPptx = source === "pptx";
    if (isPptx) {
      if (this.activePptx >= this.maxPptxConcurrency) {
        throw new DocumentConversionError(
          503,
          "Conversor PPTX ocupado",
          "CONVERTER_BUSY",
        );
      }
      this.activePptx++;
    } else {
      if (this.activePdf >= this.maxPdfConcurrency) {
        throw new DocumentConversionError(
          503,
          "Conversor ocupado",
          "CONVERTER_BUSY",
        );
      }
      this.activePdf++;
    }

    const startTime = Date.now();
    const probe = await mkdtemp(join(tmpdir(), "meetstack-converter-probe-"));
    const runId = randomUUID().slice(0, 8);
    const deadline = startTime + (options.deadlineMs ?? this.defaultDeadlineMs);
    const maxDimension = Math.max(
      480,
      Math.min(2560, options.maxDimension ?? this.defaultMaxDimension),
    );
    const maxPages = Math.max(1, Math.min(200, options.maxPages ?? 100));

    try {
      try {
        if (!this.pdfToolsVerified) {
          await this.run(probe, "/usr/bin/pdfinfo", ["-v"], options.signal);
          await this.run(probe, "/usr/bin/pdftoppm", ["-v"], options.signal);
          this.pdfToolsVerified = true;
        }
        if (source === "pptx" && !this.libreOfficeVerified) {
          await this.run(
            probe,
            "/usr/bin/libreoffice",
            ["--version"],
            options.signal,
          );
          this.libreOfficeVerified = true;
        }
      } catch (err) {
        if (err instanceof DocumentConversionError && err.statusCode === 499) {
          throw err;
        }
        throw new DocumentConversionError(
          503,
          source === "pptx"
            ? "Conversão de PPTX indisponível: LibreOffice não instalado"
            : source === "markdown"
              ? "Conversão de Markdown indisponível: conversão em memória"
              : "Conversão de PDF indisponível: poppler-utils não encontrado",
          "CONVERTER_UNAVAILABLE",
        );
      }

      if (source === "pptx") {
        await options.onProgress?.(0, 0, "validating_pptx");
        const entries = await this.run(
          directory,
          "/usr/bin/unzip",
          ["-l", "/work/source.pptx"],
          options.signal,
        );
        const total = entries.match(/\n\s*(\d+)\s+\d+ files?\s*$/);
        if (
          !entries.includes("ppt/presentation.xml") ||
          !entries.includes("[Content_Types].xml") ||
          !total ||
          Number(total[1]) > 100 * 1024 * 1024 ||
          /vbaProject|\.\.\//i.test(entries)
        ) {
          throw new DocumentConversionError(
            422,
            "PPTX inválido ou excede limite descompactado",
            "INVALID_PPTX",
          );
        }
        await options.onProgress?.(0, 0, "converting_pptx_to_pdf");
        const profileArg = `-env:UserInstallation=file:///tmp/lo-profile-${runId}`;
        await this.run(
          directory,
          "/usr/bin/libreoffice",
          [
            profileArg,
            "--headless",
            "--norestore",
            "--nolockcheck",
            "--convert-to",
            "pdf:impress_pdf_Export",
            "--outdir",
            "/work",
            "/work/source.pptx",
          ],
          options.signal,
        );
      }

      await options.onProgress?.(0, 0, "inspecting_pages");
      const info = await this.run(
        directory,
        "/usr/bin/pdfinfo",
        ["/work/source.pdf"],
        options.signal,
      );
      const pages = Number(info.match(/^Pages:\s+(\d+)$/m)?.[1]);
      if (!Number.isInteger(pages) || pages < 1 || pages > maxPages) {
        throw new DocumentConversionError(
          422,
          `Documento deve conter entre 1 e ${maxPages} páginas`,
          "INVALID_PAGE_COUNT",
        );
      }

      for (let page = 1; page <= pages; page++) {
        if (options.signal?.aborted) {
          throw new DocumentConversionError(
            499,
            "Conversão cancelada",
            "CONVERSION_CANCELLED",
          );
        }
        if (Date.now() >= deadline) {
          throw new DocumentConversionError(
            422,
            "Tempo de conversão excedido",
            "CONVERSION_TIMEOUT",
          );
        }
        await options.onProgress?.(page - 1, pages, `rendering_page_${page}`);
        const pagePrefix = `page-${page}`;
        await this.run(
          directory,
          "/usr/bin/pdftoppm",
          [
            "-f",
            String(page),
            "-l",
            String(page),
            "-singlefile",
            "-scale-to",
            String(maxDimension),
            "-png",
            "/work/source.pdf",
            `/work/${pagePrefix}`,
          ],
          options.signal,
        );
        const path = join(directory, `${pagePrefix}.png`);
        const stat = await lstat(path);
        if (!stat.isFile() || stat.size > 15 * 1024 * 1024) {
          throw new DocumentConversionError(
            422,
            "Slide excede limite de tamanho",
            "SLIDE_TOO_LARGE",
          );
        }
        await onPage(path, page);
        await rm(path, { force: true });
        await options.onProgress?.(page, pages, `rendered_page_${page}`);
      }

      this.totalConversions++;
      this.totalConversionDurationMs += Date.now() - startTime;
      return pages;
    } catch (err) {
      if (err instanceof DocumentConversionError && err.statusCode === 499) {
        this.cancelledConversions++;
      } else {
        this.failedConversions++;
      }
      throw err;
    } finally {
      if (isPptx) this.activePptx--;
      else this.activePdf--;
      await rm(probe, { recursive: true, force: true });
    }
  }
}
