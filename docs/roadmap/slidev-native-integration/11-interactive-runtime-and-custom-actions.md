# Slidev Native Interactive Runtime & Custom Actions

## 1. Phase 0 — Interactive Runtime Compatibility Matrix

| Capability                                                | Standalone Slidev | MeetStack Studio (`DeckPreparationView`) |      MeetStack Stage (`StageView`)       | Security Model                                            |
| :-------------------------------------------------------- | :---------------: | :--------------------------------------: | :--------------------------------------: | :-------------------------------------------------------- |
| HTML/Vue buttons (`@click`, `v-on`, e.g. _Modo Noturno_)  |     Supported     |     Supported (`interactive={true}`)     |     Supported (`interactive={true}`)     | Opaque origin `sandbox="allow-scripts"`                   |
| Vue reactive state (`ref`, `v-model`, toggles, tabs)      |     Supported     |                Supported                 |                Supported                 | Document-local memory                                     |
| Inputs, selects, sliders, checkboxes, textareas           |     Supported     |                Supported                 |                Supported                 | Cross-frame event isolation (no host shortcut leak)       |
| SVG & Canvas interactive components                       |     Supported     |                Supported                 |                Supported                 | Contained in sandbox                                      |
| CSS classes, CSS variables, Slidev dark/light mode        |     Supported     |                Supported                 |                Supported                 | Isolated from MeetStack host theme                        |
| `v-click` / `v-clicks` / `v-motion` + interactive buttons |     Supported     |                Supported                 | Supported (`syncPropsToRuntime={false}`) | No `GO_TO_STEP` feedback loop                             |
| `localStorage` / `sessionStorage`                         |    Persistent     |      Ephemeral (in-memory polyfill)      |      Ephemeral (in-memory polyfill)      | Discarded on reload; playback state recovered from server |
| Top-level navigation, popups, host DOM/cookies            |        N/A        |                 Blocked                  |                 Blocked                  | Enforced by `sandbox="allow-scripts"` + CSP               |

## 2. Root Cause of Blocked Local Interactivity on Stage

- `StageView.tsx` passed `interactive={false}` to `<SlidevRenderer>`, which applied `pointer-events-none` to the `<iframe>`. All Stage overlays (reactions, laser/spotlight, tooltips) already used `pointer-events-none`, so enabling `interactive={true}` on `StageView` immediately unlocks native mouse, touch, and focus interactions for all Slidev Vue components without modifying the sandbox, CSP, or Bridge Protocol `1.1.0`.

## 3. State Separation

- **Playback State (Server Authoritative):** `currentSlide`, `currentStep`, `playback.revision`, `hasNext`, `hasPrevious` — synchronized via `POST /api/presentations/:code/playback` and Socket.IO `SNAPSHOT`.
- **Interactive Component State (Slidev Runtime Local):** Slidev theme (`dark.isDark`), custom palettes, toggles, sliders, form inputs — owned by Vue inside the opaque iframe; never mutates MeetStack's global theme or session state.
- **MeetStack Host State:** Platform theme, IAM/RBAC session, operator preferences, module settings — isolated from iframe content.

## 4. Roadmap — Optional Remote Custom Actions Bridge (Future Phase 3/4)

When presentations need to expose custom controls (e.g. _Modo Noturno_, _Reset Simulation_) to the **Presenter Remote**:

- **Capability Negotiation:** Optional extension on Bridge Protocol `1.1.0` (`REGISTER_ACTIONS`, `ACTIONS_STATE_CHANGED`, `EXECUTE_ACTION`, `ACTION_RESULT`, `UNREGISTER_ACTIONS`).
- **Action Schema:** `{ id, label, description?, type: "button" | "toggle" | "select" | "range", value, options?, enabled, scope: "deck" | "slide" | "component" }`.
- **Security Invariants:** Explicit handler registration inside the runtime only (no `eval`, `Function`, or arbitrary DOM selectors); validated against session/channel/nonce and host authorization; audience cannot invoke privileged actions.
- **Backward Compatibility:** Decks without action registration continue to work identically with full local interactivity and zero remote UI clutter.
