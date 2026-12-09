import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EN_PATH = path.join(ROOT, "README.md");
const PT_PATH = path.join(ROOT, "README.pt-BR.md");

function githubSlug(heading) {
  return heading
    .toLowerCase()
    .trim()
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");
}

function extractHeadings(md) {
  const headings = [];
  let inCode = false;
  for (const line of md.split("\n")) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const match = line.match(/^(#{1,6})\s+(.+)$/);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].trim(),
        slug: githubSlug(match[2].trim()),
      });
    }
  }
  return headings;
}

function extractLinksAndImages(md) {
  const links = [];
  const images = [];

  // Markdown links & images
  const mdRegex = /(!?)\[([^\]]*)\]\(([^)]+)\)/g;
  let m;
  while ((m = mdRegex.exec(md)) !== null) {
    const isImg = m[1] === "!";
    const alt = m[2];
    const target = m[3].trim().split(/\s+/)[0];
    if (isImg) images.push({ src: target, alt });
    else links.push({ href: target });
  }

  // HTML <a href="...">
  const hrefRegex = /href="([^"]+)"/g;
  while ((m = hrefRegex.exec(md)) !== null) {
    links.push({ href: m[1].trim() });
  }

  // HTML <img ...>
  const imgTagRegex = /<img\b[^>]*>/gi;
  while ((m = imgTagRegex.exec(md)) !== null) {
    const tag = m[0];
    const srcMatch = tag.match(/src="([^"]+)"/i);
    const altMatch = tag.match(/alt="([^"]*)"/i);
    if (srcMatch) {
      images.push({
        src: srcMatch[1].trim(),
        alt: altMatch ? altMatch[1].trim() : "",
      });
    }
  }

  return { links, images };
}

export function validateReadmeParity() {
  const errors = [];

  for (const file of [EN_PATH, PT_PATH]) {
    if (!fs.existsSync(file)) {
      errors.push(`Missing required file: ${path.relative(ROOT, file)}`);
    }
  }
  if (errors.length > 0) return { ok: false, errors, stats: null };

  const en = fs.readFileSync(EN_PATH, "utf8");
  const pt = fs.readFileSync(PT_PATH, "utf8");

  // 1. Reciprocal language links
  if (!en.includes("README.pt-BR.md")) {
    errors.push("README.md is missing link to README.pt-BR.md");
  }
  if (!pt.includes("README.md")) {
    errors.push("README.pt-BR.md is missing link to README.md");
  }

  // 2. Structural section parity (##)
  const enHeadings = extractHeadings(en);
  const ptHeadings = extractHeadings(pt);
  const enH2 = enHeadings.filter((h) => h.level === 2);
  const ptH2 = ptHeadings.filter((h) => h.level === 2);

  if (enH2.length !== ptH2.length) {
    errors.push(
      `H2 section count mismatch: README.md has ${enH2.length}, README.pt-BR.md has ${ptH2.length}`,
    );
  }

  // 3. Official Layer 1 module names, YouTube URLs & key commands parity
  const requiredTokens = [
    "Live Presentations",
    "Live Quiz",
    "Word Cloud",
    "Live Draw",
    "Mascot Racer",
    "https://www.youtube.com/watch?v=PtEsJKUSke8",
    "https://www.youtube.com/watch?v=OcRcmEVMpMM",
    "make docker-up",
    "pnpm dev",
    "make check",
  ];
  for (const token of requiredTokens) {
    if (!en.includes(token)) errors.push(`README.md missing token: ${token}`);
    if (!pt.includes(token))
      errors.push(`README.pt-BR.md missing token: ${token}`);
  }

  // Ensure no references to untracked local MP4 files remain in READMEs
  for (const [name, content] of [
    ["README.md", en],
    ["README.pt-BR.md", pt],
  ]) {
    if (/docs\/assets\/[^\s")]+\.mp4/i.test(content)) {
      errors.push(`${name}: contains link to untracked local MP4 asset`);
    }
  }

  // 4. Per-file link, anchor, image, Mermaid, and secret checks
  const files = [
    { name: "README.md", content: en, headings: enHeadings },
    { name: "README.pt-BR.md", content: pt, headings: ptHeadings },
  ];

  const secretPatterns = [
    /ghp_[A-Za-z0-9]{20,}/,
    /sk-[A-Za-z0-9]{20,}/,
    /AKIA[0-9A-Z]{16}/,
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  ];

  const stats = {};

  for (const f of files) {
    const slugs = new Set(f.headings.map((h) => h.slug));
    const { links, images } = extractLinksAndImages(f.content);
    let localLinks = 0;
    let anchors = 0;

    for (const { href } of links) {
      if (href.startsWith("http://") || href.startsWith("https://")) continue;
      if (href.startsWith("mailto:")) continue;

      if (href.startsWith("#")) {
        anchors++;
        const targetSlug = href.slice(1);
        if (!slugs.has(targetSlug)) {
          errors.push(
            `${f.name}: broken internal anchor "${href}" (available: ${[...slugs].slice(0, 8).join(", ")}...)`,
          );
        }
        continue;
      }

      const [filePart] = href.split("#");
      if (!filePart) continue;
      localLinks++;
      const resolved = path.resolve(ROOT, filePart);
      if (!fs.existsSync(resolved)) {
        errors.push(`${f.name}: broken relative link "${href}"`);
      }
    }

    for (const { src, alt } of images) {
      if (!alt || alt.length < 3) {
        errors.push(`${f.name}: image "${src}" missing descriptive alt text`);
      }
      if (src.startsWith("http://") || src.startsWith("https://")) continue;
      const resolved = path.resolve(ROOT, src);
      if (!fs.existsSync(resolved)) {
        errors.push(`${f.name}: missing local image asset "${src}"`);
      }
    }

    // Mermaid fence balance
    const mermaidOpens = (f.content.match(/```mermaid/g) || []).length;
    const totalFences = (f.content.match(/^```/gm) || []).length;
    if (mermaidOpens === 0) {
      errors.push(`${f.name}: missing Mermaid architecture diagram`);
    }
    if (totalFences % 2 !== 0) {
      errors.push(`${f.name}: unbalanced markdown code fences`);
    }

    // Secret scan
    for (const pattern of secretPatterns) {
      if (pattern.test(f.content)) {
        errors.push(`${f.name}: potential secret matched ${pattern}`);
      }
    }

    stats[f.name] = {
      h2Count: f.headings.filter((h) => h.level === 2).length,
      localLinks,
      anchors,
      images: images.length,
      mermaidDiagrams: mermaidOpens,
    };
  }

  return { ok: errors.length === 0, errors, stats };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = validateReadmeParity();
  if (!result.ok) {
    for (const err of result.errors) {
      console.error(`[readme-parity] ERROR: ${err}`);
    }
    process.exit(1);
  }
  console.log(
    `README parity validation passed: ${JSON.stringify(result.stats)}`,
  );
}
