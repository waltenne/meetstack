/// <reference types="vite/client" />

export type DocCategory =
  "overview" | "organizer-guide" | "technical-reference";

export interface DocEntry {
  id: string;
  category: DocCategory;
  repoPath: {
    "pt-BR": string;
    en: string;
  };
  title: {
    "pt-BR": string;
    en: string;
  };
}

const rawDocs = import.meta.glob("../../../../docs/published/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const DOC_CATEGORIES: Array<{
  id: DocCategory;
  label: { "pt-BR": string; en: string };
}> = [
  {
    id: "organizer-guide",
    label: { "pt-BR": "Guia do organizador", en: "Organizer Guide" },
  },
  {
    id: "technical-reference",
    label: { "pt-BR": "Referência técnica", en: "Technical Reference" },
  },
];

export const PUBLISHED_DOCS: DocEntry[] = [
  {
    id: "overview",
    category: "overview",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/overview.md",
      en: "docs/published/en/overview.md",
    },
    title: {
      "pt-BR": "Visão geral",
      en: "Overview",
    },
  },
  {
    id: "live-presentations",
    category: "organizer-guide",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/live-presentations.md",
      en: "docs/published/en/live-presentations.md",
    },
    title: {
      "pt-BR": "Apresentações ao vivo",
      en: "Live Presentations",
    },
  },
  {
    id: "live-raffle",
    category: "organizer-guide",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/live-raffle.md",
      en: "docs/published/en/live-raffle.md",
    },
    title: {
      "pt-BR": "Sorteios ao vivo",
      en: "Live Raffle",
    },
  },
  {
    id: "live-interactions",
    category: "organizer-guide",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/live-interactions.md",
      en: "docs/published/en/live-interactions.md",
    },
    title: {
      "pt-BR": "Live Quiz & Word Cloud",
      en: "Live Quiz & Word Cloud",
    },
  },
  {
    id: "mascot-racer",
    category: "organizer-guide",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/mascot-racer.md",
      en: "docs/published/en/mascot-racer.md",
    },
    title: {
      "pt-BR": "Mascot Racer",
      en: "Mascot Racer",
    },
  },
  {
    id: "crm-guide",
    category: "organizer-guide",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/crm-guide.md",
      en: "docs/published/en/crm-guide.md",
    },
    title: {
      "pt-BR": "CRM de Eventos",
      en: "Event CRM",
    },
  },
  {
    id: "architecture-overview",
    category: "technical-reference",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/architecture-overview.md",
      en: "docs/published/en/architecture-overview.md",
    },
    title: {
      "pt-BR": "Arquitetura",
      en: "Architecture",
    },
  },
  {
    id: "infrastructure-dr",
    category: "technical-reference",
    repoPath: {
      "pt-BR": "docs/published/pt-BR/infrastructure-dr.md",
      en: "docs/published/en/infrastructure-dr.md",
    },
    title: {
      "pt-BR": "Infraestrutura e recuperação",
      en: "Infrastructure & Recovery",
    },
  },
];

export function getDocContent(
  docId: string,
  lang: string,
): { content: string; actualLang: "pt-BR" | "en"; isFallback: boolean } {
  const normalizedLang: "pt-BR" | "en" = lang.startsWith("en") ? "en" : "pt-BR";
  const primaryKey = `../../../../docs/published/${normalizedLang}/${docId}.md`;
  if (rawDocs[primaryKey]) {
    return {
      content: rawDocs[primaryKey],
      actualLang: normalizedLang,
      isFallback: false,
    };
  }
  const fallbackLang: "pt-BR" | "en" = normalizedLang === "en" ? "pt-BR" : "en";
  const fallbackKey = `../../../../docs/published/${fallbackLang}/${docId}.md`;
  return {
    content: rawDocs[fallbackKey] || "# Document not found",
    actualLang: fallbackLang,
    isFallback: true,
  };
}
