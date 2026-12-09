# MeetStack — Bilingual Product Explainer Pipeline (`pt-BR` & `en-US`)

This document describes the automated audiovisual production pipeline that builds the official **MeetStack Product Explainer** videos in **Brazilian Portuguese (`pt-BR`)** and **US English (`en-US`)**, evolving `demo-pipeline/` while preserving the original **Product Showcase** (`make demo`) completely intact.

## Architecture

1. **Localized UI Captures (`demo-pipeline/tmp/recordings/{pt-BR,en-US}/`)**
   - Reuses the Playwright Capture Engine (`make demo-record LOCALE=pt-BR` and `LOCALE=en`) against an isolated in-memory MeetStack instance so each language version displays the localized interface.
2. **Modular Voice-Over Engine (`demo-pipeline/explainer/scripts/voice-engine.ts`)**
   - Pluggable `VoiceProvider` abstraction:
     - `edge-tts` (default): Microsoft Neural Voices via isolated `demo-pipeline/.venv/bin/edge-tts` (`pt-BR-ThalitaMultilingualNeural` and `en-US-AndrewMultilingualNeural`). No paid API key required.
     - `manual`: drop-in human studio recordings at `demo-pipeline/explainer/voice-manual/<locale>/<sceneId>.{wav,mp3,m4a}`.
     - `local-piper`: optional offline local neural TTS via `piper`.
     - `external-openai`: optional OpenAI TTS when `OPENAI_API_KEY` is set.
   - Pronunciation map for `MeetStack`, `QR Code`, `GitHub`, `open source`, `self-hosted`, and `local-first` applied strictly to synthesis while preserving official spelling in subtitles.
   - SHA-256 content-hash cache (`demo-pipeline/tmp/explainer/voice-cache/`) and per-scene synthesis (`EXPLAINER_SCENE=<id>`).
   - Never speeds up narration: scene frame budgets adapt dynamically to real voice durations.
3. **3-Layer Audio Production & Mastering (`demo-pipeline/explainer/scripts/audio-engine.ts`)**
   - **Voice stem:** Broadcast EQ, moderate compression, peak limiting.
   - **BGM stem:** 100% original procedural electronic/inspiring soundtrack (MIT / MeetStack Original) with progressive build, Mascot Racer climax, and smooth outro fade.
   - **SFX stem:** 9 original procedural sound effects synchronized to UI/scene events.
   - **Mastering:** Sidechain ducking (`sidechaincompress`) keyed by narration + 2-pass EBU R128 loudness normalization (`I = -16 LUFS`, `TP <= -1.0 dBTP`, 48 kHz stereo AAC).
   - Full provenance and licensing documented in `demo-pipeline/explainer/AUDIO_LICENSES.md`.
4. **Remotion Motion Graphics (`demo-pipeline/studio/MeetStackExplainer.tsx`)**
   - Shared locale-parameterized composition (`1920×1080`, `30fps`, dynamic `calculateMetadata`) with kinetic typography, brand reveal rings, animated mask wipes, directed zooms, and synchronized Stage + Smartphone frames.
   - Localized thumbnails (`MeetStackExplainerThumbnail`, `1280×720`) exported to `docs/assets/explainer/`.
5. **Subtitles & Accessibility (`demo-pipeline/explainer/scripts/subtitles.ts`)**
   - Generates frame-synced `.srt` and `.vtt` files plus burned-in high-contrast `-subtitled.mp4` versions.

## Commands

```bash
# Build both pt-BR and en-US Product Explainers end-to-end
make explainer

# Build a single language end-to-end
make explainer-pt
make explainer-en

# Run individual stages (all support EXPLAINER_LOCALE=all|pt-BR|en-US)
make explainer-voice EXPLAINER_LOCALE=pt-BR EXPLAINER_SCENE=s02_brand
make explainer-voice EXPLAINER_PROVIDER=manual EXPLAINER_LOCALE=pt-BR
make explainer-audio EXPLAINER_LOCALE=en-US
make explainer-render EXPLAINER_LOCALE=en-US EXPLAINER_FPS=30
make explainer-subtitles EXPLAINER_LOCALE=all
make explainer-preview
make explainer-validate
make explainer-clean
```

## Generated Artifacts

| Artifact                           | Path                                                                     | Versioned in Git?         |
| ---------------------------------- | ------------------------------------------------------------------------ | ------------------------- |
| Explainer Video (`pt-BR`, `en-US`) | `artifacts/explainer/meetstack-explainer-{pt-BR,en-US}.mp4`              | No (published on YouTube) |
| Subtitled Video (`pt-BR`, `en-US`) | `artifacts/explainer/meetstack-explainer-{pt-BR,en-US}-subtitled.mp4`    | No (generated locally)    |
| Subtitles (SRT & WebVTT)           | `docs/assets/explainer/meetstack-explainer-{pt-BR,en-US}.{srt,vtt}`      | Yes                       |
| Localized Thumbnails (`1280×720`)  | `docs/assets/explainer/meetstack-explainer-thumbnail-{pt-BR,en-US}.webp` | Yes                       |
| Media Manifest                     | `demo-pipeline/config/media-manifest.json`                               | Yes                       |

## Publication Workflow (YouTube & Repository Media Policy)

Generated `.mp4` videos remain available locally under `artifacts/` (and `/docs/assets/{demo,explainer}/*.mp4` are excluded via `.gitignore`) to keep the Git repository lightweight.

1. Generate videos locally (`make explainer` / `make demo`).
2. Validate artifacts (`make explainer-validate`).
3. Publish final videos manually to YouTube.
4. Update official video IDs and URLs in `demo-pipeline/config/media-manifest.json`.
5. Update links in `README.md` and `README.pt-BR.md` if needed.
6. Version only lightweight documentation assets (WebP thumbnails, GIFs, screenshots, SRT/VTT captions, and manifest).

## Troubleshooting

- **Using human voice recordings:** Place per-scene `.wav`/`.mp3` files under `demo-pipeline/explainer/voice-manual/<locale>/<sceneId>.wav` and run `make explainer-voice EXPLAINER_PROVIDER=manual`.
- **Re-recording localized UI captures:** Run `make demo-record LOCALE=pt-BR` (or `en`) and copy `demo-pipeline/tmp/recordings/*.mp4` into `demo-pipeline/tmp/recordings/<locale>/`.
- **Offline synthesis:** Install `piper` and set `PIPER_MODEL_PT_BR` / `PIPER_MODEL_EN_US`, then run with `EXPLAINER_PROVIDER=local-piper`.
