# 11. OpenCode Integration, Free Model Rotation, and Capacity Suspension

Date: 2026-11-19
Status: Accepted

## Context

The MeetStack platform operates under an autonomous multi-agent engineering workflow governed via Facade. In Phase 04, we established a tripartite orchestration model involving Antigravity (`#a5`, `Strut`), Codex (`#a4`, `Nickel`), and Claude Code (`#a8`, `Rover`).

Prompt 05 mandates the inclusion of **OpenCode** (`#a10`, `Bit`) as a fourth development agent dedicated to low-to-moderate risk tasks (documentation, unit testing, small refactors, log analysis, and targeted bug fixes).

### Fundamental Constraint: FREE_ONLY Policy

OpenCode must operate **exclusively on zero-cost free models**. Under no circumstances may OpenCode incur monetary charges, consume paid API credits, or trigger paid fallback tiers—even if billing credentials or account credits are present.

## Decision

We have extended `@meetstack/core` with a dedicated free-model governance engine consisting of four decoupled architectural components:

1. **`FreeModelRegistry`**:
   - Queries the official OpenCode catalog dynamically (`~/.cache/opencode/models.json` or live service endpoints).
   - Enforces the `FREE_ONLY` gate:
     - `cost.input === 0` and `cost.output === 0`.
     - Rejects any model with missing, inconsistent, or non-zero pricing (`reject_unknown_pricing: true`).
     - Rejects deprecated or locked models (`status !== "deprecated" && status !== "locked"`).
     - Requires tool-calling capabilities (`tool_call: true`).
     - Restricts models to authorized free providers (`allowed_providers: ["opencode"]`).
   - Approved Free Models (12 verified $0.00 zero-cost models):
     - `opencode/beam-free` (Beam Free)
     - `opencode/big-pickle` (Big Pickle)
     - `opencode/deepseek-v4.1-flash-free` (DeepSeek V4.1 Flash Free)
     - `opencode/flint-40b-free` (Flint 40B Free)
     - `opencode/hy4-flash-free` (Hy4 flash Free)
     - `opencode/iceman-free` (Iceman Free)
     - `opencode/inkling-2-small-free` (Inkling 2 Small Free)
     - `opencode/longcat-2.5-free` (LongCat 2.5 Free)
     - `opencode/mimo-v2.6-flash-free` (MiMo-V2.6-Flash Free)
     - `opencode/nemotron-3.5-lightning-free` (Nemotron 3.5 Lightning Free)
     - `opencode/nemotron-3.5-super-vl-free` (Nemotron 3.5 Super VL Free)
     - `opencode/tidepool-alpha-free` (Tidepool Alpha Free)
   - Explicitly Rejected Paid Models:
     - `opencode/grok-build-0.1`: **REJECTED** ($1.00 input, $2.00 output, $0.20 cache read).

2. **`FreeModelScheduler`**:
   - Implements ordered rotation (`ordered_fallback`) among eligible free models.
   - Detects individual model rate limits (HTTP 429 / concurrency limits) and applies exponential backoff with jitter and `Retry-After` adherence.
   - Detects shared provider limits (account quota, global provider rate limits) and suspends all models from the affected provider simultaneously.
   - Preserves task context, modified files, and partial execution results across model switches.

3. **`SensitiveDataFilter`**:
   - Inspects task titles, descriptions, payloads, and affected file lists before delegation.
   - Prohibits routing tasks involving secrets, `.env` files, API tokens (`sk-*`, `cc_*`, Bearer), or participant personal identifying information (PII) to free external models.
   - Automatically diverts sensitive tasks to trusted peer agents (`codex`, `antigravity`, or `claude`).

4. **Automatic Suspension & Resumption (`WAITING_FOR_FREE_CAPACITY`)**:
   - When all eligible free models are in cooldown or exhausted, OpenCode automatically enters the state `WAITING_FOR_FREE_CAPACITY`.
   - The task scheduler immediately releases unstarted tasks and redistributes workloads among Antigravity, Codex, and Claude Code without interrupting independent pipelines.
   - Checkpoints and modified file state are persisted to disk (`.orchestration/checkpoints.json` and `.orchestration/agent-states.json`).
   - When cooldown windows elapse or capacity is restored, models are verified to still be free before re-integration.

## Roster Topology

| Agent           | Alias            | CLI        | Role                           | Model / Policy                 | Priority |
| --------------- | ---------------- | ---------- | ------------------------------ | ------------------------------ | -------- |
| **Antigravity** | `#a5` (`Strut`)  | `agy`      | Orchestrator & Frontend/Infra  | Default                        | 1        |
| **Codex**       | `#a4` (`Nickel`) | `codex`    | Backend, PostgreSQL & Security | Default                        | 2        |
| **Claude Code** | `#a8` (`Rover`)  | `claude`   | Architecture, Review & Docs    | `freellm-fallback` (`medium`)  | 3        |
| **OpenCode**    | `#a10` (`Bit`)   | `opencode` | Docs, Unit Tests & Refactors   | `FREE_ONLY` (Dynamic rotation) | 4        |

## Verification & Test Scenarios

The implementation was validated against a 20-scenario automated test suite in `packages/core/test/opencode-orchestration.test.ts`:

1. Multi-model free initialization.
2. Dynamic discovery of newly added free models.
3. Strict exclusion of paid models ($ > 0).
4. Strict exclusion of models with missing/unknown pricing.
5. Automatic disqualification of deprecated models.
6. Rate limit (429) detection on primary model.
7. Seamless rotation to secondary free model.
8. Cascading rotation to tertiary free model.
9. Task continuity across multiple model switches.
10. Shared provider quota exhaustion and group suspension.
11. Catastrophic exhaustion of all free models in catalog.
12. Transition of OpenCode to `WAITING_FOR_FREE_CAPACITY`.
13. Atomic checkpoint persistence to disk.
14. Cooldown expiration and automatic capacity recovery.
15. Preservation of affected files and partial results during rotation.
16. Duplicate execution prevention for running/completed tasks.
17. Rejection of unapproved paid fallback attempts.
18. Peer agent workload continuity when OpenCode is suspended.
19. Safe global suspension when all 4 agents are exhausted.
20. Sensitive data filter blocking `.env` and secrets from free models.
