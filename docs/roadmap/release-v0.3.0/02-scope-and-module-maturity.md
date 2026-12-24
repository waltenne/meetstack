# Release Scope & Module Maturity Matrix

## 1. Phase 2 — Complete Product Inventory & Maturity Matrix

Taxonomy: `Planned` | `Development` | `Alpha` | `Beta` | `Stable` | `Deprecated`.

### Core Platform

| Capability                                 | Availability |  Maturity  | Feature Flag | Tests / Evidence                                          | Release Fit |
| :----------------------------------------- | :----------- | :--------: | :----------: | :-------------------------------------------------------- | :---------- |
| IAM & Authentication                       | Default On   |  **Beta**  |     Core     | Unit + PG Integration + E2E (`settings-iam-closure`)      | Include     |
| Dynamic RBAC                               | Default On   |  **Beta**  |     Core     | Unit + PG Integration + E2E                               | Include     |
| Workspace & Settings                       | Default On   |  **Beta**  |     Core     | Unit + E2E                                                | Include     |
| Module Manager & Feature Flags             | Default On   |  **Beta**  |     Core     | Unit + E2E                                                | Include     |
| Internationalization (`pt-BR`, `en`, `es`) | Default On   | **Stable** |     Core     | `validate-i18n.mjs` PASS (10 namespaces, 1365 keys)       | Include     |
| Navigation, Sidebar & Catalog              | Default On   |  **Beta**  |     Core     | E2E Campaigns A & B PASS                                  | Include     |
| Documentation Portal                       | Default On   |  **Beta**  |     Core     | `validate-docs.mjs` + `validate-readme-parity.mjs` PASS   | Include     |
| Infrastructure & Recovery                  | Default On   |  **Beta**  |     Core     | `backup-scripts.test.ts`, `storage-smoke`, `docker-smoke` | Include     |

### Live Engagement Modules

| Module                                                | Availability | Maturity |     Feature Flag     | Limitations / Risks                                                                                                             | Release Fit             |
| :---------------------------------------------------- | :----------- | :------: | :------------------: | :------------------------------------------------------------------------------------------------------------------------------ | :---------------------- |
| **Live Presentations** (`modules/live-presentations`) | Default On   | **Beta** | `live-presentations` | LOW-01 (`GO_TO_SLIDE` slide 1 → QR); manual acceptance of external 23-slide deck pending; Remote Custom Actions not implemented | Include with Beta Label |
| **Live Quiz** (`modules/live-interactions`)           | Default On   | **Beta** |     `live-quiz`      | 200-VU load not yet verified on v0.3.0                                                                                          | Include with Beta Label |
| **Live Draw / Raffle** (`modules/live-raffle`)        | Default On   | **Beta** |    `live-raffle`     | PG integration & E2E PASS                                                                                                       | Include with Beta Label |
| **Word Cloud** (`modules/live-interactions`)          | Default On   | **Beta** |     `word-cloud`     | Unit + E2E PASS                                                                                                                 | Include with Beta Label |
| **Mascot Racer** (`modules/mascot-racer`)             | Default On   | **Beta** |    `mascot-racer`    | Three.js/Canvas 2D; unit + E2E PASS                                                                                             | Include with Beta Label |
| **Live Control Room**                                 | Default On   | **Beta** |         Core         | Coordinated with Live Engagement modules                                                                                        | Include with Beta Label |

### Additional Modules

| Module                        | Availability            |     Maturity     |  Feature Flag   | Limitations / Risks                                   | Release Fit                   |
| :---------------------------- | :---------------------- | :--------------: | :-------------: | :---------------------------------------------------- | :---------------------------- |
| **Event CRM** (`modules/crm`) | **Disabled by default** | **Alpha / Beta** | `crm` (`false`) | Explicitly disabled by default; do not announce as GA | Include (Disabled by Default) |

## 2. Phase 3 — Slidev & Live Presentations Certification Summary

- **Certified Capabilities:** Native Slidev integration, Bridge Protocol `1.1.0`, Secure ZIP import (`zip-guard`), opaque origin runtime sandbox (`sandbox="allow-scripts"`), ephemeral in-memory storage polyfill, native incremental navigation (`v-click`/`v-clicks`), local interactive Vue components (`interactive={true}` on Stage & Studio), server-authoritative confirmed playback, automatic title discovery (`slidev-metadata-resolver.ts`), Universal QR Entry `N+1` (`slide-0-qr`), Audience Welcome Screen 3.0 (`AudienceWelcomeScreen.tsx`), reload/reconnect recovery, and legacy bundle/deck backward compatibility (`normalizePresentationDeck`).
- **Residual LOW Finding (`LOW-01`):** **Confirmed STILL PRESENT** in `modules/live-presentations/src/application/live-presentation-service.ts:675-683` (`stayOnQrEntry` evaluates `true` when `currentSlideIndex === 1 && command.type === "GO_TO_SLIDE" && command.payload.slide === 1`, returning to QR Code). Non-blocking, recommended for fix before PR merge or in `v0.3.1`.
- **Other Formats:** PDF, PPTX, External Embeds (Google Slides, Canva) remain supported and unaffected by Slidev-specific normalization.
- **Explicit Exclusion:** **Remote Custom Actions** (`REGISTER_ACTIONS`/`EXECUTE_ACTION`) are **NOT implemented** (roadmap only) and MUST NOT be announced in `v0.3.0` release notes.

## 3. Phase 19 — Release Scope Classification

- **Include in `v0.3.0` (Beta):** Native Slidev Integration, Bridge Protocol `1.1.0`, Universal QR Entry `N+1`, Audience Welcome Screen 3.0, Automatic Title Discovery, Secure ZIP Pipeline & Runtime URL validation, Local Vue Component Interactivity.
- **Defer to `v0.3.x`:** Fix for `LOW-01` (`GO_TO_SLIDE` slide 1 edge case) if not patched pre-merge; Dependabot PR `#68`; `docs/roadmap/README.md` status refresh.
- **Defer to `v0.4.0+`:** Remote Custom Actions Bridge, Event CRM GA, Event Management (Layer 2+), 500-VU certification.
- **Exclude from Release:** Any unverified or planned Layer 2+ features.
