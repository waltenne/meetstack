---
id: release-notes-v0.2.4
title: "Release Notes — v0.2.4"
description: "Release notes for v0.2.4 — stable release."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.2.4
keywords: ["release-notes-v0.2.4", "meetstack", "v0.2.4"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.4
lastUpdated: 2026-12-17
sourcePath: docs/published/en/release-notes-v0.2.4.md
visibility: public
releaseVersion: 0.2.4
releaseType: stable
---

# Release Notes — v0.2.4

- **Version:** `v0.2.4`
- **Date:** 2026-12-17
- **Type:** stable release
- **Previous version:** `v0.2.3`
- **Compare:** [v0.2.3...v0.2.4](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4)
- **GitHub Release:** [v0.2.4](https://github.com/waltenne/meetstack/releases/tag/v0.2.4)

## Overview

This stable release includes 1 fix, 2 compatibility or migration notes.

## Breaking Changes

- The Slidev runtime now uses `/runtime/&lt;capability&gt;/...`. Slidev decks imported before this change must be re-imported. Bundles with files outside the allowlist are rejected (`SLIDEV_FILE_TYPE_NOT_ALLOWED`). ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

## Bug Fixes

- Isolates the Slidev runtime: allowed file types on import, sandbox CSP on every served file, and runtime access only through a capability URL, so the audience cannot see future slides. ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

## Migrations

- None (re-import existing Slidev decks). ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

## Known Limitations

- The capability does not expire (revoke by deleting and re-importing the deck) and appears in HTTP access logs. ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

## Contributors

- [@rdenadai](https://github.com/rdenadai) — PR [#43](https://github.com/waltenne/meetstack/pull/43) · commits: `29dc8e6`

## Full Changelog

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Compare changes](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.2.4)
