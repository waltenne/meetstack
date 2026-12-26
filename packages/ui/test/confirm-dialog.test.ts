import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmDialog } from "../src/ConfirmDialog.js";

describe("ConfirmDialog", () => {
  it("renders without throwing DialogPortal context errors when closed or open", () => {
    const closedHtml = renderToStaticMarkup(
      React.createElement(ConfirmDialog, {
        open: false,
        onOpenChange: () => {},
        title: "Delete item?",
        description: "This action cannot be undone.",
        variant: "destructive",
        onConfirm: () => {},
      }),
    );
    expect(closedHtml).toBe("");

    expect(() =>
      renderToStaticMarkup(
        React.createElement(ConfirmDialog, {
          open: true,
          onOpenChange: () => {},
          title: "Delete item?",
          description: "This action cannot be undone.",
          variant: "destructive",
          onConfirm: () => {},
        }),
      ),
    ).not.toThrow();
  });
});
