# MeetStack v0.3.0 — Release Notes (DRAFT — EN)

> **Status:** Preparation draft. Publication is currently **NO-GO** pending closure of the blockers documented in `docs/roadmap/release-v0.3.0/README.md`.

## Highlights

- **Native Slidev Integration (Beta):** Secure Slidev ZIP bundle import, opaque-origin runtime sandbox (`sandbox="allow-scripts"`), native incremental navigation (`v-click`/`v-clicks`), and local Vue component interactivity on Stage and Studio.
- **Universal QR Entry (`N+1`) & Audience Welcome Screen 3.0:** Unified audience welcome and QR entry page without losing the deck's original first slide.
- **Automatic Title Discovery:** Automatic metadata and title extraction during Slidev deck import.

## New Features

- Bridge Protocol `1.1.0` with server-authoritative confirmed playback and reload/reconnect state recovery.
- Ephemeral in-memory Web Storage polyfill for opaque-origin Slidev compatibility.
- Backward-compatible deck normalization (`normalizePresentationDeck`) for legacy Slidev decks with zero database migrations.

## Improvements & Bug Fixes

- Hardened `runtimeBaseUrl` validation, cryptographic `channelId`/`nonce` generation, and secure ZIP extraction pipeline.
- Fixed IAM/RBAC role listing pagination and stale-revision (`409`) retry handling in Presenter Remote.

## Security

- Zero HIGH/CRITICAL vulnerabilities across production dependencies (`pnpm audit`), Gitleaks, Trivy, CodeQL, and Semgrep (Slidev security scope).

## Upgrade Instructions

- **Required before upgrading:** Create a full Recovery Bundle using `scripts/backup.ts` and verify it with `scripts/backup-verify.ts`.
- No destructive database migrations are required when upgrading from `v0.2.9`.

## Breaking Changes

- None identified for `v0.2.x` installations.

## Known Limitations

- **Remote Custom Actions** are not implemented in this release (planned for future cycles).
- **Event CRM** remains disabled by default.
- Known edge case (`LOW`): issuing `GO_TO_SLIDE` for the first original slide while already on it may return to the QR Code entry screen.

## Contributors

- Verified from Git history (`waltenne`, `rdenadai`, and Dependabot/GitHub Actions automation).
