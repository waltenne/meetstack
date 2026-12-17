---
id: release-notes-v0.2.2
title: "Release Notes — v0.2.2"
description: "Release notes for v0.2.2 — stable release."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.2.2
keywords: ["release-notes-v0.2.2", "meetstack", "v0.2.2"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.2
lastUpdated: 2026-12-17
sourcePath: docs/published/en/release-notes-v0.2.2.md
visibility: public
releaseVersion: 0.2.2
releaseType: stable
---

# Release Notes — v0.2.2

- **Version:** `v0.2.2`
- **Date:** 2026-12-17
- **Type:** stable release
- **Previous version:** `v0.2.1`
- **Compare:** [v0.2.1...v0.2.2](https://github.com/waltenne/meetstack/compare/v0.2.1...v0.2.2)
- **GitHub Release:** [v0.2.2](https://github.com/waltenne/meetstack/releases/tag/v0.2.2)

## Overview

This stable release includes compatibility and migration notes.

## Security Fixes

- Fixes CRM mutations blocked by CSRF, API errors returned as 500, ports published by the production Compose override, login rate limit shared by every client behind the proxy, and the rate limiter denying all new keys when full. ([#41](https://github.com/waltenne/meetstack/pull/41)) — by [@rdenadai](https://github.com/rdenadai)

## Contributors

- [@rdenadai](https://github.com/rdenadai) — PR [#41](https://github.com/waltenne/meetstack/pull/41) · commits: `66bea8c`

## Full Changelog

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Compare changes](https://github.com/waltenne/meetstack/compare/v0.2.1...v0.2.2)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.2.2)
