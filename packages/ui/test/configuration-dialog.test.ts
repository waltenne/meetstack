import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfigurationDialog } from "../src/ConfigurationDialog.js";

describe("ConfigurationDialog", () => {
  it("renders nothing when closed", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConfigurationDialog, {
        open: false,
        onOpenChange: () => {},
        title: "Configurações",
        children: React.createElement("div", null, "Conteúdo"),
      }),
    );
    expect(html).toBe("");
  });

  it("renders without throwing when open without tabs", () => {
    expect(() =>
      renderToStaticMarkup(
        React.createElement(ConfigurationDialog, {
          open: true,
          onOpenChange: () => {},
          title: "Configurações",
          description: "Descrição",
          status: React.createElement("span", null, "Ativo"),
          footer: React.createElement("button", { type: "button" }, "Salvar"),
          children: React.createElement("div", null, "Conteúdo"),
        }),
      ),
    ).not.toThrow();
  });

  it("renders without throwing when open with Radix tabs, forceMount, and error indicators", () => {
    expect(() =>
      renderToStaticMarkup(
        React.createElement(ConfigurationDialog, {
          open: true,
          onOpenChange: () => {},
          title: "Módulo",
          defaultTab: "overview",
          isDirty: true,
          isSubmitting: false,
          tabs: [
            {
              id: "overview",
              label: "Visão geral",
              hasError: true,
              errorCount: 2,
              content: React.createElement("div", null, "Geral"),
            },
            {
              id: "availability",
              label: "Disponibilidade",
              content: React.createElement("div", null, "Disponibilidade"),
            },
          ],
        }),
      ),
    ).not.toThrow();
  });

  it("renders loading and feedback states without throwing", () => {
    expect(() =>
      renderToStaticMarkup(
        React.createElement(ConfigurationDialog, {
          open: true,
          onOpenChange: () => {},
          title: "Módulo",
          isLoading: true,
          errorMessage: "Erro ao carregar",
          successMessage: "Salvo",
          children: React.createElement("div", null, "Conteúdo"),
        }),
      ),
    ).not.toThrow();
  });
});
