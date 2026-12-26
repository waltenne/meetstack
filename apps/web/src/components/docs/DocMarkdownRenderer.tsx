import React, { useMemo, useState } from "react";
import { Button } from "@meetstack/ui";

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeDocUrl(value: string): string | null {
  const input = value.trim();
  if (!input) return null;
  if (hasControlChars(input)) return null;
  if (/^(javascript|data|vbscript):/i.test(input)) return null;
  // Block protocol-relative URLs (e.g. //evil.example/path, /\evil.example) — TD-12 / FE-13
  if (/^\/[\\/]/.test(input)) return null;
  return /^(https?:|mailto:|\?doc=|#|\/|\.\/)/i.test(input) ? input : null;
}

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

const CALLOUT_STYLES: Record<
  string,
  { border: string; bg: string; title: string }
> = {
  note: {
    border: "border-l-4 border-l-primary border-border",
    bg: "bg-primary/5",
    title: "text-primary",
  },
  tip: {
    border: "border-l-4 border-l-emerald-500 border-border",
    bg: "bg-emerald-500/5",
    title: "text-emerald-400",
  },
  important: {
    border: "border-l-4 border-l-sky-500 border-border",
    bg: "bg-sky-500/10",
    title: "text-sky-400",
  },
  warning: {
    border: "border-l-4 border-l-amber-500 border-border",
    bg: "bg-amber-500/10",
    title: "text-amber-400",
  },
  caution: {
    border: "border-l-4 border-l-rose-500 border-border",
    bg: "bg-rose-500/10",
    title: "text-rose-400",
  },
};

function Mermaid({ source }: { source: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-border bg-card p-4 text-xs">
      <code>{source}</code>
    </pre>
  );
}

function parseBlocks(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: string[] = [];
  let current: string[] = [];
  let fence = false;
  const flush = () => {
    if (current.length) {
      blocks.push(current.join("\n"));
      current = [];
    }
  };
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (!fence) flush();
      current.push(line);
      fence = !fence;
      if (!fence) flush();
      continue;
    }
    if (fence) {
      current.push(line);
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const list = /^\s*(?:[-*+]\s+|\d+\.\s+)/.test(line);
    const prevList =
      current.length > 0 &&
      /^\s*(?:[-*+]\s+|\d+\.\s+)/.test(current[current.length - 1] || "");
    if (
      current.length &&
      !list &&
      !prevList &&
      !/^>/.test(line) &&
      !/^\|/.test(line) &&
      !/^#{1,6}\s/.test(line)
    )
      flush();
    current.push(line);
  }
  flush();
  return blocks;
}

export function DocMarkdownRenderer({
  markdown,
  content,
  hideFirstH1 = false,
  onNavigateDoc,
}: {
  markdown?: string;
  content?: string;
  hideFirstH1?: boolean;
  onNavigateDoc?: (slug: string, heading?: string) => void;
}) {
  const source = markdown ?? content ?? "";
  const [copied, setCopied] = useState<string | null>(null);

  const inline = (text: string): React.ReactNode[] =>
    text
      .split(
        /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|(?<![\w])\*[^*]+\*(?![\w])|(?<![\w])_[^_]+_(?![\w])|!?\[[^\]]*\]\([^)]+\))/g,
      )
      .filter(Boolean)
      .map((part, i) => {
        if (part.startsWith("!")) {
          const match = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
          const src = match && sanitizeDocUrl(match[2] || "");
          return src ? (
            <img
              key={i}
              src={src}
              alt={match?.[1] || ""}
              loading="lazy"
              className="my-4 max-w-full rounded-xl border border-border"
            />
          ) : null;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded-md border border-border/70 bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (
          (part.startsWith("**") && part.endsWith("**")) ||
          (part.startsWith("__") && part.endsWith("__"))
        ) {
          return (
            <strong key={i} className="font-semibold text-foreground">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (
          (part.startsWith("*") && part.endsWith("*")) ||
          (part.startsWith("_") && part.endsWith("_"))
        ) {
          return (
            <em key={i} className="italic text-foreground/90">
              {part.slice(1, -1)}
            </em>
          );
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const href = sanitizeDocUrl(link[2] || "");
          if (!href) return <span key={i}>{link[1]}</span>;
          if (
            (href.startsWith("?doc=") || href.startsWith("/docs/")) &&
            onNavigateDoc
          ) {
            const target = href.startsWith("?doc=")
              ? href.slice(5)
              : href.split("/").pop() || "";
            const [docPart, hashPart] = target.split("#");
            return (
              <button
                key={i}
                type="button"
                onClick={() => onNavigateDoc(docPart || "", hashPart)}
                className="font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              >
                {link[1]}
              </button>
            );
          }
          const isExternal = /^https?:\/\//i.test(href);
          return (
            <a
              key={i}
              href={href}
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noopener noreferrer" : undefined}
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {link[1]}
            </a>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      });

  const blocks = useMemo(() => {
    const cleaned = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    return parseBlocks(cleaned);
  }, [source]);

  let skippedFirstH1 = false;

  return (
    <div className="space-y-4 text-[15px] leading-7 text-foreground/90">
      {blocks.map((block, index) => {
        const text = block.trim();
        if (!text) return null;

        const fence = text.match(/^```(\w*)\n([\s\S]*?)\n```$/);
        if (fence) {
          return (
            <div
              key={index}
              className="my-5 overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex items-center justify-between border-b border-border bg-muted/60 px-3.5 py-1.5 text-xs font-mono text-muted-foreground">
                <span>{fence[1] || "text"}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(fence[2] || "");
                    setCopied(String(index));
                    setTimeout(() => setCopied(null), 1500);
                  }}
                  className="h-auto rounded px-2 py-0.5 text-xs font-normal hover:bg-background hover:text-foreground transition-colors focus-visible:ring-offset-0"
                >
                  {copied === String(index) ? "Copied" : "Copy"}
                </Button>
              </div>
              {fence[1] === "mermaid" ? (
                <Mermaid source={fence[2] || ""} />
              ) : (
                <pre className="overflow-x-auto p-4 text-xs sm:text-sm font-mono leading-relaxed text-foreground">
                  <code>{fence[2]}</code>
                </pre>
              )}
            </div>
          );
        }

        const callout = text.match(
          /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\n?([\s\S]*)$/i,
        );
        if (callout) {
          const kind = (callout[1] || "note").toLowerCase();
          const style = CALLOUT_STYLES[kind] ?? CALLOUT_STYLES["note"]!;
          const body = (callout[2] || "").replace(/^>\s?/gm, "");
          return (
            <aside
              key={index}
              role="note"
              data-callout={kind}
              className={`my-5 rounded-xl border p-4 sm:p-5 space-y-1.5 ${style.border} ${style.bg}`}
            >
              <div
                className={`text-xs font-mono uppercase tracking-wider font-semibold ${style.title}`}
              >
                {callout[1]}
              </div>
              <div className="text-sm leading-relaxed text-foreground/90">
                {inline(body)}
              </div>
            </aside>
          );
        }

        const heading = text.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
          const level = heading[1]?.length || 1;
          const title = heading[2] || "";
          if (hideFirstH1 && level === 1 && !skippedFirstH1) {
            skippedFirstH1 = true;
            return null;
          }
          const headingClasses: Record<number, string> = {
            1: "mt-8 mb-3 text-2xl font-bold tracking-tight text-foreground scroll-mt-24",
            2: "mt-10 mb-3 pb-2 border-b border-border/60 text-xl font-semibold tracking-tight text-foreground scroll-mt-24",
            3: "mt-6 mb-2 text-base font-semibold text-foreground scroll-mt-24",
            4: "mt-5 mb-2 text-sm font-semibold text-foreground scroll-mt-24",
            5: "mt-4 mb-1.5 text-sm font-medium text-foreground scroll-mt-24",
            6: "mt-4 mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground scroll-mt-24",
          };
          const Tag = `h${level}` as keyof React.JSX.IntrinsicElements;
          return (
            <Tag
              key={index}
              id={slug(title)}
              className={`${headingClasses[level]} scroll-mt-20`}
            >
              {inline(title)}
            </Tag>
          );
        }

        if (/^\|.+\|\n\|\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|/.test(text)) {
          const rows = text.split("\n").map((line) =>
            line
              .split("|")
              .slice(1, -1)
              .map((cell) => cell.trim()),
          );
          const header = rows[0] || [];
          return (
            <div
              key={index}
              className="my-5 overflow-x-auto rounded-xl border border-border"
            >
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    {header.map((cell, c) => (
                      <th
                        key={c}
                        className="px-3.5 py-2.5 font-semibold text-foreground whitespace-nowrap"
                      >
                        {inline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {rows.slice(2).map((row, r) => (
                    <tr key={r} className="hover:bg-muted/20">
                      {row.map((cell, c) => (
                        <td
                          key={`${r}-${c}`}
                          className="px-3.5 py-2.5 text-foreground/90"
                        >
                          {inline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const lines = text.split("\n");
        if (lines.every((line) => /^\s*(?:[-*+]\s+|\d+\.\s+)/.test(line))) {
          type ListItem = {
            ordered: boolean;
            indent: number;
            content: string;
            checkbox: boolean | null;
            children: ListItem[];
          };
          const roots: ListItem[] = [];
          const stack: ListItem[] = [];
          for (const rawLine of lines) {
            const m = rawLine.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
            if (!m) continue;
            const indent = m[1]?.length ?? 0;
            const ordered = /^\d+\./.test(m[2] || "");
            let content = m[3] || "";
            let checkbox: boolean | null = null;
            if (!ordered) {
              const check = content.match(/^\[([ xX])\]\s+(.*)$/);
              if (check) {
                checkbox = (check[1] || " ").toLowerCase() === "x";
                content = check[2] || "";
              }
            }
            const item: ListItem = {
              ordered,
              indent,
              content,
              checkbox,
              children: [],
            };
            while (stack.length && stack[stack.length - 1]!.indent >= indent) {
              stack.pop();
            }
            if (stack.length) {
              stack[stack.length - 1]!.children.push(item);
            } else {
              roots.push(item);
            }
            stack.push(item);
          }

          const renderItems = (
            items: ListItem[],
            ordered: boolean,
            keyPrefix: string,
          ): React.ReactNode => {
            const ListTag = ordered ? "ol" : "ul";
            return (
              <ListTag
                key={keyPrefix}
                className={
                  keyPrefix.includes("-")
                    ? `mt-1.5 ${ordered ? "list-decimal" : "list-disc"} pl-5 space-y-1`
                    : `my-4 ${ordered ? "list-decimal" : "list-disc"} pl-6 space-y-2`
                }
              >
                {items.map((item, idx) => (
                  <li
                    key={`${keyPrefix}-${idx}`}
                    className="pl-1 leading-7 text-foreground/90 marker:text-muted-foreground"
                  >
                    {item.checkbox !== null ? (
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.checkbox}
                          readOnly
                          className="rounded border-border"
                        />
                        <span>{inline(item.content)}</span>
                      </label>
                    ) : (
                      inline(item.content)
                    )}
                    {item.children.length > 0 &&
                      renderItems(
                        item.children,
                        item.children[0]!.ordered,
                        `${keyPrefix}-${idx}`,
                      )}
                  </li>
                ))}
              </ListTag>
            );
          };

          return renderItems(
            roots,
            roots[0]?.ordered ?? false,
            `list-${index}`,
          );
        }

        if (text.startsWith(">")) {
          return (
            <blockquote
              key={index}
              className="my-4 border-l-4 border-primary/50 pl-4 italic text-muted-foreground"
            >
              {inline(text.replace(/^>\s?/gm, ""))}
            </blockquote>
          );
        }

        if (/^(-{3,}|\*{3,})$/.test(text)) {
          return <hr key={index} className="my-8 border-border/70" />;
        }

        if (lines.length > 1) {
          return (
            <p key={index} className="leading-7 text-foreground/90">
              {lines.map((line, lIdx) => (
                <React.Fragment key={lIdx}>
                  {inline(line.replace(/\s{2,}$/, ""))}
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              ))}
            </p>
          );
        }

        return (
          <p key={index} className="leading-7 text-foreground/90">
            {inline(text)}
          </p>
        );
      })}
    </div>
  );
}
