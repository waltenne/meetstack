# 06 — Runbook de Release e Documentação Automatizada

O MeetStack usa um **Release Lifecycle orientado a Pull Requests**:

`PR merged → Discovery → Classification → Version Planning → Preparation → Validation → Publication → Verification`

Contribuidores abrem PRs em Conventional Commits e **não** definem manualmente a próxima versão, não editam `package.json` para release, não criam tags e não preparam `docs/releases/vX.Y.Z`.

## 1. Responsabilidades

| Etapa                  | Workflow / comando                                                                        | Responsabilidade                                                                                                                                                                                              |
| :--------------------- | :---------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Validação preventiva   | `.github/workflows/ci.yml` (`semantic-pr`, `release-preview`)                             | Valida o título do PR e exibe no Job Summary o número do PR, commits, tipos, maior impacto, versão atual, estimativa, elegibilidade e breaking changes. Nunca publica.                                        |
| Quality/Security Gates | `.github/workflows/ci-reusable.yml` e `security.yml`                                      | Fonte única dos gates; usados no PR e novamente no SHA exato de cada release (`ref` + `force_full`).                                                                                                          |
| Planejamento           | `.github/workflows/release.yml` job `plan`                                                | Descobre PRs mergeados na `main` via API (com paginação), recupera commits originais de cada PR, classifica individualmente, ordena por merge e calcula versões sequenciais.                                  |
| Preparação/Publicação  | `.github/workflows/release.yml` job `publish-release` + `scripts/release/release-cli.mjs` | Gera e valida documentação/metadados, reconcilia tags órfãs, cria tag/GitHub Release de forma idempotente para o `integratedSha` de cada PR e abre PR de sincronização documental compatível com os Rulesets. |
| Dry-run/manual         | `.github/workflows/release-plan.yml` e comandos locais                                    | Planejamento read-only, preview de PR, geração sem escrita e reconciliação controlada (dry-run por padrão).                                                                                                   |

## 2. Comandos locais

```bash
# Planejamento read-only (auto ignora PRs em manualReconciliation)
make release-plan MODE=auto
make release-plan MODE=reconcile PRS=36,37,38

# Preview do impacto de um PR (antes do merge; versão é apenas estimativa)
make release-preview PR=38

# Geração documental em memória/sem escrita (MODE=auto|reconcile, PRS=...)
make release-dry-run MODE=reconcile PRS=36,37,38

# Validação de docs de release, manifesto, versão do package.json e tag
make release-validate

# Reconciliação controlada de contribuições já mergeadas (dry-run por padrão)
make release-reconcile
make release-reconcile APPLY=true   # somente após revisar o dry-run e com autorização

# Equivalência via pnpm
pnpm release:plan -- --mode reconcile --prs 36,37,38
pnpm release:preview -- --pr 38
pnpm release:dry-run -- --mode reconcile --prs 36,37,38
pnpm release:validate
pnpm release:reconcile -- --mode reconcile --dry-run
```

A preparação local com escrita também formata os arquivos gerados e atualiza o índice de documentação. O CLI lê `GITHUB_TOKEN`/`GH_TOKEN` (ou `gh auth token` localmente, sem imprimir o valor), usa `GITHUB_REPOSITORY`/`--repo` e nunca escreve tags/releases em `plan`, `preview`, `prepare --dry-run` ou `reconcile` sem `APPLY=true`/`--apply`.

## 3. Fluxo automático após merge na `main`

1. O `release.yml` é disparado por `push` na `main`, `schedule` diário de reconciliação e `workflow_dispatch` restrito a `refs/heads/main`.
2. **Discovery + Classification:** o job `plan` lista PRs mergeados na `main`, filtra os já processados (estado durável, manifesto, marcadores de GitHub Releases, ancestralidade em relação à tag estável) e PRs em `manualReconciliation` no modo `auto`. Para cada PR pendente recupera **todos** os commits originais via API paginada (`per_page=100`, limite explícito que aborta se truncado) e classifica com `MAJOR > MINOR > PATCH > NONE`.
3. **Version Planning:** processa na ordem de merge (`merged_at`, depois número). Breaking changes sempre `MAJOR` (inclusive `0.x`); `feat` → `MINOR`; `fix`/`perf` → `PATCH`; demais tipos sem breaking → `NONE`. Um PR gera no máximo uma release; `NONE` encerra com sucesso e registra decisão/motivo sem tag/release.
4. **Quality Gates:** para cada release planejada (incluindo recuperação), os workflows reutilizáveis `ci-reusable.yml` e `security.yml` rodam em matrix com `ref = integratedSha` e `force_full: true`, garantindo que o SHA validado é o código publicado. O `HEAD` do checkout é comparado ao `ref` solicitado.
5. **Preparation + Validation:** o job `publish-release` gera deterministicamente `CHANGELOG.md`, release notes PT-BR/EN em `docs/releases/vX.Y.Z/` e `docs/published/`, `docs/releases/releases-manifest.json`, `docs/releases/README.md`, blocos de versão dos READMEs, catálogo/busca do portal, versões de `package.json`/apps, `docs/releases/vX.Y.Z/release-metadata.json` e `docs/releases/release-state.json`. Em seguida formata, atualiza o índice do portal e valida cada versão com `validate-release-docs.mjs` (checksums, paridade bilíngue, ausência de segredos/pendências) e validadores de docs/i18n/README. Qualquer falha impede a publicação.
6. **Publication:** para cada release, verifica ancestralidade do `integratedSha` na `main`, cria a tag `vX.Y.Z` no SHA do PR (ou verifica tag existente no mesmo SHA) e cria a GitHub Release com as notas geradas + marcador `<!-- meetstack-release-state: ... -->`. Nunca move/sobrescreve tags; conflito de SHA aborta.
7. **Verification + Sync:** reexecuções são idempotentes (marcador/estado/manifesto). Após publicar, uma branch `release-sync/vX.Y.Z` com commit `chore(release): sync vX.Y.Z release metadata and documentation` é enviada e um PR é aberto/atualizado via `GITHUB_TOKEN`. Se houver PR/branch de sincronização com releases publicadas ainda ausentes na `main`, o novo metadata é gerado sobre essa branch (merge com a `main`). Branches cujas versões publicadas já constam no manifesto da `main` com o mesmo SHA são ignoradas, inclusive quando o PR correspondente ainda está aberto. Como PRs criados pelo `GITHUB_TOKEN` não disparam workflows de `pull_request` automaticamente, o job dispara `ci.yml` pela API REST de workflow dispatch (`POST /repos/{owner}/{repo}/actions/workflows/ci.yml/dispatches`, usando `actions: write`). Nenhum PAT é necessário. Se a criação do PR de sync falhar após a publicação, a próxima execução detecta o marcador da GitHub Release ausente no manifesto e gera um plano `syncOnly`/reparo que regenera a documentação e abre o PR de sincronização sem criar nova versão; releases NONE são registradas no artefato/Job Summary do plano e re-derivadas de forma idempotente do histórico de PRs mergeados.

### Relação entre SHA publicado e metadados

- **Código publicado:** tag `vX.Y.Z` e GitHub Release apontam para o SHA validado — o `integratedSha` do PR mergeado na `main`, ou o HEAD atual da `main` quando os únicos commits posteriores são commits de release/metadata permitidos (`ci(release):`, `chore(release):`, `docs(release):` em docs/workflows/scripts de release). A decisão e o manifesto preservam ambos (`integratedSha` do PR e `publishedSha`/`sourceRevision`).
- **Notas da release:** o corpo da GitHub Release é o conteúdo de `docs/published/en/release-notes-vX.Y.Z.md` gerado a partir dos commits daquele PR, com marcador de estado no rodapé.
- **Metadados versionados:** `sourceRevision`/`integratedSha` no manifesto, `docs/releases/vX.Y.Z/release-metadata.json` e `docs/releases/release-state.json` registram o mesmo SHA. O merge do PR `release-sync` persiste esses arquivos na `main`; o conteúdo publicado na tag não depende desse merge.
- **Versão exibida:** builds de release podem injetar `MEETSTACK_BUILD_VERSION` (variável de build/web e build arg Docker/compose) para que web (`__APP_VERSION__`) e API (`/health`) exibam a versão publicada; após o merge do PR de sync, `package.json`/apps também ficam alinhados.

## 4. Reconciliação das contribuições pendentes (#36, #37, #38)

Estado atual: `v0.2.0` é a última release estável publicada (`5e6caf854e1302746ecc5990aa48eb7652457f76`). Foram mergeados depois dela:

| PR  | Commits                                                                    | Impacto | Decisão esperada                                                       |
| :-- | :------------------------------------------------------------------------- | :------ | :--------------------------------------------------------------------- |
| #36 | `fix(deps): migrate Tailwind CSS to v4.3.5`                                | PATCH   | `v0.2.1`                                                               |
| #38 | `chore(i18n): check parity...` + `feat(i18n): add Spanish (es) UI catalog` | MINOR   | `v0.3.0` (base `v0.2.1`; com base `v0.2.0` também resulta em `v0.3.0`) |
| #37 | quatro commits `test(...)`                                                 | NONE    | sem release; decisão registrada                                        |

Os três estão em `manualReconciliation` em `docs/releases/release-state.json` para que o fluxo automático **não** publique releases históricas durante o desenvolvimento da correção. Recomenda-se executar a reconciliação antes de mergear novos PRs `feat`/`fix`/`perf`, pois esses PRs podem consumir as próximas versões (por exemplo `v0.3.0`) e alterar as versões esperadas para `#36/#38`. Procedimento controlado:

1. Rode `make release-reconcile` (dry-run read-only) e revise as decisões/arquivos planejados.
2. Opcionalmente execute o dry-run completo: `make release-dry-run MODE=reconcile PRS=36,37,38`.
3. Com autorização do mantenedor, publique pela UI **Actions → Release → Run workflow** (`mode=reconcile`, `dry_run=false`, opcionalmente `pull_requests=36,37,38`) ou via `make release-reconcile APPLY=true`.
4. Verifique tags `v0.2.1` e `v0.3.0`, GitHub Releases, `release-state.json` no PR de sync e o job summary. #37 permanece sem tag/release.

## 5. Recuperação, concorrência e rollback

- **Eventos perdidos / merges simultâneos:** cada execução reconcilia todo o backlog pendente a partir do estado durável; `concurrency: release-main` com `cancel-in-progress: false` evita execução concorrente, e a estratégia não depende apenas da fila de concurrency.
- **Tag criada sem GitHub Release:** reexecute o workflow; o plano gera `recover-release` para a tag no SHA esperado — inclusive quando o PR está em `manualReconciliation`, pois recuperar uma release existente não publica uma versão nova — e cria a release ausente sem mover a tag. Tags órfãs sem fonte confiável de notas são reportadas como `orphanWarnings` sem bloquear outras releases; tags órfãs com entrada versionada no manifesto são recuperadas pelo fluxo normal.
- **Tag em SHA divergente:** aborta com `TAG_CONFLICT`; nunca mova/sobrescreva a tag.
- **Release existente divergente:** aborta com `RELEASE_CONFLICT` sem alterar a release existente.
- **Falha em Quality Gate:** nenhuma tag/release é criada; corrija via novo PR e reexecute (idempotente).
- **Falha no PR de sincronização:** a tag/release publicados permanecem válidos; reexecute ou atualize a branch `release-sync/vX.Y.Z` por PR normal. Se a branch remota divergir, limpe-a manualmente com autorização (o script não faz force push).
- **Rollback de release:** nunca apague ou mova tag pública consumida. Publique patch `vX.Y.(Z+1)` com `fix:`/`revert:` (ou PR com breaking change para MAJOR) e reverta o commit problemático em PR normal.

## 6. Documentação Relacionada

- [Arquitetura CI/CD](02-ci-cd-architecture.md)
- [Política de Versionamento](03-release-versioning-policy.md)
- [Segurança e Quality Gates](04-security-quality-gates.md)
- [Governança de Repositório](05-repository-governance.md)
- [Índice de Releases](../../releases/README.md)
- [Manifesto de Releases](../../releases/releases-manifest.json)
- [Estado de reconciliação](../../releases/release-state.json)
