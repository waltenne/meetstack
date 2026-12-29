# 06 — State Management & Data Lifecycle Audit

## 1. Arquitetura Atual de Estado

O estado global em `apps/web/src/App.tsx:105-126` é composto por 4 React Contexts aninhados:

1. `WorkspaceSettingsProvider`
2. `UserPreferencesProvider` (647 LOC)
3. `CapabilitiesProvider` (256 LOC — carrega `/api/auth/me`, `/api/auth/me/permissions`, `/api/me/capabilities` e injeta `setStudioCsrf`)
4. `UserQuickSettingsProvider`

Além deles existe `ThemeContext.tsx` em `apps/web/src/context/`. Não há biblioteca externa de cache/estado (TanStack Query, Zustand ou Redux) — os módulos gerenciam fetch, polling, timers e Socket.IO diretamente em componentes ou hooks locais.

## 2. Problemas Identificados

1. **Cascata de fetches no bootstrap sem API local:**
   - No baseline offline (`evidence/baseline-metrics.json`), cada carregamento de `/` dispara 15 requisições e registra **8 erros de console HTTP 401/404** provenientes das chamadas paralelas de auth/capabilities/settings.
2. **Estado global indevido em Live Presentations (`PresentationShell.tsx:128-137`):**
   - Deck selecionado armazenado globalmente e reutilizado como fallback em `StageView.tsx:93-114,390-397`, podendo vazar estado de uma sessão para outra.
3. **Polling não serializado e sem `AbortController` (`MascotRacerStageView.tsx:37-59`, `MascotRacerParticipantView.tsx:142-162`):**
   - Chamadas assíncronas a cada 1s / 1,2s limpam apenas o timer no unmount; respostas lentas podem chegar fora de ordem e sobrescrever estado mais recente.
4. **Clocks de 500ms em componentes raiz de visualização:**
   - `MascotRacerStageView` e `MascotRacerParticipantView` atualizam estado de topo a cada 500ms, forçando re-render desnecessário de subárvores.
5. **Re-render de Contexts:**
   - `CapabilitiesProvider` e `UserPreferencesProvider` expõem objetos amplos; qualquer atualização de preferência ou status de permissão pode re-renderizar grande parte do shell.

## 3. Recomendações (Wave 3)

- Isolar estado de sessão estritamente por `sessionId` (remover fallbacks globais).
- Padronizar helper de fetch/polling com `AbortController`, serialização e deduplicação de requests em `@meetstack/ui` ou `@meetstack/core`.
- Fatiar contextos amplos em hooks/valores memoizados de granularidade menor antes de cogitar qualquer nova biblioteca.
