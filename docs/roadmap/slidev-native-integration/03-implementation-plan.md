# 03 — Plano incremental de implementação

Status: proposto. As etapas abaixo dependem da baseline e dos gates de cada incremento.

| Incremento            | Mudanças                                                                                                                                                                                           | Critério de conclusão                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1. Bridge compatível  | Unificar versão, campos do snapshot, READY após contexto montado, validação de envelopes e direção, ACK associado ao comando e suppressão observada. Usar `useNav` para próximos clicks e páginas. | Build 53.2.0 real e fixture de quatro clicks; sem reload e com reversão correta.                  |
| 2. Runtime confirmado | Conectar adapter ao renderer, runtime controlador ao registro/heartbeat socket, comandos HTTP ao backend e snapshots ao Stage/Remote. Evitar listeners duplicados e estado otimista.               | Host, palco e remoto sincronizados, autorização negativa, duplicatas, pressão rápida e reconexão. |
| 3. Prebuilt           | Integrar validação de manifesto e checksum ao fluxo HTTP, normalizar raiz e entrypoint, validar SPA/asset paths, compensar upload parcial, diagnosticar artefatos sem bridge.                      | ZIP válido e malicioso, armazenamento persistente, refresh e erros explícitos.                    |
| 4. Source confiável   | Detectar entrypoint explicitamente, identificar lockfile e dependências, usar CLI com restrições e preservar caminhos. Preparação externa ou sandbox validado. Registrar progresso recuperável.    | Source com dependências presentes produz artefato sem notas, falhas e retry rastreáveis.          |
| 5. Experiência        | Modal distingue URL, ZIP source e prebuilt; traduz estados e diagnóstico; controle com página e click efetivo, página anterior e seguinte.                                                         | Acessibilidade e i18n PT-BR/EN, UI em viewport desktop e celular.                                 |
| 6. Homologação        | Fixtures A–E, build 53.2.0 e 53.5.1, comparações Playwright com runtime oficial, teste de serviços reais, segurança e benchmarks.                                                                  | Matriz baseada em evidência, gates completos, smoke Docker e revisão independente.                |

## Testes e evidências

1. Para cada incremento, executar testes focados do módulo e da API antes da suíte completa. Testes de contrato deverão distinguir `NEXT_STEP`, `PREVIOUS_STEP`, `NEXT_SLIDE`, `PREVIOUS_SLIDE` e posições diretas, inclusive `clicksStart`.
2. Fixtures isoladas sem dados da apresentação original. A referência real será copiada para área temporária e comparada com o Slidev oficial, preservando arquivos originais. Testar renderização real, além de mocks de protocolo.
3. Preservar evidências de versões, comandos, status, correlação de comandos, latência e limitações. Guardar artefatos sensíveis apenas na área privada local e nunca incluir tokens em documentação.
4. Executar typecheck, lint, formatação, unitários, integração, Playwright, build, auditoria de dependências, secret scanning e orquestração. Docker somente depois de gates aprovados, reconstruindo apenas serviços afetados.
5. Revisão independente via Facade antes de homologar. Baseline com falha fora do escopo deve ser investigada/reexecutada e registrada sem alterações no módulo afetado pela falha.

## Critérios P0 adicionais da revisão independente

- Handshake e versão compatíveis em addon, contratos, API e UI. ACK deve identificar o comando, reportar posição estável e distinguir supressão e resultado desconhecido.
- Isolamento e suporte às APIs de storage do runtime 53.2.0. Teste de runtime real deve reproduzir a política de segurança, com origem administrativa protegida.
- Capability com revogação/expiração e ausência em logs; persistência e reconexão sem perder posição.
- Não avançar comando relativo após resultado desconhecido sem reconciliar o snapshot autoritativo.

## Riscos que podem bloquear a implementação

- Incompatibilidade real entre sandbox opaco e APIs upstream de storage e BroadcastChannel.
- Versões divergentes de bridge e estado inicial emitido antes da montagem de clicks.
- Exposição de notas/recursos privados em builds genéricos ou acesso a bundles por capability persistida.
- Execução arbitrária durante build source. Sem isolamento comprovado, limitar à preparação confiável fora do processo do servidor.
- Regressão preexistente em gate obrigatório ou indisponibilidade de agente independente. Nesse caso o resultado fica em NO-GO até a resolução, respeitando escopo e política de custos.
