# 07 — Multiagent Execution Plan (Wave 3)

## Governance & Policy

- **Orchestrator:** Facade Code (`orchestration.config.json`, `FREE_ONLY` policy, Adaptive Model Fallback Protocol).
- **Pre-execution prerequisite:** Run `pnpm install` inside `~/Documents/projects/github-waltenne/meetstack-wave-3-state-management` before running `make orchestration-status`, `make agents-check`, tests, or builds (initial check in fresh worktree lacked `node_modules` / `zod`).
- **Scope guard:** Preserve frozen Wave 1 (`b0f3141`), Wave 2 (`b85c1c3`), and Wave 2D (`1b049c0`). No push, PR, merge, tags, or OCI publish.

## Agent Role Allocation

| Phase                                     | Owner Role (per `orchestration.config.json`)        | Deliverable                                            |
| :---------------------------------------- | :-------------------------------------------------- | :----------------------------------------------------- |
| Phase 1 — Shared Polling / Abort Helper   | `orchestrator` / implementation agent               | Minimal browser-safe helper + unit tests               |
| Phase 2 — Bootstrap & Context Slicing     | `architecture_review_docs` + implementation         | Gated auth/settings fetches + sliced/memoized contexts |
| Phase 3 — Mascot Racer Clock Isolation    | implementation agent                                | Leaf clock components; zero root 500ms re-render       |
| Phase 4 — Offline Banner & Realtime Guard | implementation + `backend_database_security` review | Standard banner + monotonic version guard              |
| Phase 5 — Independent Verification        | read-only Facade audit                              | Regression, race-condition tests, HTTP/render delta    |

## Adaptive Model Fallback

- On quota exhaustion or agent error, persist checkpoint under `.agents/continuity/` and fall back via `agent-continuity` / Facade without enabling paid providers.
- If no authorized capacity remains, mark `TASK_BLOCKED` explicitly with full state preserved.
