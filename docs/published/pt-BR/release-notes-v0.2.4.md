---
id: release-notes-v0.2.4
title: "Release Notes — v0.2.4"
description: "Notas de versão da v0.2.4 — release estável."
category: whats-new
order: 1
locale: pt-BR
slug: release-notes-v0.2.4
keywords: ["release-notes-v0.2.4", "meetstack", "v0.2.4"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.4
lastUpdated: 2026-12-17
sourcePath: docs/published/pt-BR/release-notes-v0.2.4.md
visibility: public
releaseVersion: 0.2.4
releaseType: stable
---

# Notas de Versão — v0.2.4

- **Versão:** `v0.2.4`
- **Data:** 2026-12-17
- **Tipo:** release estável
- **Versão anterior:** `v0.2.3`
- **Comparação:** [v0.2.3...v0.2.4](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4)
- **GitHub Release:** [v0.2.4](https://github.com/waltenne/meetstack/releases/tag/v0.2.4)

## Visão geral

Esta release estável inclui 1 correção, 2 notas de compatibilidade ou migração.

## Mudanças incompatíveis

- O runtime Slidev passa a usar `/runtime/&lt;capability&gt;/...`. Decks Slidev importados antes desta mudança precisam ser reimportados. Bundles com arquivos fora da lista permitida são rejeitados (`SLIDEV_FILE_TYPE_NOT_ALLOWED`). ([#43](https://github.com/waltenne/meetstack/pull/43)) — por [@rdenadai](https://github.com/rdenadai)

## Correções de bugs

- Isola o runtime Slidev: tipos de arquivo permitidos no import, CSP com sandbox em todos os arquivos servidos e acesso ao runtime apenas por URL com capability, impedindo a plateia de ver slides futuros. ([#43](https://github.com/waltenne/meetstack/pull/43)) — por [@rdenadai](https://github.com/rdenadai)

## Migrações

- None (re-import existing Slidev decks). ([#43](https://github.com/waltenne/meetstack/pull/43)) — por [@rdenadai](https://github.com/rdenadai)

## Limitações conhecidas

- A capability não expira (revogação = apagar e reimportar o deck) e aparece em logs de acesso HTTP. ([#43](https://github.com/waltenne/meetstack/pull/43)) — por [@rdenadai](https://github.com/rdenadai)

## Contribuidores

- [@rdenadai](https://github.com/rdenadai) — PR [#43](https://github.com/waltenne/meetstack/pull/43) · commits: `29dc8e6`

## Changelog completo

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Comparar alterações](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.2.4)
