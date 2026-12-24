# Redundâncias e regressões

Nenhum candidato REMOVE. Os 904 nomes completos de casos Vitest eram distintos. Isso não prova exclusividade de comportamento. Não houve exclusão, migração de E2E ou supressão de regressão.

| Decisão     | Evidência                                                                                                                         | Mudança e risco                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| CONSOLIDATE | O Core coletou 17 casos de orchestration e 23 de opencode-orchestration. O Make chamava os mesmos dois arquivos depois do Vitest. | CI verifica o relatório da execução integral. Uma suíte ausente ou com falha bloqueia. O comando focado continua disponível.           |
| CONSOLIDATE | Dois jobs chamavam validate-docs no mesmo SHA.                                                                                    | Documentation Validation conserva o comando, índice, release e paridade. O agregador exige sucesso.                                    |
| OPTIMIZE    | Google Slides excedeu 5 s em uma execução com serviços. Canva consultava o provedor real.                                         | Resolução e transporte controlados no teste. Guardas reais de URL e endereço continuam ativos. Disponibilidade externa não é avaliada. |
| OPTIMIZE    | IAM tinha 300 e 1.000 ms fixos.                                                                                                   | Esperar fechamento do formulário e visibilidade da área principal.                                                                     |
| KEEP        | A e B coletam as mesmas jornadas com concorrência diferente.                                                                      | A cobre a referência serial. B investiga concorrência em runner separado no NIGHTLY.                                                   |
| ADD         | O fallback do Make permitia substituir integração por Core comum.                                                                 | Exigir configuração e testar falhas, omissões e skips dos relatórios.                                                                  |

RELOCATE e REWRITE ficam sem indicação conclusiva. A renderização SSR de dialogs não cobre teclado, navegador, múltiplos contextos ou sincronização de palco. Não converter esses fluxos apenas por duração.
