# 12 — Independent Read-Only Frontend Audit

> **Política:** Auditoria independente estritamente **read-only** delegada via Facade Code sob `orchestration.config.json` (`FREE_ONLY` / Adaptive Model Fallback Protocol). Nenhum arquivo foi modificado pelos auditores.

## 1. Status dos Agentes Auditores

| Agente              | Address Facade    | CLI / Modelo                             | Escopo                             | Status                                                                                                                                                                      |
| :------------------ | :---------------- | :--------------------------------------- | :--------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fe-audit-perf-sec` | `a78@wal-desktop` | `codex`                                  | Performance, Segurança, Testes     | **Concluído (`m329`)**                                                                                                                                                      |
| `fe-audit-ux`       | `a77@wal-desktop` | `claude` (`freellm-fallback` / `medium`) | Arquitetura, UI/UX, Acessibilidade | **Concluído** (relatório complementar sobre `599fb08` arquivado em `wave-01-architecture-session-isolation-shell/audit-report-599fb08-historical.md` e reconciliado abaixo) |

## 2. Reconciliação da Auditoria Complementar `audit-report.md` (SHA `599fb08` → Wave 1)

> **Divergência de contagem reconciliada:** O resumo do `audit-report.md` original declara **20 findings** (3 Critical, 6 High, 5 Medium, 6 Low). Na contagem dos itens detalhados existem **18 achados** (17 problemas/riscos + 1 verificação positiva _"Deprecated HTML elements or attributes not found"_, que **não** entra como dívida técnica). Abaixo, cada item recebe ID único `UXA-01`..`UXA-18` com classificação e validação contra WCAG 2.2 / WAI-ARIA.

| ID         | Severidade Original | Severidade Reavaliada | Arquivo / Localização                            |         Classificação         |     Bloqueador Wave 1?      |          Wave Alvo           | Notas / Evidência WCAG                                                                            |
| :--------- | :-----------------: | :-------------------: | :----------------------------------------------- | :---------------------------: | :-------------------------: | :--------------------------: | :------------------------------------------------------------------------------------------------ |
| **UXA-01** |    Critical (P0)    |          Low          | `StageView.tsx` (pointer layer, brand/QR chrome) |      Confirmed (parcial)      |           **Não**           | Wave 1 (decorativo) / Wave 5 | Pointer layer é puramente decorativo: usar `aria-hidden="true"`, **não** `aria-label` (WAI-ARIA). |
| **UXA-02** |    Critical (P0)    |        Medium         | `StageView.tsx` (blackout mode)                  |           Confirmed           | **Sim** (escopo modificado) |            Wave 1            | Anúncio `aria-live="polite"` para troca de estado blackout.                                       |
| **UXA-03** |    Critical (P0)    |         High          | `apps/web/src/components/FeatureGuard.tsx`       |           Confirmed           |           **Sim**           |            Wave 1            | Gerenciamento de foco e `role="alert"` em `UnavailableFeatureView` / `RouteFeatureBoundary`.      |
| **UXA-04** |      High (P1)      |        Medium         | `StageView.tsx` (word-by-word reveal)            |           Confirmed           |             Não             |            Wave 5            | Gating por `prefersReducedMotion`.                                                                |
| **UXA-05** |      High (P1)      |        Medium         | `StageView.tsx` (progressive steps)              |           Confirmed           |             Não             |            Wave 5            | Transições de steps com `prefersReducedMotion`.                                                   |
| **UXA-06** |      High (P1)      |          Low          | `packages/ui/src/`, `StageView.tsx` (contraste)  |  Needs runtime verification   |             Não             |            Wave 5            | Verificação de contraste WCAG 2.2 AA (4.5:1 / 3:1) nos tokens.                                    |
| **UXA-07** |      High (P1)      |         High          | `apps/web/src/components/FeatureGuard.tsx`       |     Duplicate (`UXA-03`)      |     Sim (com `UXA-03`)      |            Wave 1            | Coberto pelo `role="alert"` e foco em `UnavailableFeatureView`.                                   |
| **UXA-08** |     Medium (P2)     |          Low          | `StageView.tsx` (BroadcastChannel)               |           Confirmed           |             Não             |          Wave 5 / 6          | Anúncios `aria-live` para eventos em tempo real sem poluir leitor de tela.                        |
| **UXA-09** |     Medium (P2)     |        Medium         | `packages/ui/src/SessionQRCode.tsx`              |           Confirmed           | **Sim** (fluxo pareamento)  |            Wave 1            | Alt/label e anúncio de status local/público e resultado do pareamento.                            |
| **UXA-10** |     Medium (P2)     |          Low          | `StageView.tsx` (reaction bursts)                |           Confirmed           |             Não             |            Wave 5            | Emojis decorativos; evitar anúncios excessivos por frame.                                         |
| **UXA-11** |     Medium (P2)     |        Medium         | `apps/web/src/App.tsx` (slide overview grid)     |           Confirmed           |             Não             |            Wave 5            | `aria-current="page"` no slide ativo da grade.                                                    |
| **UXA-12** |     Medium (P2)     |          Low          | `StageView.tsx` (fullscreen toggle)              |           Confirmed           |             Não             |            Wave 5            | Anúncio `aria-live="polite"` ao alternar tela cheia.                                              |
| **UXA-13** |     Medium (P2)     |        Medium         | `StageView.tsx` (touch targets mobile)           |  Needs runtime verification   |             Não             |            Wave 5            | Validar alvos >= 44x44px (WCAG 2.2 Target Size).                                                  |
| **UXA-14** |      Low (P3)       |        Medium         | `apps/web/src/App.tsx` (skip links)              |           Confirmed           |             Não             |            Wave 5            | Link "Pular para o conteúdo principal" no shell.                                                  |
| **UXA-15** |      Low (P3)       |          Low          | `apps/web/src/App.tsx` (`html lang`)             |  Needs runtime verification   |             Não             |            Wave 5            | Propagar `lang` dinâmico conforme locale ativo.                                                   |
| **UXA-16** |          —          |           —           | Verificação positiva (sem HTML depreciado)       | False positive (não é dívida) |             Não             |              —               | Excluído da contagem de dívida técnica.                                                           |
| **UXA-17** |      Low (P3)       |          Low          | `apps/web/src/App.tsx` (session code regex)      |           Confirmed           |             Não             |          Wave 1 / 5          | Regex `[A-Za-z0-9]{6}` documentado para códigos públicos de 6 chars.                              |
| **UXA-18** |      Low (P3)       |          Low          | `apps/web/src/App.tsx` (default route loading)   |       Not reproducible        |             Não             |              —               | Effect já faz early return quando `preferencesLoading \|\| capabilitiesLoading`.                  |
| **UXA-19** |      Low (P3)       |          Low          | `StageView.tsx` (poll overlay state)             |           Confirmed           |             Não             |            Wave 5            | Anunciar abertura/fechamento de enquete.                                                          |
| **UXA-20** |      Low (P3)       |        Medium         | `StageView.tsx` (session ended screen)           |           Confirmed           | **Sim** (escopo modificado) |            Wave 1            | Anúncio `aria-live="polite"` ao encerrar sessão.                                                  |

## 3. Findings Consolidados — `fe-audit-perf-sec` (`a78@wal-desktop`, mensagem `m329`)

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
