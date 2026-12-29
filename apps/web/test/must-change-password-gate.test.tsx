import { describe, it, expect } from "vitest";
import { Suspense, lazy } from "react";
import { renderToStaticMarkup } from "react-dom/server";

describe("MustChangePasswordGate async lazy-loading fail-closed behavior", () => {
  it("renders only the Suspense fallback while the gate chunk is pending and never renders protected routes", () => {
    // Mirrors App.tsx section 4.5 inside the root <Suspense> boundary.
    let resolveChunk: ((mod: { default: () => null }) => void) | null = null;
    const PendingGate = lazy(
      () =>
        new Promise<{ default: () => null }>((resolve) => {
          resolveChunk = resolve;
        }),
    );

    const renderWithAuth = (mustChangePassword: boolean) => {
      const content = mustChangePassword ? (
        <PendingGate />
      ) : (
        <div data-testid="protected-workspace">Protected Workspace</div>
      );

      return renderToStaticMarkup(
        <Suspense
          fallback={<div data-testid="app-loading-fallback">Loading...</div>}
        >
          {content}
        </Suspense>,
      );
    };

    const blockedHtml = renderWithAuth(true);
    expect(blockedHtml).toContain("app-loading-fallback");
    expect(blockedHtml).not.toContain("protected-workspace");
    expect(blockedHtml).not.toContain("Protected Workspace");

    // Clean up unresolved promise reference.
    if (resolveChunk) {
      (resolveChunk as (mod: { default: () => null }) => void)({
        default: () => null,
      });
    }
  });
});
