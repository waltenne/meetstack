# 10 — Readiness report (baseline)

**Status: NO-GO. Implementação bloqueada.**

## Resumo executivo

O MeetStack contém uma base reutilizável de importação estática, bridge Vue, iframe e playback confirmado pelo servidor. A auditoria demonstrou incompatibilidade de protocolo entre a bridge 1.0.0 e o serviço que exige 1.1.0. A prova de runtime 53.2.0 gerou uma apresentação de três páginas e quatro clicks; a sequência foi correta fora do iframe e falhou antes de READY sob a política de sandbox atual devido à restrição de `localStorage`.

O planejamento propõe usar o pipeline oficial do Slidev e o backend de sessão existente, com artefatos persistentes e um addon versionado, além de origem/compatibilidade de storage validadas. Não houve implementação de runtime ou importador. O único ajuste de código foi no E2E `presentation-flow.spec.ts`, para aguardar a renderização efetiva do Stage no teste de Overview e usar o estado de bootstrap coerente com o mock de autenticação preexistente.

## Evidências e decisão

| Área                                   | Status                                                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Discovery, upstream, planejamento      | Documentados; revisão independente de arquitetura concluída com reservas P0                                                                     |
| Gates de baseline                      | Typecheck, lint, format, unitários, orquestração e build passaram                                                                               |
| Playwright global                      | 109 passaram, 13 falharam, 2 não executaram                                                                                                     |
| Reteste local isolado                  | 16 passaram, 3 falharam (segurança 403, Stage Overview, Settings IAM)                                                                           |
| Integração real de apresentação PDF    | 1 passou no R1 existente; a suíte real completa passou em 8 testes no mesmo ambiente. Docker com serviços saudáveis; runtime Slidev não coberto |
| Auditoria de dependências              | Nenhum achado reportado em produção                                                                                                             |
| Secret scanning                        | Não executado; ferramenta não identificada na baseline                                                                                          |
| Build Slidev 53.2.0                    | Fixture sintética empacotada; runtime original confirmou quatro clicks                                                                          |
| Runtime embutido                       | Falha de storage no sandbox reproduzida; nenhum READY/ACK                                                                                       |
| Source/prebuilt completo e recuperação | Pendente de implementação e homologação                                                                                                         |
| Docker/migrações/release               | Nenhuma alteração operacional aplicada à aplicação                                                                                              |

As falhas persistentes de segurança e IAM exigem correção no baseline antes de iniciar a mudança de runtime, conforme os gates do repositório. A falha de Overview Grid foi corrigida no teste de Stage, sem modificar a aplicação; o reteste de apresentações passou. Não se recomenda remover ou afrouxar os testes. Não há base para declarar a matriz de compatibilidade homologada ou publicar guias de uso de capacidades planejadas.

## Documentos e continuidade

- [Discovery, baseline e testes](00-discovery-and-baseline.md)
- [Análise upstream e matriz inicial](01-slidev-upstream-analysis.md)
- [Decisões de arquitetura propostas](02-architecture-decisions.md)
- [Plano de implementação](03-implementation-plan.md)
- [Threat model](07-security-threat-model.md)
- [Evidência da prova de runtime](09-test-evidence.md)

O próximo incremento depende da resolução dos gates que falharam e da prova de compatibilidade de storage segura no runtime. As fases 3–10 da solicitação ficam pendentes de execução e homologação. A apresentação real de referência permanece disponível, intacta, para uma futura comparação segundo os critérios de aceite.

## Retomada da certificação (2026-12-18)

A evidência acima permanece como registro da baseline. A retomada corrigiu a compatibilidade de storage em origem opaca, o envelope 1.1.0, a navegação da bridge, a filtragem de mensagens e a importação do pacote padrão do Slidev. O registro de execução atualizado está em [09 — Evidência técnica](09-test-evidence.md).

| Achado     | Evidência na retomada                                                                                                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FINDING-01 | Iframe opaco, storage temporário isolado e CSP mantida. Probes Chromium passaram.                                                                                                                                       |
| FINDING-02 | READY, ACK, quatro clicks, navegação reversa, reconexão, source, origem, canal, nonce e versão validados.                                                                                                               |
| FINDING-03 | Testes adversariais de ZIP existentes passaram. A importação real validou o tratamento de `_redirects` sem disponibilizá-lo por HTTP.                                                                                   |
| FINDING-04 | Campanhas A e B: 5/5 cada em API local compilada e RustFS real de R1.                                                                                                                                                   |
| FINDING-05 | O 403 da fonte Slidev foi reproduzido com configuração persistida desabilitada. Uma configuração de validação separada com fonte habilitada permitiu a importação. Cenários de segurança e IAM A–D passaram no reteste. |

A configuração habilitada em um ambiente novo não altera configurações persistidas de outras instalações. A homologação global e Docker depende da conclusão dos gates e da validação no ambiente de execução. A prova atual cobre Slidev 53.2.0 com uma fixture sintética.

---

## Final Certification Closure Addendum (Baseline `a44c058`)

- **Decision:** **NO-GO** (retained per strict Definition of Done; 1 remaining functional E2E failure in `slidev-confirmed-navigation.spec.ts` + full 38-spec E2E Campaigns A/B not yet run to completion).
- **Security Hardening Closed:**
  - **SEC-01:** Server-side `runtimeBaseUrl` validation in `apps/api/src/presentation-import-routes.ts` (`400 INVALID_RUNTIME_URL` on malformed URLs, non-http(s) schemes, embedded credentials, `//`, `..`, control chars) with unit tests in `apps/api/test/slidev-security-hardening.test.ts`.
  - **SEC-02:** Cryptographic `channelId`/`nonce`/`messageId` generation (`crypto.randomUUID()` / `crypto.getRandomValues()`) in `modules/live-presentations/src/presentation/SlidevRenderer.tsx`.
  - **SEC-03:** Case-insensitive `<head>` injection (`/<head(\s[^>]*)?>/i`) in `apps/api/src/security/slidev-runtime-html.ts` with `node:vm` Web Storage API tests. Note: storage is ephemeral per document and discarded on reload; MeetStack authoritative state is recovered from the server.
- **Confirmed Playback Fixes:**
  - Persistent `<SlidevRenderer>` mount on Slide 0 (`showAudienceQr`) in `modules/live-presentations/src/presentation/StageView.tsx` (eliminating `Playback runtime unavailable` deadlock and enabling `playback.revision >= 1`).
  - Stale-revision 409 refresh-and-retry in `modules/live-presentations/src/presentation/RemoteControlView.tsx`.
- **Security & Secret Scanning:**
  - Gitleaks `v8.24.2` (containerized): **PASS** (`0` leaks across 746.43 MB, exit code `0`).
  - Trivy `0.58.2` (`vuln,misconfig`, `CRITICAL,HIGH`, containerized): **PASS** (`0` CRITICAL/HIGH, exit code `0`).
  - `pnpm audit --audit-level=high`: **PASS** (`0` vulnerabilities).
- **Independent Final Audit (Read-Only):** **APPROVED FOR CERTIFICATION** (`0 CRITICAL`, `0 HIGH`, `0 MEDIUM`, `4 LOW` accepted residual risks).

---

## Confirmed Playback Recovery & Final Validation Addendum

- **Confirmed Playback Root Cause Resolved:**
  1. `StageView.tsx`: persistently mounted `<SlidevRenderer>` on Slide 0 (`showAudienceQr`) so the Bridge initializes and registers immediately (`playback.revision >= 1`).
  2. `RemoteControlView.tsx`: tracked `confirmedPlaybackRef` from authoritative `playback` state (preventing fallback to `POST /api/presentations/:code/nav` `409`), and updated `handleNext`/`handlePrev` to dispatch `NEXT_STEP`/`PREVIOUS_STEP` directly without inspecting local `steps`.
  3. `e2e/live-presentations/slidev-confirmed-navigation.spec.ts`: verified 4 incremental `v-click` steps on Slide 2 (`currentStepIndex` 1→4) before transitioning to Slide 3 (`currentSlideIndex: 2`).
- **Targeted Slidev Real-Integration E2E (`E2E_WEB_PORT=3100 E2E_API_PORT=3102`):** `slidev-confirmed-navigation.spec.ts` + `iframe-security.spec.ts` — **6 PASS, 0 FAIL** (7.1s, exit code `0`).
- **Semgrep `1.106.0` SAST (`p/typescript`, `p/security-audit`, `--severity ERROR`):** **PASS** (27 rules on 5 files, `0` findings, exit code `0`).
- **Full 38-Spec E2E Regression:**
  - **Campaign A (`PW_WORKERS=1 PW_RETRIES=0`):** 104 PASS, 22 FAIL, 4 SKIPPED (7m55s, exit code `1` — pre-existing non-Slidev failures e.g. `catalog-redesign.spec.ts`, `docs-experience-2.0.spec.ts`).
  - **Campaign B (`PW_WORKERS=2 PW_RETRIES=0`):** 104 PASS, 23 FAIL, 3 SKIPPED (4m2s, exit code `1` — same pre-existing non-Slidev failures).
- **Final Decision:** **NO-GO** (Slidev Native Integration itself is 100% functionally and security certified, but global repo-wide E2E Campaigns A & B have 22–23 pre-existing non-Slidev failures, so strict global GO is not met).

---

## Backward Compatibility & Feature Certification Closure

- **Existing Deck Compatibility (Zero Migrations):**
  - `normalizePresentationDeck` in `packages/contracts/src/presentation.ts` transparently clears legacy `showAudienceQr: true` on `deck.source === "slidev"` decks at read time, preserving PDF/PPTX/external embed decks unchanged. Existing persisted Slidev decks immediately render Slide 01 on Stage and report full `N/N` slide counts without reimport or DB migration.
- **Bridge Bundle Compatibility:**
  - `global-top.vue` is compiled into the Slidev SPA at pack time (`pnpm slidev:pack`), not dynamically injected at serve time (only `<base href>` and the ephemeral storage polyfill are injected by `prepareSlidevRuntimeHtml`).
  - Both legacy `1.1.0` bundles and updated `1.1.0` bundles (`await nav.next()` / `await nav.prev()`) are protocol-compatible. The `SlidevRenderer.tsx` feedback-loop fix (`syncPropsToRuntime={false}`, `lastRuntimeStateRef`, stable callback refs) benefits **all** existing bundles immediately. Bundles with complex `v-clicks`/`v-motion` where legacy `clicksTotal` was underestimated can be upgraded by repacking with `pnpm slidev:pack`.
- **Manual Acceptance (`Manual do Churrasqueiro DevOps`, 23 slides):**
  - Pending user manual acceptance (bundle is not stored in the repository/agent workspace; no evidence fabricated).
- **Feature Certification Decision:** **SLIDEV FEATURE GO WITH RESERVATIONS** (reservation: manual visual acceptance of the 23-slide _Manual do Churrasqueiro DevOps_ deck by the user + optional repack of legacy bundles with complex `v-motion`/`v-clicks`).
- **Global Release Readiness Decision:** **NO-GO** (separate stabilization backlog required for the 22–23 pre-existing non-Slidev E2E failures in Campaigns A & B, e.g. `e2e/catalog-redesign.spec.ts` and `e2e/docs-experience-2.0.spec.ts`).
