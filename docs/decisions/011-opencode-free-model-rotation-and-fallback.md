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
   - Evaluates initial candidates:
     - `opencode/big-pickle`: **APPROVED** ($0.00 in/out, active, tools enabled).
     - `opencode/deepseek-v4.1-flash-free`: **REJECTED** (absent from current active catalog).
     - `opencode/mimo-v2.6-flash-free`: **REJECTED** (absent / deprecated in current catalog).
     - `opencode/nemotron-3.5-lightning-free`: **REJECTED** (lightning version absent; super version available).
   - Additional free models approved dynamically:
     - `opencode/gpt-5-nano` (Context: 400,000 tokens)
     - `opencode/hy3-preview-free` (Context: 256,000 tokens)
     - `opencode/minimax-m2.5-free` (Context: 204,800 tokens)
     - `opencode/nemotron-3-super-free` (Context: 204,800 tokens)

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
