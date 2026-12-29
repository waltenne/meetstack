import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dialogSource = fs.readFileSync(
  path.resolve(import.meta.dirname, "../AdminSearchDialog.tsx"),
  "utf8",
);

describe("AdminSearchDialog focus return contract", () => {
  it("captures previous activeElement when transitioning from closed to open", () => {
    expect(dialogSource).toContain("previousFocusRef");
    expect(dialogSource).toContain("wasOpenRef");
    expect(dialogSource).toContain("if (open && !wasOpenRef.current)");
    expect(dialogSource).toContain(
      "document.activeElement instanceof HTMLElement",
    );
  });

  it("restores focus to previous element (with admin-search-trigger fallback) on close", () => {
    expect(dialogSource).toContain("else if (!open && wasOpenRef.current)");
    expect(dialogSource).toContain("previousFocusRef.current.isConnected");
    expect(dialogSource).toContain('[data-testid="admin-search-trigger"]');
    expect(dialogSource).toContain(
      "requestAnimationFrame(() => target?.focus())",
    );
  });
});
