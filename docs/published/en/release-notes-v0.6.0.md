---
id: release-notes-v0.6.0
title: "Release Notes — v0.6.0"
description: "Release notes for v0.6.0 — stable release."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.6.0
keywords: ["release-notes-v0.6.0", "meetstack", "v0.6.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.6.0
lastUpdated: 2026-12-31
sourcePath: docs/published/en/release-notes-v0.6.0.md
visibility: public
releaseVersion: 0.6.0
releaseType: stable
---

# Release Notes — v0.6.0

- **Version:** `v0.6.0`
- **Date:** 2026-12-31
- **Type:** stable release
- **Previous version:** `v0.5.1`
- **Compare:** [v0.5.1...v0.6.0](https://github.com/waltenne/meetstack/compare/v0.5.1...v0.6.0)
- **GitHub Release:** [v0.6.0](https://github.com/waltenne/meetstack/releases/tag/v0.6.0)

## Overview

This stable release includes 1 feature, 1 fix.

## New Features

- implement Wave 7 PR 1 — Event Core contracts, Drizzle migration, repositories, and service ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

## Bug Fixes

- enforce archived event immutability, default-channel uniqueness, and InMemory updatedAt parity ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

## Testing & Quality

- add shared InMemory & Postgres repository contract tests with parallel optimistic concurrency and register in suite-runner ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

## Dependencies

- bump ws override to &gt;=8.23.2 for high-severity advisories ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

## Contributors

- [@waltenne](https://github.com/waltenne) — PR [#100](https://github.com/waltenne/meetstack/pull/100) · commits: `9724594`, `ac51be1`, `d55e06e`, `ecefa99`

## Full Changelog

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Compare changes](https://github.com/waltenne/meetstack/compare/v0.5.1...v0.6.0)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.6.0)
