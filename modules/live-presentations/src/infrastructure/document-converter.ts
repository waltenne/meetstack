import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export class DocumentConversionError extends Error {
  constructor(
    public readonly statusCode: 422 | 503,
    message: string,
  ) {
    super(message);
  }
}

export interface DocumentConverter {
  convert(
    directory: string,
    source: "pdf" | "pptx" | "markdown",
    onPage: (path: string, pageNumber: number) => Promise<void>,
  ): Promise<number>;
}

export class SandboxedDocumentConverter implements DocumentConverter {
  private active = false;
  private pdfToolsVerified = false;
  private libreOfficeVerified = false;
  private bwrapAvailable: boolean | null = null;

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
  ): Promise<string> {
    const useBwrap = await this.checkBwrap();

    if (useBwrap) {
      return new Promise<string>((resolve, reject) => {
        execFile(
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
          (error, stdout) => {
            if (error)
              reject(
                new DocumentConversionError(
                  422,
                  "Documento não pôde ser convertido",
                ),
              );
            else resolve(stdout);
          },
        );
      });
    }

    // Direct / containerized fallback execution
    const resolvedArgs = args.map((arg) => {
      if (arg === "/work") return directory;
      if (arg.startsWith("/work/")) return join(directory, arg.slice(6));
      return arg;
    });

    const executable = existsSync(command)
      ? command
      : command.split("/").pop() || command;

    return new Promise<string>((resolve, reject) => {
      execFile(
        executable,
        resolvedArgs,
        {
          cwd: directory,
          timeout: 90_000,
          maxBuffer: 256 * 1024,
          env: {
            ...process.env,
            HOME: "/tmp",
            PATH: process.env.PATH || "/usr/bin:/bin",
            LANG: "C.UTF-8",
          },
        },
        (error, stdout) => {
          if (error)
            reject(
              new DocumentConversionError(
                422,
                "Documento não pôde ser convertido",
              ),
            );
          else resolve(stdout);
        },
      );
    });
  }

  async convert(
    directory: string,
    source: "pdf" | "pptx" | "markdown",
    onPage: (path: string, pageNumber: number) => Promise<void>,
  ): Promise<number> {
    if (this.active)
      throw new DocumentConversionError(503, "Conversor ocupado");
    const probe = await mkdtemp(join(tmpdir(), "meetstack-converter-probe-"));
    if (this.active) {
      await rm(probe, { recursive: true, force: true });
      throw new DocumentConversionError(503, "Conversor ocupado");
    }
    this.active = true;
    const deadline = Date.now() + 300_000;
    try {
      try {
        if (!this.pdfToolsVerified) {
          await this.run(probe, "/usr/bin/pdfinfo", ["-v"]);
          await this.run(probe, "/usr/bin/pdftoppm", ["-v"]);
          this.pdfToolsVerified = true;
        }
        if (source === "pptx" && !this.libreOfficeVerified) {
          await this.run(probe, "/usr/bin/libreoffice", ["--version"]);
          this.libreOfficeVerified = true;
        }
      } catch {
        throw new DocumentConversionError(
          503,
          source === "pptx"
            ? "Conversão de PPTX indisponível: LibreOffice não instalado"
            : source === "markdown"
              ? "Conversão de Markdown indisponível: conversão em memória"
              : "Conversão de PDF indisponível: poppler-utils não encontrado",
        );
      }
      if (source === "pptx") {
        const entries = await this.run(directory, "/usr/bin/unzip", [
          "-l",
          "/work/source.pptx",
        ]);
        const total = entries.match(/\n\s*(\d+)\s+\d+ files?\s*$/);
        if (
          !entries.includes("ppt/presentation.xml") ||
          !entries.includes("[Content_Types].xml") ||
          !total ||
          Number(total[1]) > 100 * 1024 * 1024 ||
          /vbaProject|\.\.\//i.test(entries)
        )
          throw new DocumentConversionError(
            422,
            "PPTX inválido ou excede limite descompactado",
          );
        await this.run(directory, "/usr/bin/libreoffice", [
          "-env:UserInstallation=file:///tmp/lo-profile",
          "--headless",
          "--convert-to",
          "pdf:impress_pdf_Export",
          "--outdir",
          "/work",
          "/work/source.pptx",
        ]);
      }
      const info = await this.run(directory, "/usr/bin/pdfinfo", [
        "/work/source.pdf",
      ]);
      const pages = Number(info.match(/^Pages:\s+(\d+)$/m)?.[1]);
      if (!Number.isInteger(pages) || pages < 1 || pages > 100)
        throw new DocumentConversionError(
          422,
          "Documento deve conter entre 1 e 100 páginas",
        );
      for (let page = 1; page <= pages; page++) {
        if (Date.now() >= deadline)
          throw new DocumentConversionError(422, "Tempo de conversão excedido");
        await this.run(directory, "/usr/bin/pdftoppm", [
          "-f",
          String(page),
          "-l",
          String(page),
          "-singlefile",
          "-scale-to",
          "1920",
          "-png",
          "/work/source.pdf",
          "/work/page",
        ]);
        const path = join(directory, "page.png");
        const stat = await lstat(path);
        if (!stat.isFile() || stat.size > 15 * 1024 * 1024)
          throw new DocumentConversionError(
            422,
            "Slide excede limite de tamanho",
          );
        await onPage(path, page);
        await rm(path);
      }
      return pages;
    } finally {
      this.active = false;
      await rm(probe, { recursive: true, force: true });
    }
  }
}
