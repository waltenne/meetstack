# 12 — Independent Read-Only Frontend Audit

> **Política:** Auditoria independente estritamente **read-only** delegada via Facade Code sob `orchestration.config.json` (`FREE_ONLY` / Adaptive Model Fallback Protocol). Nenhum arquivo foi modificado pelos auditores.

## 1. Status dos Agentes Auditores

| Agente | Address Facade | CLI / Modelo | Escopo | Status |
| :--- | :--- | :--- | :--- | :--- |
| `fe-audit-perf-sec` | `a78@wal-desktop` | `codex` | Performance, Segurança, Testes | **Concluído (`m329`)** |
| `fe-audit-ux` | `a77@wal-desktop` | `claude` (`freellm-fallback` / `medium`) | Arquitetura, UI/UX, Acessibilidade | **Pendente** no fechamento desta rodada (cobertura suprida parcialmente por inspeção direta estática + baseline Playwright, sem habilitar provedores pagos) |

## 2. Findings Consolidados — `fe-audit-perf-sec` (`a78@wal-desktop`, mensagem `m329`)

### Critical / P0
- **Nenhum confirmado** na inspeção estática.

### High / P1
1. **Risco de projeção cruzada entre sessões (`Live Presentations`):**
   - `PresentationShell.tsx:128-137` armazena o deck selecionado globalmente.
   - `StageView.tsx:93-114,390-397` usa esse estado como fallback e grava sob a sessão solicitada. Fetch falho/vazio mantém o deck antigo (`457-466`).
   - Tecla `N` alterna `currentSlide.notes` sem checagem de host (`983-1017,1904-1935`).
   - **Ação:** Remover fallback global, vincular cache ao `sessionId` público, manter notas apenas na UI autenticada do apresentador.
2. **`hostToken` em URL e armazenamento persistente (`Live Presentations`):**
   - `DeckPreparationView.tsx:345-346`, `PresentationShell.tsx:490` e `DeckManager.tsx:296` embutem `hostToken` na query string do controle remoto.
   - `RemoteControlView.tsx:71-95` persiste o token antes de verificar.
   - **Ação:** Preferir código de pareamento curto de uso único trocado por credencial com escopo, limpar URL (`history.replaceState`) e expirar estado local.

### Medium / P2
3. **Polling sobreposto e clock de 500ms em Mascot Racer:** `MascotRacerStageView.tsx:37-59`, `MascotRacerParticipantView.tsx:142-162`. Serializar polling, abortar no unmount/troca de sessão e isolar clocks.
4. **Retenção GPU em Three.js:** `MascotRacerThreeCanvas.tsx:206-232,386` cria/clona texturas sem `dispose()` explícito na troca/unmount. Verificar estabilização de `renderer.info.memory.textures`.
5. **Teste E2E 3D permissivo:** `e2e/mascot-racer-v3-renderer.spec.ts:111-119` aceita Three OU fallback no caminho principal. Exigir frame Three em runner WebGL e manter teste de fallback separado.

### Low / P3
6. **Waits fixos em teste visual/arte:** `e2e/mascot-racer-v34-art-assets.spec.ts:77-100`.
7. **URLs protocol-relative (`//host`) em `DocMarkdownRenderer.tsx:3-6,126-130,169-199`:** Resolver contra origem do documento e aplicar regras consistentes de link/imagem.

### Verificações Positivas
- Lazy loading confirmado em `apps/web/src/App.tsx:39-78` e `MascotRacerRenderer.tsx:15-17`.
- Cleanup `disconnect()` confirmado em `StageView.tsx:500,685-691`.
- Mermaid `strict` antes de inserção SVG em `SlideMarkdownRenderer.tsx:20-51`.
- CSRF condicional e omissão de credentials públicos em `engagement-http.ts:21-26`.
- Nenhum XSS, bypass de CSRF, listener duplicado ou vazamento de PII confirmado nos caminhos inspecionados.
