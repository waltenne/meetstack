# 09 — Realtime & Local-First Audit

## 1. Arquitetura Socket.IO no Frontend

Canais ativos encontrados por inspeção estática:

- `modules/live-interactions/src/presentation/useQuizRealtime.ts:60` → namespace `/quiz`
- `modules/live-presentations/src/presentation/client.ts:1143` → namespace `/presentations`
- `modules/live-raffle/src/presentation/client.ts:214` → namespace raiz

Contratos compartilhados em `packages/realtime/src/` (`channels.ts`, `envelope.ts`, `index.ts`).

## 2. Pontos Positivos

- `LP/StageView.tsx:500,685-691` executa `disconnect()` corretamente no cleanup.
- Nenhum listener duplicado confirmado nos caminhos inspecionados pela auditoria independente (`a78@wal-desktop`).
- `modules/live-interactions/src/presentation/engagement-http.ts:21-26` adiciona CSRF condicionalmente e omite credentials em rotas públicas.

## 3. Riscos e Lacunas Identificadas

1. **Diferenciação insuficiente entre perda de internet externa vs servidor local (LAN):**
   - No baseline `vite preview` sem backend, o frontend dispara 8 erros de console HTTP 401/404 por rota em vez de exibir um banner unificado de **modo offline / servidor local indisponível**.
2. **Polling sobreposto em Mascot Racer (`MascotRacerStageView.tsx:37-59`, `MascotRacerParticipantView.tsx:142-162`):**
   - Polling de 1s / 1,2s não é serializado nem abortado com `AbortController`, permitindo que respostas antigas sobrescrevam estado mais recente em redes lentas/instáveis.
3. **Resiliência de sessão e projeção (`LP/PresentationShell.tsx:128-137`, `LP/StageView.tsx:93-114`):**
   - Fallback global de deck pode exibir conteúdo de sessão anterior em caso de falha ou fetch vazio na troca de sessão.
4. **Feedback visual de conectividade:**
   - Padronizar indicador de status de conexão (Online Local / Reconectando / Servidor Indisponível) em `packages/ui` para Stage, Remote e Audience.
