import { describe, expect, it, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildActivityJoinPath,
  PublicEventHubView,
} from "../PublicEventHubView.js";
import { eventApi } from "../event-api.js";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe("Wave 7 PR 4 — Unified Audience Hub (/e/:eventSlug)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("builds context-preserving join URLs for all 5 engagement modules", () => {
    expect(
      buildActivityJoinPath("live-presentations", "ABC123", "devopsdays-2026"),
    ).toBe("/presentations/join/ABC123?event=devopsdays-2026");
    expect(
      buildActivityJoinPath("live-quiz", "QZ9999", "devopsdays-2026"),
    ).toBe("/quiz/join/QZ9999?event=devopsdays-2026");
    expect(
      buildActivityJoinPath("word-cloud", "WC1111", "devopsdays-2026"),
    ).toBe("/word-cloud/join/WC1111?event=devopsdays-2026");
    expect(
      buildActivityJoinPath("live-raffle", "RAF777", "devopsdays-2026"),
    ).toBe("/raffle/RAF777?event=devopsdays-2026");
    expect(
      buildActivityJoinPath("mascot-racer", "MRC555", "devopsdays-2026"),
    ).toBe("/mascot-racer/join/MRC555?event=devopsdays-2026");
  });

  it("renders initial loading state on SSR without crashing", () => {
    const html = renderToStaticMarkup(
      <PublicEventHubView eventSlug="devopsdays-2026" />,
    );
    expect(html).toContain("public-hub-loading");
  });

  it("fetches public projection via GET /api/events/public/:slug and surfaces 404 as EventApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: "EVENT_NOT_FOUND",
            message: "Evento não encontrado",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(eventApi.getPublicEvent("unknown-slug")).rejects.toMatchObject(
      {
        name: "EventApiError",
        status: 404,
        code: "EVENT_NOT_FOUND",
      },
    );
  });
});
