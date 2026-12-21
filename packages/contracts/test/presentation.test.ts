import { describe, expect, it } from "vitest";
import {
  getPresentationCapabilities,
  normalizePresentationDeck,
  PresentationDeckSchema,
  PresentationPlaybackCommandSchema,
  PresentationSourceSchema,
  SlidevBridgeEnvelopeSchema,
  SlidevRuntimeStateSchema,
  type PresentationDeck,
} from "../src/index.js";

function makeDeck(
  source: string,
  slides: Array<Record<string, unknown>>,
): PresentationDeck {
  return PresentationDeckSchema.parse({
    id: "11111111-2222-4333-8444-555555555555",
    title: "Deck",
    source,
    createdAt: "2026-11-25T14:00:00.000Z",
    updatedAt: "2026-11-25T14:00:00.000Z",
    slides: slides.map((slide, idx) => ({
      id: `s-${idx + 1}`,
      order: idx,
      title: `Slide ${idx + 1}`,
      ...slide,
    })),
  });
}

describe("getPresentationCapabilities", () => {
  it.each(PresentationSourceSchema.options)(
    "returns a complete capability matrix for %s",
    (source) => {
      const caps = getPresentationCapabilities(source);
      expect(Object.keys(caps).sort()).toEqual(
        [
          "editableContent",
          "exportable",
          "fragments",
          "laser",
          "offline",
          "remoteControl",
          "speakerNotes",
          "spotlight",
        ].sort(),
      );
    },
  );

  it("treats external embeds as online-only without remote control or notes", () => {
    for (const source of ["google_slides", "canva"] as const) {
      expect(getPresentationCapabilities(source)).toMatchObject({
        offline: false,
        remoteControl: false,
        speakerNotes: false,
        exportable: false,
      });
    }
  });

  it("only slidev supports fragments and only native content is editable", () => {
    const sources = PresentationSourceSchema.options;
    expect(
      sources.filter((s) => getPresentationCapabilities(s).fragments),
    ).toEqual(["slidev"]);
    expect(
      sources.filter((s) => getPresentationCapabilities(s).editableContent),
    ).toEqual(["native"]);
  });
});

describe("normalizePresentationDeck", () => {
  it("prepends the audience QR entrance slide to imported raster decks and shifts order", () => {
    const deck = makeDeck("pdf", [
      { imageUrl: "/img/1.png" },
      { imageUrl: "/img/2.png" },
    ]);

    const normalized = normalizePresentationDeck(deck);

    expect(normalized.slides.map((s) => s.id)).toEqual([
      "slide-0-qr",
      "s-1",
      "s-2",
    ]);
    expect(normalized.slides.map((s) => s.order)).toEqual([0, 1, 2]);
    expect(normalized.slides[0]?.showAudienceQr).toBe(true);
    expect(deck.slides).toHaveLength(2);
  });

  it("prepends the entrance slide to external embeds even without images", () => {
    for (const source of ["google_slides", "canva"]) {
      const normalized = normalizePresentationDeck(makeDeck(source, [{}]));
      expect(normalized.slides[0]?.id).toBe("slide-0-qr");
    }
  });

  it("leaves authored decks without raster images untouched", () => {
    const deck = makeDeck("pdf", [{ content: "# Hello" }]);
    expect(normalizePresentationDeck(deck)).toBe(deck);
    const native = makeDeck("native", [{}]);
    expect(normalizePresentationDeck(native)).toBe(native);
  });

  it("is idempotent", () => {
    const once = normalizePresentationDeck(
      makeDeck("pptx", [{ imageUrl: "/img/1.png" }]),
    );
    const twice = normalizePresentationDeck(once);
    expect(twice).toBe(once);
    expect(twice.slides.filter((s) => s.id === "slide-0-qr")).toHaveLength(1);
  });
});

describe("PresentationPlaybackCommandSchema", () => {
  const base = {
    commandId: "11111111-2222-4333-8444-555555555555",
    expectedRevision: 0,
  };

  it("defaults the payload for simple navigation commands", () => {
    expect(
      PresentationPlaybackCommandSchema.parse({ ...base, type: "NEXT_STEP" })
        .payload,
    ).toEqual({});
  });

  it.each(["GO_TO_SLIDE", "GO_TO_STEP"])(
    "requires a target slide for %s",
    (type) => {
      expect(
        PresentationPlaybackCommandSchema.safeParse({ ...base, type }).success,
      ).toBe(false);
      expect(
        PresentationPlaybackCommandSchema.safeParse({
          ...base,
          type,
          payload: { slide: 3, step: 0 },
        }).success,
      ).toBe(true);
    },
  );

  it("rejects non-positive slides, unknown payload keys and extra fields", () => {
    const goTo = { ...base, type: "GO_TO_SLIDE" };
    expect(
      PresentationPlaybackCommandSchema.safeParse({
        ...goTo,
        payload: { slide: 0 },
      }).success,
    ).toBe(false);
    expect(
      PresentationPlaybackCommandSchema.safeParse({
        ...goTo,
        payload: { slide: 1, url: "https://x" },
      }).success,
    ).toBe(false);
    expect(
      PresentationPlaybackCommandSchema.safeParse({
        ...goTo,
        payload: { slide: 1 },
        sessionId: "s",
      }).success,
    ).toBe(false);
  });

  it("rejects commands outside the playback command set", () => {
    expect(
      PresentationPlaybackCommandSchema.safeParse({ ...base, type: "PING" })
        .success,
    ).toBe(false);
  });
});

describe("SlidevRuntimeStateSchema", () => {
  const valid = {
    currentSlide: 2,
    totalSlides: 5,
    currentStep: 1,
    initialStep: 0,
    totalSteps: 3,
    hasNext: true,
    hasPrevious: true,
    colorMode: "dark",
  };

  it("accepts a consistent runtime position", () => {
    expect(SlidevRuntimeStateSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["slide past the end", { currentSlide: 6 }],
    ["step before the initial step", { initialStep: 2, currentStep: 1 }],
    ["step past the last step", { currentStep: 4 }],
    ["initial step past the last step", { initialStep: 4, currentStep: 4 }],
    ["null total steps", { totalSteps: null }],
  ])("rejects %s", (_label, overrides) => {
    expect(
      SlidevRuntimeStateSchema.safeParse({ ...valid, ...overrides }).success,
    ).toBe(false);
  });
});

describe("SlidevBridgeEnvelopeSchema", () => {
  const valid = {
    protocol: "meetstack-slidev-bridge",
    version: "1.1.0",
    channelId: "c",
    nonce: "n",
    messageId: "m",
    kind: "command",
    type: "NEXT_SLIDE",
    timestamp: 0,
  };

  it("defaults the payload to an empty object", () => {
    expect(SlidevBridgeEnvelopeSchema.parse(valid).payload).toEqual({});
  });

  it.each([
    ["foreign protocol", { protocol: "other-bridge" }],
    ["unsupported version", { version: "2.0.0" }],
    ["unknown message type", { type: "EVAL" }],
    ["empty nonce", { nonce: "" }],
    ["negative timestamp", { timestamp: -1 }],
  ])("rejects a %s", (_label, overrides) => {
    expect(
      SlidevBridgeEnvelopeSchema.safeParse({ ...valid, ...overrides }).success,
    ).toBe(false);
  });
});
