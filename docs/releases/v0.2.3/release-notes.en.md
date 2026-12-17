---
id: release-notes-v0.2.3
title: "Release Notes — v0.2.3"
description: "Release notes for v0.2.3 — stable release."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.2.3
keywords: ["release-notes-v0.2.3", "meetstack", "v0.2.3"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.3
lastUpdated: 2026-12-17
sourcePath: docs/published/en/release-notes-v0.2.3.md
visibility: public
releaseVersion: 0.2.3
releaseType: stable
---

# Release Notes — v0.2.3

- **Version:** `v0.2.3`
- **Date:** 2026-12-17
- **Type:** stable release
- **Previous version:** `v0.2.2`
- **Compare:** [v0.2.2...v0.2.3](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3)
- **GitHub Release:** [v0.2.3](https://github.com/waltenne/meetstack/releases/tag/v0.2.3)

## Overview

This stable release includes 1 fix, 2 compatibility or migration notes.

## Breaking Changes

- The Mascot Racer selection route now requires `Authorization: Bearer &lt;participantToken&gt;` (returned by join). Tabs opened before the upgrade must rejoin; in sessions with registration already closed, those participants get the timeout auto-selection. `PresentationPublicState` no longer has `nextSlideTitle`. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

## Bug Fixes

- Hardens realtime security: Mascot Racer selection requires the participant token, host socket actions are verified, audience socket events are rate limited, the next slide title is no longer sent to the audience, and the icebreaker bot works again. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

## Migrations

- None. Persisted participants without a token hash get 403 on selection instead of crashing. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

## Known Limitations

- The Mascot Racer session host token is still persisted in clear (the raffle protocol needs it). Socket poll votes are still deduplicated by the client `cid`, now rate limited. The quiz stage screen still connects as an anonymous `screen`. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

## Contributors

- [@rdenadai](https://github.com/rdenadai) — PR [#42](https://github.com/waltenne/meetstack/pull/42) · commits: `a0fa41e`

## Full Changelog

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Compare changes](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.2.3)
