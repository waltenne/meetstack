import React, { useEffect, useId, useState } from "react";
import mermaid from "mermaid";
import { cn } from "./cn.js";

let mermaidInitialized = false;

function MermaidBlock({ code }: { code: string }) {
  const uid = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    if (!mermaidInitialized) {
      mermaid.initialize({
        startOnLoad: false,
        theme: "dark",
        securityLevel: "strict",
      });
      mermaidInitialized = true;
    }
    mermaid
      .render(`mermaid-${uid}`, code)
      .then(({ svg: rendered }) => {
        if (!cancelled) {
          setSvg(rendered);
          setError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [code, uid]);

  if (error) {
    return (
      <pre className="my-4 p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 overflow-x-auto">
        <code>{code}</code>
      </pre>
    );
  }

  return (
    <div
      className="my-4 p-4 rounded-xl border border-zinc-800 bg-zinc-950/80 overflow-x-auto flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export interface SlideMarkdownRendererProps {
  content?: string;
  size?: "stage" | "remote" | "audience";
  className?: string;
  accentColor?: "blue" | "violet" | "emerald" | "sage" | "teal" | "terracotta";
}

function renderInline(text: string, accentColor: string): React.ReactNode[] {
  // Regex matches: **bold**, `code`, *italic*
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      const boldText = part.slice(2, -2);
      return (
        <strong
          key={i}
          className={cn(
            "font-semibold text-white",
            (accentColor === "blue" || accentColor === "teal") &&
              "text-teal-300",
            (accentColor === "violet" || accentColor === "terracotta") &&
              "text-amber-200",
            (accentColor === "emerald" || accentColor === "sage") &&
              "text-emerald-200",
          )}
        >
          {boldText}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      const codeText = part.slice(1, -1);
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-zinc-800 text-teal-300 font-mono text-[0.9em] border border-zinc-700/60"
        >
          {codeText}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
      return (
        <em key={i} className="italic text-zinc-300">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

export function SlideMarkdownRenderer({
  content = "",
  size = "stage",
  className,
  accentColor = "blue",
}: SlideMarkdownRendererProps) {
  if (!content || !content.trim()) return null;

  const lines = content.split("\n");
  const nodes: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let codeLang = "";
  let listBuffer: { type: "ul" | "ol"; items: string[] } | null = null;
  let tableBuffer: string[] = [];

  const flushTable = () => {
    if (tableBuffer.length < 2) {
      tableBuffer = [];
      return;
    }
    const parseRow = (row: string) =>
      row
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());

    const headers = parseRow(tableBuffer[0] || "");
    const isSeparator = (row: string) =>
      /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(row.trim());
    const bodyRows = tableBuffer
      .slice(isSeparator(tableBuffer[1] || "") ? 2 : 1)
      .map(parseRow);

    nodes.push(
      <div
        key={`table-${nodes.length}`}
        className="my-4 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/60"
      >
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900/80">
              {headers.map((h, idx) => (
                <th
                  key={idx}
                  className="px-3.5 py-2.5 font-semibold text-zinc-200 whitespace-nowrap"
                >
                  {renderInline(h, accentColor)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {bodyRows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-zinc-900/40 transition-colors">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3.5 py-2.5 text-zinc-300">
                    {renderInline(cell, accentColor)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
    tableBuffer = [];
  };

  const flushList = () => {
    if (!listBuffer) return;
    const isStage = size === "stage";
    const isRemote = size === "remote";

    if (listBuffer.type === "ul") {
      nodes.push(
        <ul
          key={`ul-${nodes.length}`}
          className={cn(
            "space-y-3 my-4",
            isStage && "space-y-4 my-6",
            isRemote && "space-y-1.5 my-2",
          )}
        >
          {listBuffer.items.map((item, idx) => (
            <li
              key={idx}
              className={cn(
                "flex items-start gap-3.5 text-zinc-200",
                isStage && "text-2xl leading-relaxed gap-4",
                isRemote && "text-xs leading-normal gap-2",
                size === "audience" && "text-sm leading-relaxed gap-2.5",
              )}
            >
              <span
                className={cn(
                  "rounded-full shrink-0 mt-2.5",
                  isStage ? "w-2.5 h-2.5 mt-3" : "w-1.5 h-1.5",
                  accentColor === "blue" &&
                    "bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.5)]",
                  accentColor === "violet" &&
                    "bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.5)]",
                  accentColor === "emerald" &&
                    "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]",
                )}
              />
              <span className="flex-1">{renderInline(item, accentColor)}</span>
            </li>
          ))}
        </ul>,
      );
    } else {
      nodes.push(
        <ol
          key={`ol-${nodes.length}`}
          className={cn(
            "space-y-3 my-4",
            isStage && "space-y-4 my-6",
            isRemote && "space-y-1.5 my-2",
          )}
        >
          {listBuffer.items.map((item, idx) => (
            <li
              key={idx}
              className={cn(
                "flex items-start gap-3.5 text-zinc-200",
                isStage && "text-2xl leading-relaxed gap-4",
                isRemote && "text-xs leading-normal gap-2",
                size === "audience" && "text-sm leading-relaxed gap-2.5",
              )}
            >
              <span
                className={cn(
                  "rounded-md font-mono font-bold flex items-center justify-center shrink-0",
                  isStage ? "w-8 h-8 text-base mt-1" : "w-5 h-5 text-xs",
                  accentColor === "blue" &&
                    "bg-blue-500/20 text-blue-400 border border-blue-500/30",
                  accentColor === "violet" &&
                    "bg-purple-500/20 text-purple-400 border border-purple-500/30",
                  accentColor === "emerald" &&
                    "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
                )}
              >
                {idx + 1}
              </span>
              <span className="flex-1">{renderInline(item, accentColor)}</span>
            </li>
          ))}
        </ol>,
      );
    }
    listBuffer = null;
  };

  const flushCode = () => {
    if (!inCodeBlock) return;
    const code = codeBuffer.join("\n");
    if (codeLang.toLowerCase() === "mermaid") {
      nodes.push(<MermaidBlock key={`mermaid-${nodes.length}`} code={code} />);
      codeBuffer = [];
      codeLang = "";
      inCodeBlock = false;
      return;
    }
    const isStage = size === "stage";
    nodes.push(
      <div
        key={`code-${nodes.length}`}
        className={cn(
          "rounded-xl border border-zinc-800 bg-zinc-950/90 overflow-hidden my-4 shadow-xl",
          isStage && "rounded-2xl border-zinc-700 my-8 shadow-2xl",
        )}
      >
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800/80 bg-zinc-900/50">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          </div>
          {codeLang && (
            <span className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
              {codeLang}
            </span>
          )}
        </div>
        <pre
          className={cn(
            "p-4 font-mono text-zinc-200 overflow-x-auto",
            isStage
              ? "text-2xl leading-relaxed p-6"
              : "text-xs p-3 leading-snug",
          )}
        >
          <code>{code}</code>
        </pre>
      </div>,
    );
    codeBuffer = [];
    codeLang = "";
    inCodeBlock = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i] ?? "";
    const line = rawLine.trimEnd();

    // Check code blocks
    if (line.startsWith("```")) {
      if (inCodeBlock) {
        flushCode();
      } else {
        flushList();
        inCodeBlock = true;
        codeLang = line.slice(3).trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(rawLine);
      continue;
    }

    // Markdown table rows
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      flushList();
      tableBuffer.push(line);
      continue;
    }
    flushTable();

    // Unordered list
    if (line.startsWith("- ") || line.startsWith("* ")) {
      const itemText = line.slice(2).trim();
      if (!listBuffer || listBuffer.type !== "ul") {
        flushList();
        listBuffer = { type: "ul", items: [] };
      }
      listBuffer.items.push(itemText);
      continue;
    }

    // Ordered list: e.g. "1. " or "2. " (linear-time parse, no backtracking)
    const dotIdx = line.indexOf(". ");
    if (
      dotIdx > 0 &&
      dotIdx <= 6 &&
      /^\d+$/.test(line.slice(0, dotIdx)) &&
      line.slice(dotIdx + 2).trim().length > 0
    ) {
      const itemText = line.slice(dotIdx + 2).trim();
      if (!listBuffer || listBuffer.type !== "ol") {
        flushList();
        listBuffer = { type: "ol", items: [] };
      }
      listBuffer.items.push(itemText);
      continue;
    }

    // If non-list line, flush list first
    flushList();

    if (!line.trim()) {
      continue;
    }

    // Headings
    if (line.startsWith("# ")) {
      const text = line.slice(2).trim();
      nodes.push(
        <h1
          key={`h1-${i}`}
          className={cn(
            "font-extrabold tracking-tight text-white mb-4",
            size === "stage" && "text-4xl lg:text-5xl mb-4 leading-tight",
            size === "remote" && "text-base font-bold mb-2",
            size === "audience" && "text-xl font-bold mb-3",
          )}
        >
          {renderInline(text, accentColor)}
        </h1>,
      );
    } else if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      nodes.push(
        <h2
          key={`h2-${i}`}
          className={cn(
            "font-bold tracking-tight text-zinc-100 mb-3",
            size === "stage" && "text-3xl mb-3 leading-snug",
            size === "remote" && "text-sm font-semibold mb-1.5",
            size === "audience" && "text-lg font-semibold mb-2",
          )}
        >
          {renderInline(text, accentColor)}
        </h2>,
      );
    } else if (line.startsWith("### ")) {
      const text = line.slice(4).trim();
      nodes.push(
        <h3
          key={`h3-${i}`}
          className={cn(
            "font-semibold tracking-normal text-blue-400 mb-2",
            size === "stage" && "text-2xl mb-3 text-blue-300",
            size === "remote" && "text-xs font-semibold mb-1 text-blue-400",
            size === "audience" && "text-base font-semibold mb-2 text-blue-400",
          )}
        >
          {renderInline(text, accentColor)}
        </h3>,
      );
    } else if (line.startsWith("> ")) {
      const text = line.slice(2).trim();
      nodes.push(
        <blockquote
          key={`quote-${i}`}
          className={cn(
            "border-l-4 border-blue-500 pl-4 py-1 italic text-zinc-300 my-3 bg-zinc-900/40 rounded-r-lg",
            size === "stage" && "text-2xl pl-5 py-2 border-l-4 my-4",
            size === "remote" && "text-xs pl-2.5 my-1.5",
            size === "audience" && "text-sm pl-3 my-2",
          )}
        >
          {renderInline(text, accentColor)}
        </blockquote>,
      );
    } else {
      nodes.push(
        <p
          key={`p-${i}`}
          className={cn(
            "leading-relaxed text-zinc-300 mb-3",
            size === "stage" && "text-2xl leading-relaxed mb-4 font-normal",
            size === "remote" && "text-xs leading-normal mb-1.5",
            size === "audience" && "text-sm leading-relaxed mb-3",
          )}
        >
          {renderInline(line, accentColor)}
        </p>,
      );
    }
  }

  flushList();
  flushCode();

  return <div className={cn("slide-markdown-content", className)}>{nodes}</div>;
}
