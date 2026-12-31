---
id: release-notes-v0.10.0
title: "Release Notes — v0.10.0"
description: "Release notes for v0.10.0 — stable release."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.10.0
keywords: ["release-notes-v0.10.0", "meetstack", "v0.10.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.10.0
lastUpdated: 2026-12-31
sourcePath: docs/published/en/release-notes-v0.10.0.md
visibility: public
releaseVersion: 0.10.0
releaseType: stable
---

# Release Notes — v0.10.0

- **Version:** `v0.10.0`
- **Date:** 2026-12-31
- **Type:** stable release
- **Previous version:** `v0.9.0`
- **Compare:** [v0.9.0...v0.10.0](https://github.com/waltenne/meetstack/compare/v0.9.0...v0.10.0)
- **GitHub Release:** [v0.10.0](https://github.com/waltenne/meetstack/releases/tag/v0.10.0)

## Overview

This stable release includes 1 feature, 1 improvement, 3 fixes.

## New Features

- add Socket.IO public Event Hub push, epoch-safe cache & no-cache revalidation ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

## Bug Fixes

- harden Audience Hub NAT scalability, cache/ETag, fail-closed RBAC & UI polish ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)
- harden Socket.IO room isolation, validate public subscribe & push inline projection ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)
- isolate Event Hub Socket.IO in dedicated /events namespace ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

## Maintenance

- implement Release Governance 3.0 for cycle/* integration branches ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

## Contributors

- [@waltenne](https://github.com/waltenne) — PR [#107](https://github.com/waltenne/meetstack/pull/107) · commits: `1647df4`, `1f67626`, `4e06974`, `735a378`, `de216db`

## Full Changelog

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Compare changes](https://github.com/waltenne/meetstack/compare/v0.9.0...v0.10.0)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.10.0)
