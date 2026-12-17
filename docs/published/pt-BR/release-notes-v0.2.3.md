---
id: release-notes-v0.2.3
title: "Release Notes — v0.2.3"
description: "Notas de versão da v0.2.3 — release estável."
category: whats-new
order: 1
locale: pt-BR
slug: release-notes-v0.2.3
keywords: ["release-notes-v0.2.3", "meetstack", "v0.2.3"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.3
lastUpdated: 2026-12-17
sourcePath: docs/published/pt-BR/release-notes-v0.2.3.md
visibility: public
releaseVersion: 0.2.3
releaseType: stable
---

# Notas de Versão — v0.2.3

- **Versão:** `v0.2.3`
- **Data:** 2026-12-17
- **Tipo:** release estável
- **Versão anterior:** `v0.2.2`
- **Comparação:** [v0.2.2...v0.2.3](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3)
- **GitHub Release:** [v0.2.3](https://github.com/waltenne/meetstack/releases/tag/v0.2.3)

## Visão geral

Esta release estável inclui 1 correção, 2 notas de compatibilidade ou migração.

## Mudanças incompatíveis

- A rota de seleção do Mascot Racer passa a exigir `Authorization: Bearer &lt;participantToken&gt;` (retornado no join). Abas abertas antes da atualização precisam entrar de novo; em sessões com inscrição já fechada, esses participantes ficam com a seleção automática por timeout. `PresentationPublicState` não tem mais `nextSlideTitle`. ([#42](https://github.com/waltenne/meetstack/pull/42)) — por [@rdenadai](https://github.com/rdenadai)

## Correções de bugs

- Reforça a segurança do tempo real: seleção do Mascot Racer exige token do participante, ações de host por socket são verificadas, eventos da plateia por socket têm limite de taxa, o título do próximo slide não é mais enviado à plateia e o bot de quebra-gelo volta a funcionar. ([#42](https://github.com/waltenne/meetstack/pull/42)) — por [@rdenadai](https://github.com/rdenadai)

## Migrações

- None. Persisted participants without a token hash get 403 on selection instead of crashing. ([#42](https://github.com/waltenne/meetstack/pull/42)) — por [@rdenadai](https://github.com/rdenadai)

## Limitações conhecidas

- O token de host da sessão do Mascot Racer continua persistido em texto puro (necessário para o protocolo do sorteio). Votos de enquete por socket continuam deduplicados pelo `cid` do cliente, agora com limite de taxa. A tela de palco do quiz continua conectando como `screen` anônimo. ([#42](https://github.com/waltenne/meetstack/pull/42)) — por [@rdenadai](https://github.com/rdenadai)

## Contribuidores

- [@rdenadai](https://github.com/rdenadai) — PR [#42](https://github.com/waltenne/meetstack/pull/42) · commits: `a0fa41e`

## Changelog completo

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Comparar alterações](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.2.3)
