# MeetStack Semantic Versioning & Release Policy

MeetStack adheres to [Semantic Versioning 2.0.0](https://semver.org/) and [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).

## 1. Uniform SemVer Policy (Including `0.x.y`)

MeetStack applies a **uniform semantic increment policy** across all versions, including the `0.x.y` series:

- **MAJOR (`X.0.0`)**:
  - Any incompatible change in supported public contracts (`BREAKING CHANGE:` footer or `!` marker on **any** commit type: `feat!`, `fix!`, `refactor!`, `perf!`, etc.).
  - Breaking changes **always** compute a **MAJOR** increment (`0.3.8 -> 1.0.0`, `0.4.0 -> 1.0.0`, `1.2.3 -> 2.0.0`). MeetStack **does not** silently downgrade breaking changes to MINOR or PATCH during `0.x.y`.
- **MINOR (`0.Y.0` / `X.Y.0`)**:
  - Backwards-compatible new features, modules, or public contract expansions (`feat`).
- **PATCH (`0.x.Z` / `X.Y.Z`)**:
  - Backwards-compatible bug fixes (`fix`), security fixes, compatible performance improvements (`perf`), stability improvements, and reverts (`revert`).
- **NONE (NO RELEASE)**:
  - `docs`, `test`, `ci`, `chore`, `style`, purely internal `refactor`, and governance-only changes without product impact.
- **Priority**: `MAJOR > MINOR > PATCH > NONE`. Multiple commits since the last release resolve to the single highest semantic impact.

## 2. Transition to `1.0.0` (Calculation vs. Publication Authorization)

Semantic calculation is strictly separated from publication authorization:

- `0.4.0` + Breaking Change → candidate version **`1.0.0`** (`MAJOR`).
- Publishing the **first stable `1.0.0`** release requires **explicit maintainer approval**.
- Without explicit approval:
  - The `MAJOR` calculation and candidate version `1.0.0` are **preserved** (never downgraded).
  - Only **stable** publication is blocked, with the block reason recorded in Release Preview.
  - Preparing a **pre-release** (e.g., `1.0.0-alpha.1`, `1.0.0-beta.1`, `1.0.0-rc.1`) remains permitted.

## 3. Public Compatibility Contract

| Surface                                                                                        | Classification                | Versioning                               |
| ---------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------- |
| REST API (`/api/*`, `/health`, `/health/live`, `/health/ready`, `/health/startup`, `/metrics`) | Public                        | Product SemVer                           |
| Socket.IO event contracts (`@meetstack/realtime`)                                              | Public                        | Product SemVer                           |
| Web UI & core event workflows                                                                  | Public                        | Product SemVer                           |
| Environment variables & `docker-compose.yml` self-hosted deployment                            | Public                        | Product SemVer                           |
| Import/Export formats (CSV, Slidev packs)                                                      | Public                        | Product SemVer                           |
| Database persistence & Drizzle migrations                                                      | Public (backwards-compatible) | Independent migration sequence           |
| Slidev Bridge Protocol (`meetstack-slidev-bridge`)                                             | Public protocol               | Independent protocol SemVer (`1.1.0`)    |
| Internal packages (`@meetstack/core`, `@meetstack/ui`, `@meetstack/config`)                    | Internal                      | Workspace internal (`0.1.0`)             |
| Experimental features (flagged)                                                                | Experimental                  | Exempt from strict SemVer until promoted |

## 4. Version Source of Truth

- **Authoritative product version**: Root `package.json`, lockstep-synced with `apps/api/package.json` and `apps/web/package.json`.
- **Build injection**: `MEETSTACK_BUILD_VERSION` is injected at build time into API (`APP_VERSION`), Web (`__APP_VERSION__`), and OCI label `org.opencontainers.image.version`.
- **Traceability**: Every release records `version`, `gitSha`, `buildDate`, `ociDigest`, and `releaseId`.

## 5. Release Channels & OCI Tags

| Channel           | Tag Example         | OCI Tags                                          | Advances `latest`/`stable`? |
| ----------------- | ------------------- | ------------------------------------------------- | --------------------------- |
| Stable            | `v0.5.0` / `v1.0.0` | `0.5.0`, `0.5`, `stable`, `latest`, `sha-<short>` | Yes                         |
| Release Candidate | `v1.0.0-rc.1`       | `1.0.0-rc.1`, `rc`, `sha-<short>`                 | No                          |
| Beta              | `v1.0.0-beta.1`     | `1.0.0-beta.1`, `beta`, `sha-<short>`             | No                          |
| Alpha             | `v1.0.0-alpha.1`    | `1.0.0-alpha.1`, `alpha`, `sha-<short>`           | No                          |

Exact version tags are **immutable**. Build Once artifacts are promoted by digest rather than rebuilt.

## 6. Hotfixes & Maintenance Branches

- Hotfixes on `main` are released directly as `PATCH` without waiting for an engineering wave to finish.
- Maintenance branches (`release/<major>.<minor>.x`) are created **only** when an active deployed minor line requires backported security/critical fixes. Currently, no `release/0.3.x` branch is required.
