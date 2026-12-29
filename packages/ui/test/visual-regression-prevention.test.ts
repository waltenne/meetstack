import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import {
  Button,
  EmptyState,
  EngagementEmptyState,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from "../src/index.js";

const r = renderToStaticMarkup;

describe("Wave 2D Visual Regression Prevention", () => {
  describe("Button compact variants", () => {
    it("supports xs (28px / h-7) without altering default size", () => {
      const xsHtml = r(
        React.createElement(Button, { size: "xs", variant: "ghost" }, "Ativos"),
      );
      const defaultHtml = r(React.createElement(Button, null, "Default"));

      expect(xsHtml).toContain("h-7");
      expect(xsHtml).toContain("px-3");
      expect(xsHtml).toContain("text-xs");
      expect(xsHtml).not.toContain("bg-primary");
      expect(xsHtml).toContain("focus-visible:ring-2");

      expect(defaultHtml).toContain("h-9");
      expect(defaultHtml).toContain("bg-primary");
    });

    it("supports 2xs (24px / h-6) for compact filter buttons", () => {
      const html = r(
        React.createElement(Button, { size: "2xs", variant: "ghost" }, "Todas"),
      );

      expect(html).toContain("h-6");
      expect(html).toContain("px-2.5");
      expect(html).toContain("text-xs");
      expect(html).not.toContain("bg-primary");
    });

    it("renders ghost tab button with transparent inactive contrast tokens", () => {
      const html = r(
        React.createElement(
          Button,
          {
            role: "tab",
            "aria-selected": false,
            variant: "ghost",
            size: "xs",
            className:
              "text-muted-foreground hover:text-foreground hover:bg-transparent",
          },
          "Desativados",
        ),
      );

      expect(html).toContain('role="tab"');
      expect(html).toContain('aria-selected="false"');
      expect(html).toContain("text-muted-foreground");
      expect(html).not.toContain("bg-primary");
      expect(html).toContain("h-7");
    });
  });

  describe("Tabs token contrast & keyboard focus", () => {
    it("renders TabsTrigger with active card/foreground tokens and focus-visible ring", () => {
      const html = r(
        React.createElement(
          Tabs,
          { defaultValue: "a" },
          React.createElement(
            TabsList,
            null,
            React.createElement(TabsTrigger, { value: "a" }, "Ativas"),
            React.createElement(TabsTrigger, { value: "b" }, "Arquivadas"),
          ),
        ),
      );

      expect(html).toContain("data-[state=active]:bg-card");
      expect(html).toContain("data-[state=active]:text-foreground");
      expect(html).toContain("focus-visible:ring-2");
      expect(html).toContain("bg-muted");
      expect(html).toContain("text-muted-foreground");
    });
  });

  describe("EmptyState & EngagementEmptyState parity", () => {
    it("renders EngagementEmptyState with compact spacing and sm action button", () => {
      const html = r(
        React.createElement(EngagementEmptyState, {
          title: "Crie sua primeira nuvem de palavras",
          description: "Faça uma pergunta aberta.",
          actionLabel: "Nova nuvem",
          onAction: () => {},
        }),
      );

      expect(html).toContain("rounded-xl");
      expect(html).toContain("bg-card/60");
      expect(html).toContain("text-sm font-semibold");
      expect(html).toContain("h-8");
      expect(html).toContain("Nova nuvem");
    });

    it("preserves canonical EmptyState defaults for general views", () => {
      const html = r(
        React.createElement(EmptyState, {
          title: "Sem itens",
          description: "Descrição padrão.",
        }),
      );

      expect(html).toContain("rounded-lg");
      expect(html).toContain("bg-card/50");
      expect(html).toContain("text-base font-semibold");
    });
  });

  describe("Select inline toolbar responsiveness", () => {
    it("allows wrapperClassName='w-auto' to prevent wrapping in 390px toolbars", () => {
      const html = r(
        React.createElement(
          Select,
          { wrapperClassName: "w-auto", "aria-label": "Filtrar" },
          React.createElement("option", { value: "" }, "Todas as edições"),
        ),
      );

      expect(html).toContain("w-auto");
      expect(html).not.toContain('class="relative w-full"');
    });
  });
});
