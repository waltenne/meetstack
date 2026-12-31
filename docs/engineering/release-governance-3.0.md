# Release Governance 3.0 — Cycle-Oriented Releases

## Overview

Release Governance 3.0 allows multi-PR product cycles (e.g., `cycle/event-management-1-0`, `cycle/people-crm-1-0`) to merge incremental PRs with full CI and Security validation **without** publishing intermediate stable releases on every PR.

## Workflow Behavior

| Branch / Target                    | MeetStack CI                    | MeetStack Security    | Release & OCI Publish                       |
| ---------------------------------- | ------------------------------- | --------------------- | ------------------------------------------- |
| PR → `cycle/*`                     | ✅ Scoped (`PR_FAST`/`PR_FULL`) | ✅ Scoped             | ❌ Never                                    |
| Push → `cycle/*`                   | ✅                              | ✅                    | ❌ Never                                    |
| PR `cycle/*` → `main` (Release PR) | ✅ Full Certification           | ✅ Full Certification | ❌ Preview only                             |
| Merge → `main`                     | ✅                              | ✅                    | ✅ Single consolidated SemVer release + OCI |
| Hotfix PR → `main`                 | ✅                              | ✅                    | ✅ Immediate patch release                  |

## SemVer & Multi-Digit Versions

- Conventional Commits and `scripts/release/commit-policy.mjs` remain authoritative.
- Multi-digit versions (`v0.10.0`, `v1.11.0`, `v1.11.55`) are parsed numerically via strict SemVer comparison.
- `release-sync/*` PRs never re-trigger release loops.

## Required Manual GitHub Ruleset Configuration (One-Time)

Because GitHub repository rulesets cannot be modified from unprivileged CI workflows, configure one optional ruleset in **Settings → Rules → Rulesets**:

- **Target:** `cycle/*`
- **Rules:** Require pull request before merging (1 approval), require status checks (`Quality Gate Aggregation`, `Security Gate Aggregation`), block force pushes.
