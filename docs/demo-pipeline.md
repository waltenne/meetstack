# MeetStack — Automated Product Showcase & Demo Pipeline

This guide documents the reproducible, isolated audiovisual pipeline that records MeetStack's real Layer 1 (`v0.1.0`) interfaces using Playwright, composes the 70-second 1080p showcase video with Remotion, and optimizes the GitHub highlight GIF and WebP screenshots with FFmpeg.

## Architecture & Isolation

All audiovisual tooling lives in `demo-pipeline/` with its own standalone `package.json`, outside `pnpm-workspace.yaml`. Production runtime packages (`apps/*`, `packages/*`, `modules/*`) have **zero** Remotion or video-rendering dependencies.

1. **Isolated Demo Environment (`demo-pipeline/scripts/server-manager.ts`)**
   - Launches the built `@meetstack/api` in memory on `127.0.0.1:3091` (no Docker, PostgreSQL, Redis, or S3 required; isolated JSON state in `/tmp/meetstack-demo-state`; `RATE_LIMIT_MAX=10000`).
   - Launches `@meetstack/web` preview on `127.0.0.1:5191` proxying `/api` and `/socket.io` to the demo API.
   - Uses synthetic data for **MeetStack Community Summit** (`demo-pipeline/config/demo-data.ts`) with 24 fictional participants interacting through real REST APIs, Socket.IO channels, and browser UIs.
2. **Modular Capture Engine (`demo-pipeline/scripts/scenes/`)**
   - Captures independent Desktop/Stage (`1920x1080`) and Mobile (`390x844`) browser contexts simultaneously.
   - Supports single-module re-recording without running the full pipeline.
3. **Audiovisual Studio (`demo-pipeline/studio/` + FFmpeg scripts)**
   - **Remotion (`MeetStackShowcase`):** 8-scene, 70-second 1080p composition using MeetStack's official dark mode tokens (`#111513`, `#1D2420`, `#A8C5AE`, `#5E9E8D`, `#D4A18A`) and official `logo-512.png`.
   - **Remotion (`MeetStackPreview`):** 1280×720 hero thumbnail rendered to `docs/assets/demo/meetstack-preview.webp`.
   - **FFmpeg Highlight Montage (`build-gif.ts`):** Custom ~16.3s 6-module highlight montage at `960x540` with 2-pass palette optimization (`< 5 MB` target).

## Prerequisites

- Node.js `>= 22` and `pnpm`
- `ffmpeg` and `ffprobe` available in `PATH`
- Playwright Chromium installed (`npx playwright install chromium`)
- Monorepo built once (`pnpm build`)

## Commands

```bash
# Run the complete pipeline (record -> screenshots -> render MP4 -> build GIF)
make demo

# Record all scenes in English (default) or Portuguese (Brazil)
make demo-record
make demo-record LOCALE=pt-BR

# Re-record a single module only
make demo-record MODULE=live-quiz
make demo-record MODULE=mascot-racer LOCALE=pt-BR

# Convert captured PNG screenshots to optimized WebP assets
make demo-screenshots
make demo-screenshots MODULE=word-cloud

# Render 1080p MP4 video + preview WebP thumbnail (30fps default, or 60fps)
make demo-render
make demo-render LOCALE=pt-BR DEMO_FPS=60

# Build the looping GitHub highlight GIF montage
make demo-gif

# Remove temporary raw recordings and Remotion caches (keeps docs/assets/demo/)
make demo-clean
```

## Generated Artifacts

| Artifact                          | Path                                                                                               | Versioned in Git?             |
| --------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------- |
| Full Showcase Video (1080p H.264) | `artifacts/demo/meetstack-demo.mp4`                                                                | No (publish as Release asset) |
| Highlight Montage GIF (960×540)   | `docs/assets/demo/meetstack-demo.gif`                                                              | Yes                           |
| Static Preview Thumbnail          | `docs/assets/demo/meetstack-preview.webp`                                                          | Yes                           |
| Module Screenshots (6× WebP)      | `docs/assets/demo/{dashboard,live-presentations,live-quiz,word-cloud,live-draw,mascot-racer}.webp` | Yes                           |

## Troubleshooting

- **API build missing:** Run `pnpm build` from the repository root before running `make demo-record`.
- **Port conflict (`3091` or `5191`):** Override with `DEMO_API_PORT=3092 DEMO_WEB_PORT=5192 make demo-record`.
- **WebGL rendering in headless Linux:** Chromium is launched with `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist` so Three.js scenes (Live Quiz 3D Podium & Mascot Racer) render deterministically without a physical GPU.
- **Re-installing isolated demo dependencies:** Remove `demo-pipeline/node_modules` and run `make demo-install`.
