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
    expect(state.currentSlideIndex).toBe(2);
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
    expect(state.currentSlideIndex).toBe(3);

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
    expect(state).toMatchObject({ currentSlideIndex: 2, currentStepIndex: 1 });

    // Stage/public snapshots and a fresh read retain the confirmed native state.
    expect(await service.publicState(session.code)).toMatchObject({
      currentSlideIndex: 2,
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
    expect(state).toMatchObject({ currentSlideIndex: 3, currentStepIndex: 0 });
  });

  it("enforces lower boundary no-op on QR Entry for both Slidev and non-Slidev decks", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const slidevDeck = await service.createDeck({
      title: "Boundary Slidev",
      source: "slidev",
      slidevBridgeVersion: "1.1.0",
      slides: [{ id: "s1", order: 0, title: "Slide 1" }],
    });
    const session = await service.createSession(
      slidevDeck.id,
      slidevDeck.hostToken,
    );
    await service.claimPlaybackRuntime(
      session.code,
      "rt-boundary",
      session.hostToken,
    );

    const before = await service.hostState(session.code);
    expect(before.currentSlideIndex).toBe(0);
    const revBefore = before.playback?.revision ?? 0;

    // QR Entry + PREVIOUS_STEP = silent no-op (no page change, no revision change, no runtime command)
    const noopResult = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: revBefore,
        type: "PREVIOUS_STEP",
        payload: {},
      },
      session.hostToken,
    );
    expect(noopResult.noop).toBe(true);
    const after = await service.hostState(session.code);
    expect(after.currentSlideIndex).toBe(0);
    expect(after.playback?.revision ?? 0).toBe(revBefore);

    // Runtime registration and subsequent reload/reconnect while on QR Entry (revision >= 1)
    // must keep currentSlideIndex === 0 (never jump to slide 1).
    const firstSync = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: revBefore,
        type: "GO_TO_SLIDE",
        payload: { slide: 1 },
      },
      session.hostToken,
    );
    const afterFirstSync = await service.confirmPlaybackCommand(
      session.code,
      "rt-boundary",
      firstSync.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 1,
        initialStep: 0,
        hasNext: false,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(afterFirstSync.currentSlideIndex).toBe(0);
    expect(afterFirstSync.playback?.revision).toBe(1);

    await service.releasePlaybackRuntime(
      session.code,
      "rt-boundary",
      session.hostToken,
    );
    await service.claimPlaybackRuntime(
      session.code,
      "rt-boundary-reloaded",
      session.hostToken,
    );
    const secondSync = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: 1,
        type: "GO_TO_STEP",
        payload: { slide: 1, step: 0 },
      },
      session.hostToken,
    );
    const afterSecondSync = await service.confirmPlaybackCommand(
      session.code,
      "rt-boundary-reloaded",
      secondSync.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 1,
        initialStep: 0,
        hasNext: false,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(afterSecondSync.currentSlideIndex).toBe(0);
    expect(afterSecondSync.playback?.revision).toBe(2);

    // Non-Slidev (PDF/markdown) deck also gets N+1 QR Entry at index 0 and enforces lower boundary
    const pdfDeck = await service.createDeck({
      title: "Boundary PDF",
      source: "pdf",
      showAudienceQr: true,
      slides: [
        { id: "p1", order: 0, title: "Page 1" },
        { id: "p2", order: 1, title: "Page 2" },
      ],
    });
    const pdfSession = await service.createSession(
      pdfDeck.id,
      pdfDeck.hostToken,
    );
    const pdfInitial = await service.publicState(pdfSession.code);
    expect(pdfInitial.currentSlideIndex).toBe(0);
    // Navigate forward to next slide (index 1) and back to index 0
    await service.navigate(
      pdfSession.code,
      { slideIndex: 1, stepIndex: 0 },
      pdfSession.hostToken,
    );
    expect((await service.publicState(pdfSession.code)).currentSlideIndex).toBe(
      1,
    );
    await service.navigate(
      pdfSession.code,
      { slideIndex: 0, stepIndex: 0 },
      pdfSession.hostToken,
    );
    expect((await service.publicState(pdfSession.code)).currentSlideIndex).toBe(
      0,
    );
  });

  it("LOW-01 regression: explicit GO_TO_SLIDE on Slide 1 stays on Slide 1 while PREVIOUS_STEP returns to QR Entry", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck({
      title: "LOW-01 Regression Deck",
      source: "slidev",
      slidevBridgeVersion: "1.1.0",
      runtime: {
        mode: "embedded-runtime",
        runtimeUrl: "http://localhost:3002/api/storage/files/low01/index.html",
        bridgeVersion: "1.1.0",
        capabilities: {
          incrementalClicks: true,
          slideJump: true,
          stepJump: true,
          overview: true,
          colorMode: true,
        },
        slideCount: 2,
      },
      slides: [
        { id: "s1", order: 0, title: "Slide 1" },
        { id: "s2", order: 1, title: "Slide 2" },
      ],
    });
    const session = await service.createSession(deck.id, deck.hostToken);
    await service.claimPlaybackRuntime(
      session.code,
      "rt-low01",
      session.hostToken,
    );

    // 0. Initial runtime sync at revision 0 stays on QR Entry (index 0)
    const initSync = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: 0,
        type: "GO_TO_SLIDE",
        payload: { slide: 1 },
      },
      session.hostToken,
    );
    const afterInit = await service.confirmPlaybackCommand(
      session.code,
      "rt-low01",
      initSync.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 2,
        initialStep: 0,
        hasNext: true,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(afterInit.currentSlideIndex).toBe(0);

    // 1. Advance from QR Entry (0) to Slide 1 (1) via NEXT_STEP
    const toSlide1 = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: afterInit.playback!.revision,
        type: "NEXT_STEP",
        payload: {},
      },
      session.hostToken,
    );
    const onSlide1 = await service.confirmPlaybackCommand(
      session.code,
      "rt-low01",
      toSlide1.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 2,
        initialStep: 0,
        hasNext: true,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(onSlide1.currentSlideIndex).toBe(1);

    // 2. Explicit GO_TO_SLIDE { slide: 1 } while on Slide 1 must stay on Slide 1 (NOT jump to QR Entry 0)
    const explicitGoTo1 = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: onSlide1.playback!.revision,
        type: "GO_TO_SLIDE",
        payload: { slide: 1 },
      },
      session.hostToken,
    );
    const afterExplicitGoTo1 = await service.confirmPlaybackCommand(
      session.code,
      "rt-low01",
      explicitGoTo1.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 2,
        initialStep: 0,
        hasNext: true,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(afterExplicitGoTo1.currentSlideIndex).toBe(1);

    // 3. PREVIOUS_STEP while on Slide 1 at initialStep must return to QR Entry (0)
    const prevToQr = await service.beginPlaybackCommand(
      session.code,
      {
        commandId: randomUUID(),
        expectedRevision: afterExplicitGoTo1.playback!.revision,
        type: "PREVIOUS_STEP",
        payload: {},
      },
      session.hostToken,
    );
    const backOnQr = await service.confirmPlaybackCommand(
      session.code,
      "rt-low01",
      prevToQr.command,
      {
        currentSlide: 1,
        currentStep: 0,
        totalSteps: 0,
        totalSlides: 2,
        initialStep: 0,
        hasNext: true,
        hasPrevious: false,
        colorMode: "auto",
      },
      session.hostToken,
    );
    expect(backOnQr.currentSlideIndex).toBe(0);
  });
});
