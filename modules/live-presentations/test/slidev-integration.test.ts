import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getPresentationCapabilities } from "@meetstack/contracts";
import { InMemoryPresentationRepository } from "@meetstack/core/server";
import { LivePresentationService } from "../src/application/live-presentation-service.js";
import {
  analyzeSlidevOfflineCompatibility,
  detectSlidevProjectStructure,
} from "../src/domain/slidev.js";
import {
  parseSlidevManifest,
  SlidevBundleValidationError,
  validateSlidevArchiveEntries,
} from "../src/infrastructure/slidev-bundle-validator.js";

describe("Slidev Integration — Domain & Security", () => {
  it("declares slidev capabilities accurately", () => {
    const caps = getPresentationCapabilities("slidev");
    expect(caps.offline).toBe(true);
    expect(caps.remoteControl).toBe(true);
    expect(caps.fragments).toBe(true);
    expect(caps.speakerNotes).toBe(true);
    expect(caps.editableContent).toBe(false);
  });

  it("detects a Slidev source project with custom components and global-bottom.vue", () => {
    const detection = detectSlidevProjectStructure([
      "slides.md",
      "package.json",
      "pnpm-lock.yaml",
      "components/ManualHeader.vue",
      "layouts/chapter-opening.vue",
      "global-bottom.vue",
      "public/qr.png",
      "node_modules/vue/index.js",
      ".git/HEAD",
    ]);

    expect(detection.kind).toBe("source_project");
    expect(detection.packageManager).toBe("pnpm");
    expect(detection.entryPoints).toEqual(["slides.md"]);
    expect(detection.hasCustomComponents).toBe(true);
    expect(detection.hasCustomLayouts).toBe(true);
    expect(detection.hasGlobalBottom).toBe(true);
    expect(detection.hasPublicAssets).toBe(true);
  });

  it("detects a MeetStack Slidev bundle", () => {
    const detection = detectSlidevProjectStructure([
      "manifest.json",
      "dist/index.html",
      "dist/assets/index.js",
    ]);
    expect(detection.kind).toBe("meetstack_bundle");
  });

  it("classifies offline compatibility", () => {
    expect(analyzeSlidevOfflineCompatibility([]).status).toBe("fully_local");
    expect(
      analyzeSlidevOfflineCompatibility([
        "https://fonts.googleapis.com/css2?family=Inter",
      ]).status,
    ).toBe("local_with_optional_external");
    expect(
      analyzeSlidevOfflineCompatibility(["https://api.example.com/data.json"])
        .status,
    ).toBe("requires_internet");
  });

  it("rejects Zip Slip path traversal, symlinks, and forbidden directories", () => {
    expect(() =>
      validateSlidevArchiveEntries(
        [{ path: "../../etc/passwd", uncompressedSize: 100 }],
        100,
      ),
    ).toThrowError(SlidevBundleValidationError);

    expect(() =>
      validateSlidevArchiveEntries(
        [{ path: "dist/link", uncompressedSize: 10, isSymlink: true }],
        10,
      ),
    ).toThrowError(SlidevBundleValidationError);

    expect(() =>
      validateSlidevArchiveEntries(
        [{ path: ".env.production", uncompressedSize: 50 }],
        50,
      ),
    ).toThrowError(SlidevBundleValidationError);

    expect(() =>
      validateSlidevArchiveEntries(
        [
          { path: "manifest.json", uncompressedSize: 200 },
          { path: "dist/index.html", uncompressedSize: 1024 },
        ],
        512,
      ),
    ).not.toThrow();
  });

  it("validates Slidev manifest JSON", () => {
    const manifest = parseSlidevManifest(
      JSON.stringify({
        format: "meetstack-slidev",
        formatVersion: 1,
        title: "Do caos ao churrasco perfeito",
        slidevVersion: "53.2.0",
        bridgeVersion: "1.0.0",
        slideCount: 25,
        entrypoint: "dist/index.html",
        aspectRatio: "16:9",
        capabilities: {
          navigation: true,
          clickSteps: true,
          transitions: true,
          darkMode: true,
          offline: true,
        },
        generatedAt: "2026-11-30T12:00:00.000Z",
      }),
    );
    expect(manifest.title).toBe("Do caos ao churrasco perfeito");
    expect(manifest.slideCount).toBe(25);
  });
});

describe("Slidev Integration — Playback Regression", () => {
  it("preserves clicks, navigation, stage sync, refresh, and runtime reconnection", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck({
      title: "Slidev regression",
      source: "slidev",
      slidevBridgeVersion: "1.1.0",
      slides: [
        { id: "zero", order: 0, title: "Zero clicks" },
        { id: "one", order: 1, title: "One click" },
        { id: "many", order: 2, title: "Many clicks" },
      ],
    });
    const session = await service.createSession(deck.id, deck.hostToken);
    const runtimeA = "runtime-a";
    await service.claimPlaybackRuntime(
      session.code,
      runtimeA,
      session.hostToken,
    );

    let revision = 0;
    const confirm = async (
      type: "NEXT_STEP" | "PREVIOUS_STEP" | "NEXT_SLIDE" | "PREVIOUS_SLIDE",
      native: {
        currentSlide: number;
        currentStep: number;
        totalSteps: number;
      },
      runtimeId = runtimeA,
    ) => {
      const pending = await service.beginPlaybackCommand(
        session.code,
        {
          commandId: randomUUID(),
          expectedRevision: revision,
          type,
          payload: {},
        },
        session.hostToken,
      );
      const state = await service.confirmPlaybackCommand(
        session.code,
        runtimeId,
        pending.command,
        {
          ...native,
          totalSlides: 3,
          initialStep: 0,
          hasNext:
            native.currentSlide < 3 || native.currentStep < native.totalSteps,
          hasPrevious: native.currentSlide > 1 || native.currentStep > 0,
          colorMode: "auto",
        },
        session.hostToken,
      );
      revision = state.playback!.revision;
      return state;
    };

    // A zero-click slide advances directly to the next slide.
    let state = await confirm("NEXT_SLIDE", {
      currentSlide: 2,
      currentStep: 0,
      totalSteps: 1,
    });
    expect(state.currentSlideIndex).toBe(1);
    expect(state.currentStepIndex).toBe(0);

    // One click is exposed progressively before advancing.
    state = await confirm("NEXT_STEP", {
      currentSlide: 2,
      currentStep: 1,
      totalSteps: 1,
    });
    expect(state.playback).toMatchObject({ currentSlide: 2, currentStep: 1 });
    state = await confirm("NEXT_SLIDE", {
      currentSlide: 3,
      currentStep: 0,
      totalSteps: 3,
    });
    expect(state.currentSlideIndex).toBe(2);

    // Multiple clicks move forward and backward without changing the slide.
    for (const step of [1, 2, 3]) {
      state = await confirm("NEXT_STEP", {
        currentSlide: 3,
        currentStep: step,
        totalSteps: 3,
      });
      expect(state.currentStepIndex).toBe(step);
    }
    state = await confirm("PREVIOUS_STEP", {
      currentSlide: 3,
      currentStep: 2,
      totalSteps: 3,
    });
    expect(state.playback).toMatchObject({ currentSlide: 3, currentStep: 2 });
    state = await confirm("PREVIOUS_SLIDE", {
      currentSlide: 2,
      currentStep: 1,
      totalSteps: 1,
    });
    expect(state).toMatchObject({ currentSlideIndex: 1, currentStepIndex: 1 });

    // Stage/public snapshots and a fresh read retain the confirmed native state.
    expect(await service.publicState(session.code)).toMatchObject({
      currentSlideIndex: 1,
      currentStepIndex: 1,
      currentSlide: { id: "one" },
    });
    expect((await service.hostState(session.code)).playback).toMatchObject({
      currentSlide: 2,
      currentStep: 1,
      revision,
    });

    // Page refresh/runtime replacement keeps playback and resumes at its revision.
    await service.releasePlaybackRuntime(
      session.code,
      runtimeA,
      session.hostToken,
    );
    const runtimeB = "runtime-b";
    const reconnected = await service.claimPlaybackRuntime(
      session.code,
      runtimeB,
      session.hostToken,
    );
    expect(reconnected.playback).toMatchObject({
      currentSlide: 2,
      currentStep: 1,
      revision,
    });
    state = await confirm(
      "NEXT_SLIDE",
      { currentSlide: 3, currentStep: 0, totalSteps: 3 },
      runtimeB,
    );
    expect(state).toMatchObject({ currentSlideIndex: 2, currentStepIndex: 0 });
  });
});
