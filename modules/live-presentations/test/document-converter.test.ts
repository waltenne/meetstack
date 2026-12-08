import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { SandboxedDocumentConverter } from "../src/infrastructure/document-converter.js";

function pdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 180] /Resources << >> /Contents 4 0 R >>",
    "<< /Length 0 >>\nstream\n\nendstream",
  ];
  let output = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(output));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(output);
  output += `xref\n0 5\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return output;
}

describe.runIf(process.env.MEETSTACK_TEST_CONVERTER === "1")(
  "isolated document converter",
  () => {
    it("rejects concurrent conversions without leaving the converter locked", async () => {
      const directory = await mkdtemp(
        join(tmpdir(), "meetstack-concurrency-test-"),
      );
      let release!: () => void;
      let entered!: () => void;
      const waiting = new Promise<void>((resolve) => {
        release = resolve;
      });
      const started = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const converter = new SandboxedDocumentConverter();
      let conversion: Promise<number> | undefined;
      try {
        await writeFile(join(directory, "source.pdf"), pdf());
        conversion = converter.convert(directory, "pdf", async () => {
          entered();
          await waiting;
        });
        await Promise.race([started, conversion]);
        await expect(
          converter.convert(directory, "pdf", async () => {}),
        ).rejects.toMatchObject({ statusCode: 503 });
        release();
        expect(await conversion).toBe(1);
        expect(await converter.convert(directory, "pdf", async () => {})).toBe(
          1,
        );
      } finally {
        release();
        await conversion?.catch(() => {});
        await rm(directory, { recursive: true, force: true });
      }
    }, 120_000);
    it("renders a PDF through the sandbox and rejects malformed content", async () => {
      const directory = await mkdtemp(
        join(tmpdir(), "meetstack-converter-test-"),
      );
      try {
        await writeFile(join(directory, "source.pdf"), pdf());
        const converter = new SandboxedDocumentConverter();
        let pages = 0;
        expect(
          await converter.convert(directory, "pdf", async (path, number) => {
            expect((await readFile(path)).subarray(0, 8)).toEqual(
              Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
            );
            pages = number;
          }),
        ).toBe(1);
        expect(pages).toBe(1);
        await writeFile(join(directory, "source.pdf"), "%PDF-invalid");
        await expect(
          converter.convert(directory, "pdf", async () => {}),
        ).rejects.toMatchObject({ statusCode: 422 });
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }, 120_000);

    it("renders a one-slide PPTX without network or host filesystem access", async () => {
      const directory = await mkdtemp(join(tmpdir(), "meetstack-pptx-test-"));
      const files: Record<string, string> = {
        "[Content_Types].xml":
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        "_rels/.rels":
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>',
        "ppt/presentation.xml":
          '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
        "ppt/_rels/presentation.xml.rels":
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
        "ppt/slides/slide1.xml":
          '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld></p:sld>',
      };
      try {
        for (const [name, contents] of Object.entries(files)) {
          await mkdir(dirname(join(directory, name)), { recursive: true });
          await writeFile(join(directory, name), contents);
        }
        await promisify(execFile)(
          "zip",
          ["-q", "source.pptx", ...Object.keys(files)],
          { cwd: directory },
        );
        expect(
          await new SandboxedDocumentConverter().convert(
            directory,
            "pptx",
            async (path) => {
              expect((await readFile(path)).subarray(1, 4).toString()).toBe(
                "PNG",
              );
            },
          ),
        ).toBe(1);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }, 120_000);
  },
);
