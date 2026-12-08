import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import {
  AudienceShell,
  EngagementCatalogHeader,
  EngagementEmptyState,
  EngagementResourceCard,
  EngagementResourceTable,
  LiveControlRoomShell,
  StageShell,
  StudioHeader,
  StudioPreviewFrame,
  StudioSaveIndicator,
  StudioShell,
  StudioToolbar,
  StudioUnsavedChangesGuard,
} from "../src/engagement/index.js";

const r = renderToStaticMarkup;

describe("Studio Foundation — Shells, Catalog & Live Experience", () => {
  it("renders StudioSaveIndicator for non-idle states and omits idle", () => {
    expect(
      r(React.createElement(StudioSaveIndicator, { saveState: "idle" })),
    ).toBe("");
    const saving = r(
      React.createElement(StudioSaveIndicator, { saveState: "saving" }),
    );
    expect(saving).toContain('role="status"');
    expect(saving).toContain("Salvando...");
    const saved = r(
      React.createElement(StudioSaveIndicator, { saveState: "saved" }),
    );
    expect(saved).toContain("Salvo");
    const err = r(
      React.createElement(StudioSaveIndicator, { saveState: "error" }),
    );
    expect(err).toContain("Falha ao salvar");
  });

  it("renders StudioHeader with title, status badge, save state, and action buttons", () => {
    const html = r(
      React.createElement(StudioHeader, {
        title: "Word Cloud Demo",
        subtitle: "Word Cloud Studio",
        statusLabel: "Publicado",
        saveState: "saved",
        onBack: () => {},
        onSave: () => {},
        onPublish: () => {},
        onRunSession: () => {},
      }),
    );
    expect(html).toContain("Word Cloud Demo");
    expect(html).toContain("Word Cloud Studio");
    expect(html).toContain("Publicado");
    expect(html).toContain("Salvar");
    expect(html).toContain("Publicar");
    expect(html).toContain("Iniciar sessão");
  });

  it("renders StudioShell with 3 panes, resize separators, and toolbar/footer", () => {
    const html = r(
      React.createElement(StudioShell, {
        header: React.createElement("div", null, "HEADER"),
        toolbar: React.createElement(StudioToolbar, { children: "TOOLBAR" }),
        sidebar: React.createElement("div", null, "SIDEBAR"),
        canvas: React.createElement("div", null, "CANVAS"),
        inspector: React.createElement("div", null, "INSPECTOR"),
        footer: React.createElement("div", null, "FOOTER"),
        sidebarTitle: "Perguntas",
        inspectorTitle: "Propriedades",
      }),
    );
    expect(html).toContain('data-testid="studio-shell"');
    expect(html).toContain('data-testid="studio-sidebar"');
    expect(html).toContain('data-testid="studio-canvas"');
    expect(html).toContain('data-testid="studio-inspector"');
    expect(html).toContain('role="separator"');
    expect(html).toContain("TOOLBAR");
    expect(html).toContain("FOOTER");
  });

  it("renders StudioUnsavedChangesGuard dialog when open", () => {
    expect(
      r(
        React.createElement(StudioUnsavedChangesGuard, {
          hasUnsavedChanges: true,
          open: false,
          onOpenChange: () => {},
          onDiscard: () => {},
        }),
      ),
    ).toBe("");
    const html = r(
      React.createElement(StudioUnsavedChangesGuard, {
        hasUnsavedChanges: true,
        open: true,
        onOpenChange: () => {},
        onDiscard: () => {},
      }),
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("Alterações não salvas");
  });

  it("renders StudioPreviewFrame for both stage and audience targets", () => {
    const stageHtml = r(
      React.createElement(StudioPreviewFrame, {
        target: "stage",
        onTargetChange: () => {},
        children: React.createElement("div", null, "Stage Preview"),
      }),
    );
    expect(stageHtml).toContain('role="tablist"');
    expect(stageHtml).toContain("Stage Preview");
    expect(stageHtml).toContain("aspect-video");

    const audienceHtml = r(
      React.createElement(StudioPreviewFrame, {
        target: "audience",
        onTargetChange: () => {},
        children: React.createElement("div", null, "Mobile Preview"),
      }),
    );
    expect(audienceHtml).toContain("Mobile Preview");
    expect(audienceHtml).toContain("max-w-[340px]");
  });

  it("renders EngagementCatalogHeader, Card, Table, and EmptyState", () => {
    const headerHtml = r(
      React.createElement(EngagementCatalogHeader, {
        title: "Catálogo",
        description: "Descrição",
        onCreate: () => {},
        searchQuery: "abc",
        onSearchChange: () => {},
        viewMode: "grid",
        onViewModeChange: () => {},
      }),
    );
    expect(headerHtml).toContain("Catálogo");
    expect(headerHtml).toContain('aria-label="Grid view"');
    expect(headerHtml).toContain('aria-label="Table view"');

    const cardHtml = r(
      React.createElement(EngagementResourceCard, {
        title: "Card 1",
        subtitle: "Sub",
        statusLabel: "Publicado",
        preview: React.createElement("div", null, "THUMB"),
        onOpen: () => {},
      }),
    );
    expect(cardHtml).toContain("Card 1");
    expect(cardHtml).toContain("THUMB");

    const tableHtml = r(
      React.createElement(
        EngagementResourceTable<{ id: string; name: string }>,
        {
          items: [{ id: "1", name: "Row 1" }],
          keyExtractor: (item) => item.id,
          columns: [
            {
              key: "name",
              header: "Nome",
              render: (item) => item.name,
            },
          ],
        },
      ),
    );
    expect(tableHtml).toContain("Row 1");

    const emptyHtml = r(
      React.createElement(EngagementEmptyState, {
        title: "Vazio",
        description: "Crie o primeiro",
        actionLabel: "Novo",
        onAction: () => {},
      }),
    );
    expect(emptyHtml).toContain("Vazio");
    expect(emptyHtml).toContain("Novo");
  });

  it("renders LiveControlRoomShell, StageShell, and AudienceShell", () => {
    const lcr = r(
      React.createElement(LiveControlRoomShell, {
        title: "Sessão Live",
        sessionCode: "ABC123",
        statusLabel: "Ao vivo",
        connected: true,
        participantCount: 42,
        onShare: () => {},
        onOpenStage: () => {},
        onEndSession: () => {},
        children: React.createElement("div", null, "CONTROLS"),
      }),
    );
    expect(lcr).toContain('data-testid="live-control-room"');
    expect(lcr).toContain("ABC123");
    expect(lcr).toContain("42");

    const stage = r(
      React.createElement(StageShell, {
        title: "Telão",
        sessionCode: "ABC123",
        children: React.createElement("div", null, "STAGE CONTENT"),
      }),
    );
    expect(stage).toContain('data-testid="stage-shell"');
    expect(stage).toContain("STAGE CONTENT");

    const audience = r(
      React.createElement(AudienceShell, {
        title: "Participante",
        connected: false,
        children: React.createElement("div", null, "AUDIENCE CONTENT"),
      }),
    );
    expect(audience).toContain('data-testid="audience-shell"');
    expect(audience).toContain("Offline");
    expect(audience).toContain("AUDIENCE CONTENT");
  });
});
