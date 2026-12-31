import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PermissionKey } from "@meetstack/contracts";
import { EventsWorkspaceView } from "../EventsWorkspaceView.js";
import { eventApi, EventApiError } from "../event-api.js";

const mockPermissions = new Set<PermissionKey>();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../../context/CapabilitiesContext.js", () => ({
  useCapabilities: () => ({
    hasPermission: (perm: PermissionKey) => mockPermissions.has(perm),
  }),
}));

describe("Wave 7 PR 3 — Event Management UI & API Client", () => {
  beforeEach(() => {
    mockPermissions.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders restricted access state when user lacks events.read", () => {
    const html = renderToStaticMarkup(<EventsWorkspaceView />);
    expect(html).toContain("permissions.deniedTitle");
    expect(html).not.toContain("create-event-button");
  });

  it("renders dashboard with create button only when user has events.manage", () => {
    mockPermissions.add("events.read");
    const viewerHtml = renderToStaticMarkup(<EventsWorkspaceView />);
    expect(viewerHtml).toContain("events-dashboard");
    expect(viewerHtml).not.toContain("create-event-button");

    mockPermissions.add("events.manage");
    const organizerHtml = renderToStaticMarkup(<EventsWorkspaceView />);
    expect(organizerHtml).toContain("create-event-button");
  });

  it("maps HTTP 409 conflicts to EventApiError in eventApi.setActiveActivity", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: "EVENT_CONFLICT",
            message: "Revisão desatualizada",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(
      eventApi.setActiveActivity({
        eventId: "11111111-1111-4111-8111-111111111111",
        channelId: "22222222-2222-4222-8222-222222222222",
        bindingId: null,
        expectedRevision: 0,
      }),
    ).rejects.toMatchObject({
      name: "EventApiError",
      status: 409,
      code: "EVENT_CONFLICT",
    } satisfies Partial<EventApiError>);
  });

  it("handles 204 No Content in eventApi.unbindSession", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );

    await expect(
      eventApi.unbindSession(
        "11111111-1111-4111-8111-111111111111",
        "33333333-3333-4333-8333-333333333333",
      ),
    ).resolves.toBeUndefined();
  });
});
