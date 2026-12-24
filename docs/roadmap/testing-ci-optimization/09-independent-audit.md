# Auditoria independente

**NO-GO**. A revisão independente pelo Facade Code foi parcial. O agente de revisão recebeu cópias isoladas do classificador e do verificador Vitest e uma descrição do fluxo de imagens. Não recebeu credenciais, relatórios privados ou autorização de escrita no projeto.

| Achado                                                              | Tratamento                                                                                                                                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saída de dependentes ausente e aliases fora dos manifests           | Expor affected. Manter cobertura completa de código nos PRs.                                                                                                        |
| Apenas cinco suítes obrigatórias e falhas de teardown não avaliadas | Conferir arquivos de teste versionados e status da suíte, além dos casos individuais. Usar checkout limpo no CI.                                                    |
| Transferência de imagens pode aumentar caminho crítico              | Usar checksums produzidos pelos jobs anteriores, verificar revisão e medir custo no GitHub antes de promover.                                                       |
| Risco de diferença de imagem entre validação, segurança e entrega   | Pendente comparar digests. Segurança usa build separado. Não houve publicação.                                                                                      |
| Governança externa                                                  | A consulta de regras de main retornou proteção contra exclusão e force push e exigência de PR. Nenhum contexto obrigatório foi retornado. Confirmar com mantenedor. |

A recomendação de aceitar referência diferente do SHA solicitado foi rejeitada. A comparação do PR usa o checkout do merge e o SHA base do evento. Na dúvida, o classificador amplia o escopo. A revisão externa não constitui homologação da versão final.

## Evidência local

- Typecheck e lint aprovados, 79 avisos de lint. Testes gerais e as 40 verificações focadas de orquestração aprovados. Build de produção aprovado.
- Cinco testes de política Node, 2 testes offline Python e 5 casos de carga aprovados. Validação de release local aprovada. Verificadas respostas de readiness e headers nas portas 3100 e 3102.
- PostgreSQL, Redis e RustFS temporários em loopback, migration oficial e limpeza. R1 permaneceu saudável sem recriação. Nenhuma imagem reconstruída.
- YAML analisado e expressões de agregação testadas com sucesso, falha, cancelamento e skip. Os dois conjuntos Compose resolveram as tags esperadas. Não houve execução dos workflows no GitHub.
- Validadores de documentação, i18n, paridade de README e workflow (`validate-docs`, `validate-i18n`, `validate-readme-parity`, `validate-workflow`) aprovados.
- Campanha B: 130/131 casos aprovados (incluindo os 7 de Slidev); falha única em `e2e/settings-iam-closure.spec.ts` por HTTP 429 (`RATE_LIMITED`) na pilha R1 reutilizada. O spec passou a reutilizar `ensureAdminSession` no modo externo sem alterar os limites de rate limit da API.

## Pendências

Após autorização para push e PR, validar os checks de main, branch de documentação, alteração de módulo, alto impacto, falha intencional do gate em ambiente isolado, SBOM e equivalência de imagens. Medir e revisar o caminho crítico. Confirmar origem reproduzível da fixture Slidev, TLS, conversor, storage smoke, restore e homologação operacional. A publicação exige nova decisão do mantenedor.
