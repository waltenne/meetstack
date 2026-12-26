import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import {
  AlertDialog,
  Sheet,
  CreateResourceDialog,
  ShareSessionDialog,
} from "../src/engagement/index.js";

const r = renderToStaticMarkup;

describe("AlertDialog", () => {
  describe("when open=false", () => {
    it("returns null/empty HTML", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: false,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          onConfirm: () => {},
        }),
      );
      expect(html).toBe("");
    });
  });

  describe("when open=true", () => {
    it("renders role=alertdialog", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain('role="alertdialog"');
    });

    it("links title via aria-labelledby and unique id", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          onConfirm: () => {},
        }),
      );
      const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
      expect(id).toBeTruthy();
      expect(html).toContain(`id="${id}"`);
    });

    it("links description via aria-describedby and unique id", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          onConfirm: () => {},
        }),
      );
      const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
      expect(id).toBeTruthy();
      expect(html).toContain(`id="${id}"`);
    });

    it("default button labels Confirmar / Cancelar", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("Confirmar");
      expect(html).toContain("Cancelar");
    });

    it("variant=danger adds destructive class", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          variant: "danger",
          confirmLabel: "OK",
          cancelLabel: "Canc",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("destructive");
    });

    it("loading state renders ...", () => {
      const html = r(
        React.createElement(AlertDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "d",
          loading: true,
          confirmLabel: "OK",
          cancelLabel: "Canc",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("...");
    });
  });
});

describe("Sheet", () => {
  describe("when open=false", () => {
    it("returns null/empty HTML", () => {
      const html = r(
        React.createElement(Sheet, {
          open: false,
          onOpenChange: () => {},
          title: "t",
          onConfirm: () => {},
        }),
      );
      expect(html).toBe("");
    });
  });

  describe("when open=true", () => {
    it("renders SIZE_CLASSES sm->max-w-sm, md->max-w-md, lg->max-w-xl", () => {
      const htmlSm = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          size: "sm",
          onConfirm: () => {},
        }),
      );
      const htmlMd = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          size: "md",
          onConfirm: () => {},
        }),
      );
      const htmlLg = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          size: "lg",
          onConfirm: () => {},
        }),
      );
      expect(htmlSm).toContain("max-w-sm");
      expect(htmlMd).toContain("max-w-md");
      expect(htmlLg).toContain("max-w-xl");
    });

    it("renders side classes", () => {
      const htmlRight = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          side: "right",
          onConfirm: () => {},
        }),
      );
      const htmlLeft = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          side: "left",
          onConfirm: () => {},
        }),
      );
      expect(htmlRight).toContain("border-l");
      expect(htmlLeft).toContain("border-r");
    });

    it("close button aria-label=Close", () => {
      const html = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain('aria-label="Close"');
    });

    it("renders title", () => {
      const html = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("text-base font-semibold text-foreground");
    });

    it("renders description when provided", () => {
      const html = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          description: "desc",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("desc");
    });

    it("renders footer when provided", () => {
      const html = r(
        React.createElement(Sheet, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          footer: React.createElement("span", null, "footer"),
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("footer");
    });
  });
});

describe("CreateResourceDialog", () => {
  describe("when open=false", () => {
    it("returns null/empty HTML", () => {
      const html = r(
        React.createElement(CreateResourceDialog, {
          open: false,
          onOpenChange: () => {},
          title: "t",
          onSubmit: () => {},
        }),
      );
      expect(html).toBe("");
    });
  });

  describe("when open=true", () => {
    it("links title via aria-labelledby and unique id", () => {
      const html = r(
        React.createElement(CreateResourceDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          onSubmit: () => {},
        }),
      );
      const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
      expect(id).toBeTruthy();
      expect(html).toContain(`id="${id}"`);
    });

    it("renders nameLabel", () => {
      const html = r(
        React.createElement(CreateResourceDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          nameLabel: "Nome",
          onSubmit: () => {},
        }),
      );
      expect(html).toContain("Nome");
    });

    it("renders submitLabel", () => {
      const html = r(
        React.createElement(CreateResourceDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          submitLabel: "Criar e abrir",
          onSubmit: () => {},
        }),
      );
      expect(html).toContain("Criar e abrir");
    });

    it("renders cancelLabel", () => {
      const html = r(
        React.createElement(CreateResourceDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          cancelLabel: "Cancelar",
          onSubmit: () => {},
        }),
      );
      expect(html).toContain("Cancelar");
    });
  });
});

describe("ShareSessionDialog", () => {
  describe("when open=false", () => {
    it("returns null/empty HTML", () => {
      const html = r(
        React.createElement(ShareSessionDialog, {
          open: false,
          onOpenChange: () => {},
          title: "t",
          sessionCode: "code",
          joinUrl: "url",
          onConfirm: () => {},
        }),
      );
      expect(html).toBe("");
    });
  });

  describe("when open=true", () => {
    it("renders title", () => {
      const html = r(
        React.createElement(ShareSessionDialog, {
          open: true,
          onOpenChange: () => {},
          title: "Compartilhar sessão ao vivo",
          sessionCode: "code",
          joinUrl: "url",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("Compartilhar sessão ao vivo");
    });

    it("renders sessionCode", () => {
      const html = r(
        React.createElement(ShareSessionDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          sessionCode: "ABC123",
          joinUrl: "url",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("ABC123");
    });

    it("renders copyLabel / Copy button", () => {
      const html = r(
        React.createElement(ShareSessionDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          sessionCode: "code",
          joinUrl: "https://example.com",
          copyLabel: "Copiar",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("Copiar");
    });

    it("renders openStageLabel", () => {
      const html = r(
        React.createElement(ShareSessionDialog, {
          open: true,
          onOpenChange: () => {},
          title: "t",
          sessionCode: "code",
          joinUrl: "url",
          stageUrl: "https://stage.example.com",
          openStageLabel: "Abrir Telão",
          onConfirm: () => {},
        }),
      );
      expect(html).toContain("Abrir Telão");
    });
  });
});
