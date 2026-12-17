# Guia de Contribuição — MeetStack

Agradecemos o interesse em contribuir com o **MeetStack**, o Event Operating System (Event OS).

---

## 1. Padrões de Código

- **Linguagem:** TypeScript estrito (`strict: true`) em todos os pacotes.
- **Estilo:** Prettier e ESLint (v10).
- **Componentes:** React com acessibilidade (Radix UI / Tailwind). Suporte a leitor de telas, teclado e `prefers-reduced-motion`.
- **Idioma:** Interfaces de usuário internacionalizadas (`pt-BR`, `en` e `es` no catálogo web) com paridade de chaves. Código-fonte (variáveis, métodos, classes) em inglês.

---

## 2. Fluxo de Trabalho (Git Workflow)

1. **Crie uma branch descritiva a partir de `main`:**

   ```bash
   git checkout -b feat/nome-da-ferramenta
   # ou
   git checkout -b fix/descricao-do-ajuste
   ```

2. **Desenvolva e execute os testes locais:**

   ```bash
   pnpm test
   pnpm test:e2e
   pnpm check:all
   ```

3. **Formate e faça commits seguindo Conventional Commits:**

   ```bash
   git commit -m "feat(raffle): implement atomic lock for concurrent draws"
   ```

4. **Abra um Pull Request (PR) com a descrição das alterações e evidências de testes.**

O título do PR também deve seguir Conventional Commits. O CI valida o título e executa o **Release Preview**, que analisa **todos os commits originais do PR via API do GitHub**, com paginação, e exibe o impacto estimado no Job Summary.

---

## 3. Conventional Commits e Semantic Versioning

A política oficial usa **Semantic Versioning 2.0.0** e **Conventional Commits**. A prioridade de classificação é:

`MAJOR > MINOR > PATCH > NONE`

| Impacto   | Commits                                                                                                        | Resultado                                                      |
| :-------- | :------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------- |
| **MAJOR** | `feat!:`, `fix!:`, `refactor!:`, qualquer tipo válido com `!`, footer `BREAKING CHANGE:` ou `BREAKING-CHANGE:` | Incrementa MAJOR, inclusive na série `0.x` (`v0.2.0 → v1.0.0`) |
| **MINOR** | `feat`, `feat(scope)`                                                                                          | Incrementa MINOR (`v0.2.0 → v0.3.0`)                           |
| **PATCH** | `fix`, `perf` e variações com escopo                                                                           | Incrementa PATCH (`v0.2.0 → v0.2.1`)                           |
| **NONE**  | `docs`, `ci`, `chore`, `test`, `style`, `build`, `refactor`, `revert` (sem breaking change)                    | Não gera release                                               |

- Commits não convencionais **não geram incremento por inferência**; são identificados e reportados no Release Preview.
- A unidade de classificação é o **PR**, não cada commit nem o intervalo inteiro desde a última tag. O maior impacto entre os commits do PR determina a classificação.
- Dez commits `feat` no mesmo PR incrementam MINOR **uma única vez**.
- O título do PR é validado para documentação e squash merge, mas **nunca substitui** a análise dos commits originais.
- Contribuidores **não definem manualmente** a próxima versão, não editam `package.json` para release, não criam tags e não preparam `docs/releases/vX.Y.Z`.
- Um PR exclusivamente documental (`docs`, `chore(docs)`) ou exclusivamente de testes (`test`) resulta em NONE: o workflow termina com sucesso, registra os commits/motivo e não cria tag nem GitHub Release.
- Breaking Changes sempre têm prioridade absoluta, independentemente do tipo original (por exemplo, `docs!: ...` → MAJOR).

### Como corrigir uma mensagem inválida

O CI executa o job `Semantic PR Title (SemVer)` e o `Release Preview`. Se uma mensagem não seguir Conventional Commits:

- Para o título do PR: edite o título no GitHub e aguarde nova execução.
- Para um commit local: `git commit --amend -m "fix(api): mensagem clara"` ou `git rebase -i <base>` para reescrever a mensagem.
- Para breaking changes: use `type(scope)!: descrição` ou inclua um footer `BREAKING CHANGE: detalhes` / `BREAKING-CHANGE: detalhes` no corpo do commit.
- Em squash merge, mantenha o título do PR em Conventional Commits; os commits originais continuam sendo recuperados e analisados para classificação.
- Tipos válidos: `feat`, `fix`, `perf`, `docs`, `ci`, `chore`, `test`, `style`, `build`, `refactor`, `revert`.
- Correções de segurança e dependências que corrigem o produto devem usar `fix(security)` ou `fix(deps)` (impacto PATCH na versão).

### Release automática após o merge

- Cada PR mergeado na `main` é descoberto e classificado individualmente.
- Somente após aprovação dos Quality Gates aplicáveis no **SHA exato do PR integrado** (qualidade, build, testes, Docker/smoke, auditoria de dependências, secret scanning, validação documental e versão semântica) a tag e a GitHub Release são criadas.
- A preparação de `CHANGELOG.md`, release notes PT-BR/EN, docs versionadas, manifesto, índices, blocos de versão dos READMEs, metadados de release e versões exibidas pela aplicação é automática.
- Alterações de metadata são persistidas em uma branch/PR de sincronização compatível com os Rulesets da `main`, sem bypass, force push ou permissões administrativas.
- Falhas em Quality Gates não publicam tag/release e permitem reexecução idempotente.
- Detalhes operacionais: [Política de Versionamento](docs/engineering/ci-cd/03-release-versioning-policy.md) e [Runbook de Release](docs/engineering/ci-cd/06-release-runbook.md).

### Comandos locais de release

```bash
make release-plan             # planejamento read-only (MODE=auto|reconcile, PRS=36,37,38)
make release-preview PR=38    # preview de impacto de um PR
make release-dry-run          # geração documental sem escrever/publicar
make release-validate         # valida docs, manifesto, versão e tag
make release-reconcile        # reconciliação controlada em dry-run (APPLY=true publica)
```

---

## 4. Adicionando Novos Módulos

Antes de submeter uma nova ferramenta:

1. Verifique se o módulo não introduz dependências circulares.
2. Certifique-se de que o manifesto segue estritamente o schema `ToolManifestSchema`.
3. Garanta que o módulo possui testes unitários em `modules/<tool-id>/test/`.
4. Documente as capacidades declaradas e requisitos de runtime.

## 5. Governança e Tomada de Decisão

- **Modelo de contribuição:** `Fork -> Branch -> Implementação -> Testes e Quality Gates -> Pull Request -> Revisão -> Merge`.
- **Mantenedores:** detêm direitos de merge, autoridade de sign-off de release e responsabilidade por segurança do repositório e integridade de escopo.
- **Contribuidores:** submetem Pull Requests que satisfaçam os portões aplicáveis (`pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build`, além dos validadores documentais quando aplicável).
- **Decisões:** mudanças arquiteturais e novos módulos exigem um ADR em `docs/decisions/` e aprovação de mantenedor antes da implementação. Mudanças de produto seguem o roadmap oficial em `docs/roadmap/README.md`.
