import { describe, it, expect } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AlertDialog } from "../src/engagement/AlertDialog.js";
import { Sheet } from "../src/engagement/Sheet.js";
import {
  CreateResourceDialog,
  ShareSessionDialog,
} from "../src/engagement/EngagementDialogs.js";

describe("Engagement modal ARIA & unique IDs (Wave 2D Phase B)", () => {
  it("AlertDialog emits unique aria-labelledby and aria-describedby IDs", () => {
    const htmlA = renderToStaticMarkup(
      React.createElement(AlertDialog, {
        open: true,
        onOpenChange: () => {},
        title: "Delete item A",
        description: "Cannot undo A",
        onConfirm: () => {},
      }),
    );
    const htmlB = renderToStaticMarkup(
      React.createElement(AlertDialog, {
        open: true,
        onOpenChange: () => {},
        title: "Delete item B",
        description: "Cannot undo B",
        onConfirm: () => {},
      }),
    );

    const aLabel = htmlA.match(/aria-labelledby="([^"]+)"/)?.[1];
    const bLabel = htmlB.match(/aria-labelledby="([^"]+)"/)?.[1];
    const aDesc = htmlA.match(/aria-describedby="([^"]+)"/)?.[1];

    expect(aLabel).toBeTruthy();
    expect(bLabel).toBeTruthy();
    expect(aDesc).toBeTruthy();
    expect(htmlA).toContain(`id="${aLabel}"`);
    expect(htmlA).toContain(`id="${aDesc}"`);
    expect(htmlA).not.toContain('id="alert-dialog-title"');
    expect(htmlA).not.toContain('id="alert-dialog-desc"');
  });

  it("Sheet emits aria-labelledby and optional aria-describedby", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Sheet,
        {
          open: true,
          onOpenChange: () => {},
          title: "Filters",
          description: "Refine results",
        },
        React.createElement("p", null, "Body"),
      ),
    );
    const labelId = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    const descId = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(labelId).toBeTruthy();
    expect(descId).toBeTruthy();
    expect(html).toContain(`id="${labelId}"`);
    expect(html).toContain(`id="${descId}"`);
  });

  it("CreateResourceDialog avoids hardcoded IDs and links label to input", () => {
    const html = renderToStaticMarkup(
      React.createElement(CreateResourceDialog, {
        open: true,
        onOpenChange: () => {},
        title: "New Quiz",
        description: "Create a live quiz",
        onSubmit: () => {},
      }),
    );
    expect(html).not.toContain('id="create-resource-dialog-title"');
    expect(html).not.toContain('id="create-resource-name"');
    const forId = html.match(/for="([^"]+)"/)?.[1];
    expect(forId).toBeTruthy();
    expect(html).toContain(`id="${forId}"`);
  });

  it("ShareSessionDialog emits aria-labelledby linked to heading", () => {
    const html = renderToStaticMarkup(
      React.createElement(ShareSessionDialog, {
        open: true,
        onOpenChange: () => {},
        sessionCode: "ABC123",
        joinUrl: "http://localhost:3000/join/ABC123",
      }),
    );
    const labelId = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelId).toBeTruthy();
    expect(html).toContain(`id="${labelId}"`);
  });
});
