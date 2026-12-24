# Perfis de execução

| Perfil      | Seleção                                                                    | Cobertura                                                                                                                |
| ----------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| LOCAL_FAST  | make local-fast                                                            | Política Node, lint incremental e Turbo com dependentes desde origin/main. Sem referência local, executar todos.         |
| PR_STANDARD | PR de código localizado ou documentação interna                            | Código usa toda a suíte por segurança. Prosa permitida executa documentação, política, i18n, título, preview e Gitleaks. |
| PR_FULL     | Impacto compartilhado, escopo incerto, label ci-full no evento ou dispatch | Todos os gates e campanha A. Inclui Core, contracts, realtime, lockfile, Dockerfiles, infra e workflows.                 |
| RELEASE     | Chamada pelo planejador de release                                         | SHA exato e versão, gates e segurança forçados.                                                                          |
| NIGHTLY     | 03h27 UTC ou dispatch                                                      | Gates completos, A e B isoladas, segurança e carga em processo.                                                          |
| PERFORMANCE | make performance ou dispatch                                               | Registro Python e testes de concorrência da API e Live Quiz, sem tráfego externo.                                        |

A lista de dependentes é informativa no CI. Não usar filtros parciais de PR enquanto imports fora dos manifests e a cobertura compartilhada não forem comprovados. Não há sharding do estado compartilhado. A usa um worker e B dois, sem retry. No ambiente já provisionado, executar a partir da raiz com um diretório privado novo por campanha.

```bash
evidence=$(mktemp -d)
E2E_EXTERNAL_SERVERS=1 E2E_API_PORT=3102 E2E_WEB_PORT=3100 CI=1 PW_WORKERS=1 PW_RETRIES=0 R2_EVIDENCE_DIR="$evidence" R2_SESSION_CACHE_DIR="$evidence/cache" pnpm test:e2e
```

Preparar antes a [fixture sintética Slidev](../slidev-native-integration/09-test-evidence.md). O CI registra a ausência em vez de contar esses casos como aprovados. PERFORMANCE não substitui o ensaio de capacidade nem o soak R5.
