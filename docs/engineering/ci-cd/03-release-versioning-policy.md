# 03 — Política Oficial de Versionamento e Releases

## 1. Política

O MeetStack adota **Semantic Versioning 2.0.0** e **Conventional Commits** como política oficial. A classificação é feita **por Pull Request mergeado na `main`**, a partir dos commits originais recuperados pela API do GitHub — não por uma inferência sobre o título do PR nem sobre o intervalo inteiro desde a última tag.

Prioridade de impacto:

`MAJOR > MINOR > PATCH > NONE`

| Impacto   | Conventional Commit                                                                                            | Próxima versão a partir de `v0.2.0` |
| :-------- | :------------------------------------------------------------------------------------------------------------- | :---------------------------------- |
| **MAJOR** | `feat!:`, `fix!:`, `refactor!:`, qualquer tipo válido com `!`, footer `BREAKING CHANGE:` ou `BREAKING-CHANGE:` | `v1.0.0` (inclusive na série `0.x`) |
| **MINOR** | `feat`, `feat(scope)`                                                                                          | `v0.3.0`                            |
| **PATCH** | `fix`, `perf` e variações com escopo (`fix(security)`, `fix(deps)` quando forem correção efetiva do produto)   | `v0.2.1`                            |
| **NONE**  | `docs`, `ci`, `chore`, `test`, `style`, `build`, `refactor`, `revert` (sem breaking change)                    | sem release                         |

Regras complementares:

1. **Breaking change tem prioridade absoluta**, independentemente do tipo original. `docs!:`, `ci!:` ou um `chore` com footer `BREAKING CHANGE:` incrementam **MAJOR**. A antiga política que convertia breaking em MINOR durante `0.x` foi removida: `v0.2.0 → v1.0.0`.
2. **PATCH** é reservado a `fix` e `perf`. `refactor`, `revert`, `style`, `build`, `ci`, `docs`, `chore` e `test` são NONE salvo breaking change.
3. **Commits não convencionais** não geram incremento por inferência; são identificados, reportados no Release Preview e registrados na decisão. Título do PR é usado para documentação/validação e squash merge, nunca para substituir silenciosamente a análise dos commits.
4. **Classificação por PR**: todos os commits originais do PR são analisados (header, corpo e footers) com paginação da API; o maior impacto entre eles define o resultado. Dez commits `feat` no mesmo PR incrementam MINOR uma única vez. É gerada no máximo uma release por PR.
5. **NONE**: o workflow termina com sucesso, registra os commits analisados e o motivo, não cria tag, não altera a versão do projeto e não publica GitHub Release. `docs+ci`, `docs+test+chore`, `refactor+test` → NONE; `fix+docs`, `fix+fix+fix`, `perf+docs` → PATCH; `feat+fix+docs`, `feat+feat+feat`, `feat+test+ci` → MINOR; `feat+fix+BREAKING CHANGE`, `docs!+ci` → MAJOR.
6. **Mesma estratégia para todos os merges**: squash, merge commit, rebase, forks, contribuidores externos, Dependabot e PRs do mantenedor. O SHA integrado na `main` é resolvido a partir do PR mergeado (merge commit, evento `merged` ou commit associado na `main`) e verificado por ancestralidade.
7. **Pré-releases** são ignoradas no cálculo da próxima versão estável. Reexecuções idempotentes e tags coerentes são tratadas sem mover tags.

## 2. Baseline e reconciliação

- A referência de versão é a **última versão estável efetivamente publicada** (tag + GitHub Release não-rascunho/não-pré-release), combinada com a maior tag estável existente para impedir colisão.
- Tags estáveis sem GitHub Release são detectadas e reconciliadas de forma controlada (`planOrphanTagReconciliation` + `reconcile-tags`/`execute`): se a tag corresponder ao SHA integrado de um PR mergeado, a release de recuperação é gerada a partir dos commits originais do PR (mesmo sem manifesto local); se houver entrada versionada no manifesto, as notas existentes são reutilizadas; a tag nunca é movida. Somente quando nenhuma fonte confiável de notas existe a reconciliação é bloqueada.
- O estado atual conhecido: `v0.2.0` publicado em `5e6caf854e1302746ecc5990aa48eb7652457f76` (merge do PR #35). PRs #36/#38/#37 foram mergeados depois e estão listados em `manualReconciliation` em `docs/releases/release-state.json` para não publicar releases históricas automaticamente durante o desenvolvimento; a reconciliação controlada é feita por `make release-reconcile` ou `workflow_dispatch` com `mode=reconcile`.

## 3. Versionamento do monorepo

- **Versão global do produto:** `package.json` da raiz; acompanha a versão distribuída. `apps/api` e `apps/web` acompanham a versão global quando estão alinhados.
- **Pacotes internos independentes:** `packages/*` e `modules/*` mantêm suas versões próprias (`0.1.0`) e não são alterados pelo gerador de release.
- **Versão exibida na aplicação:** web usa `__APP_VERSION__` definido em `apps/web/vite.config.ts` (`MEETSTACK_BUILD_VERSION` > `MEETSTACK_VERSION` > `package.json`); API usa `APP_VERSION` em `apps/api/src/version.ts` com a mesma precedência. Builds de release podem injetar `MEETSTACK_BUILD_VERSION` (build arg Docker/compose) para que a versão exibida corresponda exatamente à versão publicada mesmo antes do merge do PR de sincronização.
- **Metadados de build/imagem:** cada release gera `docs/releases/vX.Y.Z/release-metadata.json` com versão, tag, `integratedSha`/`publishedCodeSha`, PRs e `generatedAt`; as imagens aceitam `MEETSTACK_BUILD_VERSION` e expõem `org.opencontainers.image.version`.

## 4. SHA publicado e relação com metadados gerados

- **Código publicado:** cada tag `vX.Y.Z` aponta para o SHA validado pelos Quality Gates. Normalmente é o SHA do PR integrado na `main` (`integratedSha`). Quando existem apenas commits posteriores de release/metadata na `main` — mensagens `ci(release):`, `chore(release):` ou `docs(release):` restritas a docs, READMEs, CHANGELOG, versões de `package.json`/apps, workflows e `scripts/release*` — o alvo validado/tagueado avança para o HEAD da `main` (`publishedSha`), preservando o `integratedSha` do PR na decisão e no manifesto. Isso garante que o SHA tagueado seja exatamente o SHA validado, mesmo após correções de formatação de metadados. A tag nunca é movida nem sobrescrita.
- **Registry/GitHub Release:** a GitHub Release aponta para a mesma tag/SHA e incorpora um marcador `<!-- meetstack-release-state: {...} -->` com versão, `integratedSha` e PRs processados, usado para idempotência durável.
- **Metadados gerados:** `CHANGELOG.md`, `docs/releases/vX.Y.Z/`, `docs/published/`, `docs/releases/releases-manifest.json`, `docs/releases/README.md`, blocos de versão dos READMEs, catálogo/busca do portal, `package.json`/apps e `docs/releases/release-state.json` são gerados deterministicamente. Quando um contribuidor não fornece notas bilíngues no PR, o gerador usa o texto derivado dos commits como fallback determinístico nos dois idiomas (sem criar traduções fictícias nem pendências de tradução). `sourceRevision`/`integratedSha` no manifesto e `release-metadata.json` registram exatamente qual SHA representa o código publicado. Como a `main` é protegida por Ruleset (PR + aprovação), a persistência desses arquivos ocorre por uma branch/PR de sincronização `release-sync/vX.Y.Z` aberta automaticamente após a publicação, sem bypass, force push ou permissões administrativas; o conteúdo publicado na tag não depende do merge desse PR.
- **Idempotência:** a identidade do PR processado é derivada de `release-state.json`, entradas `pullRequests` do manifesto, marcadores das GitHub Releases e ancestralidade em relação à tag estável **publicada** (tags órfãs sem GitHub Release não mascaram o PR e são recuperadas como `recover-release` sem mover a tag). A existência da próxima tag sozinha não é usada como mecanismo de idempotência. Decisões `NONE` são registradas no plano (Job Summary e artefato `release-plan`) com commits e motivo, e re-derivadas de forma idempotente do histórico de PRs mergeados sem alterar versão; quando há PR de sincronização, também entram em `release-state.json`. Reexecuções não geram incremento extra; tag existente no SHA esperado sem release recupera a release; tag em SHA divergente aborta (`TAG_CONFLICT`); release existente sem marcador correspondente aborta (`RELEASE_CONFLICT`). Releases publicadas cujo marcador não está refletido no manifesto local geram um plano `syncOnly` de reparo (sem novo incremento) na próxima execução.

## 5. Segurança e integridade

- `release.yml` roda apenas em `push` na `main`, `schedule` e `workflow_dispatch` restrito a `refs/heads/main`. Nunca executa código de fork em contexto privilegiado nem faz checkout de branch externa.
- Permissões separadas: `plan` (`contents: read`, `pull-requests: read`, `issues: read` apenas para o fallback de timeline de PRs sem `merge_commit_sha`); quality/security gates com workflow reutilizável (`contents: read`; `security-events: write` apenas para SARIF); `publish-release` (`contents: write`, `pull-requests: write`, `actions: write` apenas para dispatch do CI no PR de sincronização quando necessário). `GITHUB_TOKEN` é suficiente; não há PAT nem segredo `RELEASE_AUTOMATION_TOKEN`.
- Títulos, descrições e mensagens de commits são tratados como dados não confiáveis: scripts usam `execFileSync` com argumentos, nunca interpolam conteúdo em shell, e sanitizam texto antes de gerar Markdown/HTML.
- Actions de terceiros permanecem fixadas por SHA de 40 caracteres.

## 6. Quality Gates e falhas

A publicação só ocorre depois de CI de qualidade (reutilizado por `ci-reusable.yml` no SHA exato do release: format, lint, docs/i18n/README/release docs, typecheck, testes unitários/integração, orquestração, build, Docker config/build/smoke, E2E) e gates de segurança (`security.yml` no mesmo SHA: dependency audit, secret scanning Gitleaks, CodeQL, Trivy), mais validação documental e semântica antes de criar tag/release. Qualquer falha impede tag/release e mantém o estado recuperável para reexecução idempotente.
