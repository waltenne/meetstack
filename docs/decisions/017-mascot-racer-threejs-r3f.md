# ADR 017: Mascot Racer 3.0 — Three.js + React Three Fiber 9 with Canvas 2D Fallback

- **Status:** Accepted
- **Date:** 2026-11-25
- **Context:** MeetStack Layer 1 — Product Maturity (`Mascot Racer 3.0 — HD Pixel Racing Engine`)

## Context and Problem Statement

Mascot Racer v2 used a basic Canvas 2D emoji renderer (`RaceCanvas`). To elevate the live stage experience for events with 1 to 500 participants while preserving deterministic fairness and local-first reliability, Mascot Racer 3.0 required:

1. Authentic 16-bit pixel-art spritesheets (12 mascots, 6 color palettes, multi-state animations) rendered crisp with nearest-neighbor sampling (`NearestFilter`, no mipmaps).
2. 2.5D parallax/orthographic race tracks (6 environments) with dynamic camera tracking, lighting, and particle/SFX feedback.
3. React 19 (`19.3.1`) compatibility without peer-dependency workarounds or runtime reconciler errors.
4. Zero-downtime resilience on low-end GPUs, headless browsers, or devices where WebGL is unavailable or loses context.

## Decision

Adopt **Three.js (`^0.187.0`)** with **React Three Fiber v9 (`@react-three/fiber@^9.8.2`)** inside `modules/mascot-racer/src/renderer/three/MascotRacerThreeCanvas.tsx`, wrapped by an automatic **WebGL-to-Canvas-2D Fallback** (`modules/mascot-racer/src/renderer/MascotRacerRenderer.tsx`).

Key architectural choices:

1. **React Three Fiber v9 (`@react-three/fiber@^9.8.2`)**: Selected over v8 because `apps/web` runs React `19.3.1` and R3F v9 targets React 19's reconciler natively.
2. **Orthographic Camera (`<Canvas orthographic>`) + `CameraDirector`**: Preserves crisp 16-bit pixel proportions across viewports while supporting smooth lead-pack tracking, sprint zoom, and photo-finish framing.
3. **16-bit Pixel Art Pipeline (`scripts/generate-mascot-assets.mjs`)**: Generates deterministic local PNG spritesheets (`512x256`, 8x4 grid of `64x64` frames) in `apps/web/public/assets/mascot-racer/` with zero external network or CDN dependencies, plus runtime `PaletteEngine` color swapping (`original`, `mint`, `blue`, `pink`, `purple`, `gold`) preserving outlines, eyes, and alpha.
4. **Graphics Quality Profiles (`eco`, `balanced`, `cinematic`)**: Control Room previews default to `eco` to conserve host CPU/GPU, while Stage View supports `balanced` and `cinematic`.
5. **Automatic Canvas 2D Fallback**: `MascotRacerRenderer` checks WebGL capability, listens for `webglcontextlost`, wraps the Three.js tree in an ErrorBoundary, and supports `forceFallback2D`—falling back seamlessly to `RaceCanvas` without interrupting the live race or authoritative reveal.
6. **Preserved Authoritative Draw Engine**: `MascotRacerService` continues to delegate winner selection exclusively to `LiveRaffleService` (CSRNG `node:crypto.randomInt` + 5-second deferred reveal + anti-leak sealing).

## Consequences

### Positive

- Crisp 2.5D pixel-art stage presentation with 72 mascot/palette combinations and 6 themed tracks.
- Safe progressive enhancement: WebGL failures, context loss, or headless environments fall back automatically to Canvas 2D (`data-testid="mascot-racer-fallback-2d"`).
- Local-first operation with zero external asset or API dependencies.

### Negative / Trade-offs

- Adding Three.js + R3F increased the `apps/web` production JS bundle (`index-*.js` ~3.23 MB / ~854 kB gzip).
- **Mitigation / Follow-up:** Lazy-load `MascotRacerThreeCanvas` via `React.lazy` / dynamic `import()` in a post-v0.1.0 optimization so routes outside Mascot Racer do not pay the initial Three.js bundle cost.
