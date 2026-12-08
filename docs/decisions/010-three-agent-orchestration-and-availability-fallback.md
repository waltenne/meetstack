# 010. Orquestração Tripartite (Antigravity + Codex + Claude) e Fallback por Disponibilidade

## Contexto

As Fases 02 e 03 estabeleceram a colaboração multiagente entre Antigravity (`#a5`, orquestrador e frontend) e Codex (`#a4`, backend e persistência). Com a expansão do MeetStack e a necessidade de análises arquiteturais contínuas, diagnósticos de riscos, testes cruzados e documentação técnica independente, torna-se necessário integrar o **Claude Code (`#a8`)** como terceiro agente da orquestração.

Ao mesmo tempo, em ambientes de desenvolvimento que utilizam múltiplos modelos de IA, interrupções por esgotamento de quota ou rate limiting temporário de um provedor não podem paralisar o trabalho da equipe. A orquestração deve operar sob o princípio fundamental: **nenhum agente é estritamente obrigatório para a continuidade do trabalho quando estiver sem limite de utilização disponível**.

## Decisões

### 1. Inclusão do Claude Code no Facade

- **Identificador de Agente:** `#a8` (nome no Facade: `Rover`, CLI: `claude`).
- **Modelo e Roteador:** `freellm-fallback` via gateway local FreeLLMAPI (`http://127.0.0.1:3001` no container `freellmapi`), que mapeia para a cadeia nomeada `auto:freellm-fallback`.
- **Nível de Esforço:** `medium` (configurado em `~/.claude/settings.json` e suportado via overrides do Facade).
- **Política de Custos:** Proibição estrita de ativação automática de planos pagos, cobrança em cartão ou compra de créditos (`allow_unapproved_paid_fallback: false`).

### 2. Divisão de Responsabilidades na Orquestração Tripartite

- **Antigravity (`#a5`):** Orquestração geral do ciclo de desenvolvimento, integração entre tracks, frontend React, Docker Compose, Makefile e testes E2E do Playwright.
- **Codex (`#a4`):** Engenharia de backend, esquemas e repositórios PostgreSQL, adapters Redis, transações atômicas com locks, concorrência e testes de integração.
- **Claude Code (`#a8`):** Análise de conformidade arquitetural, revisão independente de código, testes de estresse, documentação técnica, e diagnóstico de falhas.

### 3. Máquina de Estados de Disponibilidade

O `AgentAvailabilityManager` rastreia o estado operacional de cada agente:

| Estado            | Critério de Detecção                                | Ação da Orquestração                                                      |
| ----------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| `AVAILABLE`       | Agente ativo e pronto para receber tarefas          | Elegível para escalação imediata                                          |
| `BUSY`            | Executando tarefa em andamento                      | Aguarda término antes de nova delegação                                   |
| `RATE_LIMITED`    | Erro 429, `usage limit reached`, `overloaded_error` | Excluído temporariamente durante cooldown (padrão: 300s ou `Retry-After`) |
| `QUOTA_EXHAUSTED` | Cota zerada, saldo esgotado, `insufficient_quota`   | Excluído de novas tarefas até recarga manual                              |
| `AUTH_ERROR`      | Erro 401, credencial inválida, `token expired`      | Excluído imediatamente; notifica organizador                              |
| `OFFLINE`         | Processo finalizado, `ECONNREFUSED`, socket fechado | Excluído da fila                                                          |
| `DEGRADED`        | Erros transitórios ou inconclusivos                 | Limitado por circuit breaker (3 falhas consecutivas)                      |
| `DISABLED`        | Desativado manualmente na configuração              | Ignorado na distribuição                                                  |

### 4. Regras de Distribuição Dinâmica e Fallback

- **3 Agentes Disponíveis:** Distribuição paralela orientada a especialização (Antigravity para Frontend/Infra, Codex para Backend/DB, Claude para Review/Docs).
- **2 Agentes Disponíveis:** Redistribuição automática das tarefas do agente ausente entre os dois ativos, preservando o fluxo de trabalho.
- **1 Agente Disponível:** Execução sequencial com gates automatizados (`allow_single_agent_execution: true`).
  - _Regra Crítica de Segurança:_ Para tarefas marcadas com `requiresIndependentReview: true`, a auto-revisão é **estritamente proibida**. A homologação é bloqueada em `WAITING_FOR_CAPACITY` até que um segundo agente independente valide as alterações.
- **0 Agentes Disponíveis:** Suspensão segura de novas execuções, salvamento de checkpoints em disco (`.orchestration/checkpoints.json`) e bloqueio preventivo sem loops infinitos de retentativa.

### 5. Resiliência e Handoff Automático

Quando um agente atinge limite durante a execução:

1. O erro é classificado e o status do agente é atualizado para `RATE_LIMITED` com cooldown programado.
2. Os arquivos modificados e resultados parciais são preservados no `TaskCheckpoint`.
3. Um agente substituto disponível é selecionado na cadeia de fallback.
4. O Facade envia uma mensagem estruturada de handoff com o contexto parcial acumulado.
5. A execução é retomada do último checkpoint seguro, prevenindo duplicações de commits ou migrations.

### 6. Observabilidade e Comandos Make

O arquivo `Makefile` fornece comandos operacionais diretos:

- `make agents-status`: Exibe a matriz de status atual, contadores de tarefas e próxima atribuição.
- `make agents-list`: Lista o catálogo de agentes registrados e suas configurações.
- `make agents-check`: Verifica a conectividade real dos agentes e do gateway FreeLLMAPI.
- `make agents-recover`: Avalia prazos de cooldown e reativa agentes recuperados.
- `make orchestration-test`: Executa os 16 cenários de teste cobrindo disponibilidade, fallback e resiliência.

## Status

Aprovado e integrado na Fase 04.
