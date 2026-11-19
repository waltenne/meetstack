# AGENTS.md — Diretrizes Técnicas para Agentes de Desenvolvimento

Este documento estabelece as regras e restrições obrigatórias para agentes de IA (Antigravity, Codex, Claude Code, etc.) que atuam no repositório **MeetStack**.

---

## 1. Princípios Inegociáveis de Arquitetura

1. **Modularidade Real (Isolamento de Domínio):**
   - Cada ferramenta em `modules/<tool-id>` é um domínio autocontido.
   - **PROIBIDO:** Um módulo importar código de outro módulo (ex: `live-presentations` importando de `live-raffle`).
   - Todo compartilhamento deve ocorrer estritamente através dos pacotes centrais:
     - `@meetstack/contracts`: schemas Zod, tipos de eventos, manifestos e sessões.
     - `@meetstack/core`: registro de módulos, gerenciador de sessões e erros.
     - `@meetstack/ui`: componentes visuais e tokens do design system.
     - `@meetstack/realtime`: definições de salas e envelopes.

2. **Separação de Camadas (Clean Architecture):**
   - Módulos devem manter pastas limpas:
     - `src/domain/`: entidades puras, cálculos e regras de negócio sem dependências de infra/UI.
     - `src/application/`: casos de uso, orquestração e contratos de serviços.
     - `src/infrastructure/`: adaptadores externos (storage, cache, APIs).
     - `src/presentation/`: componentes React e cascas visuais.
   - **PROIBIDO:** Importar bibliotecas exclusivas de Node.js (ex: `node:crypto`, `node:fs`, `node:net`) em código que será empacotado para o navegador (`apps/web`). Separe entrypoints de servidor (`src/server.ts`) e de cliente (`src/index.ts`).

3. **Escopo Atual (Fase 0):**
   - **NÃO implemente** ERP, CRM ou Event Management.
   - Os módulos `live-presentations` e `live-raffle` devem permanecer como cascas funcionais (_shells_) e motores de domínio limpos nesta fase. Não adicione lógica massiva não testada.

4. **Persistência Sem Dependência Obrigatória Local:**
   - O projeto deve rodar, compilar e passar em todos os testes sem exigir contêineres Docker, instâncias locais de PostgreSQL ou Redis rodando na máquina.
   - Sempre forneça implementações em memória (_in-memory_) como fallbacks padrão para testes e desenvolvimento offline.
   - Conexões com banco ou Redis devem ser opcionais e parametrizadas via variáveis de ambiente (`DATABASE_URL`, `UPSTASH_REDIS_REST_URL`).

---

## 2. Portões de Validação (Verification Gates)

Antes de considerar qualquer tarefa ou pull request concluído, o agente **DEVE** executar e obter sucesso nos 4 portões:

```bash
# 1. Verificação de tipos TypeScript em modo estrito
pnpm typecheck

# 2. Análise estática com ESLint (v10)
# (Se executado via terminal encapsulado por rtk, utilize: rtk bypass pnpm lint)
pnpm lint

# 3. Formatação Prettier
pnpm format:check

# 4. Testes unitários e de integração com Vitest
pnpm test

# 5. Build de produção do monorepo (Turborepo)
pnpm build

# 6. Testes E2E com Playwright (Chromium)
pnpm test:e2e
```

---

## 3. Como Adicionar uma Nova Ferramenta

Para adicionar uma nova ferramenta (ex: `live-quiz`):

1. Crie o diretório em `modules/live-quiz/`.
2. Configure `package.json` com `@meetstack/contracts` e `@meetstack/core` como dependências.
3. Crie `manifest.ts` validado contra `ToolManifestSchema`.
4. Implemente as camadas `domain`, `application`, `infrastructure` e `presentation`.
5. Exporte os componentes para cliente em `src/index.ts` e serviços de backend em `src/server.ts`.
6. Registre o manifesto no `ModuleRegistry` da API (`apps/api/src/server.ts`) e na lista de ferramentas do frontend (`apps/web/src/components/CatalogView.tsx`).
7. Adicione testes unitários em `modules/live-quiz/test/` e E2E em `e2e/`.

---

## 4. Política de Segurança e Segredos

- **Nunca** armazene tokens, senhas ou URLs completas de produção em arquivos rastreados pelo git.
- **Validação com Zod** obrigatória em todas as rotas e entradas de API e variáveis de ambiente no startup.
- **CSRNG:** Utilize sempre aleatoriedade criptograficamente segura (`node:crypto.randomInt`) no backend para sorteios e geração de códigos de sessão.
- **Idempotência e Transacionalidade:** Valide transações e sorteios via PostgreSQL (`db.transaction`) com locks para evitar concorrência ou duplicações acidentais.
- **URLs Públicas & QR Codes:** O `PublicUrlResolver` e QR Codes do participante NUNCA devem incluir segredos administrativos, tokens do organizador ou hosts de redes privadas.

---

## 5. Diretriz Obrigatória — Coordenação Tripartite via Facade (Antigravity + Codex + Claude)

O desenvolvimento do MeetStack utiliza a coordenação multiagente entre **Antigravity (#a5)**, **Codex (#a4)** e **Claude Code (#a8)** através do **Facade**:

### 5.1. Papéis e Especializações

- **Antigravity (#a5 - Orquestrador & Integrador):**
  - Inspeciona o estado do projeto e planeja incrementos técnicos.
  - Coordena execução entre agentes pelo Facade (`send_message`, handoffs estruturados).
  - Implementa frontend React, UX, Docker, docker-compose, Makefile e testes E2E do Playwright.
  - Integra código entre componentes, executa suítes de validação e consolida documentação/ADRs.
- **Codex (#a4 - Engenharia de Backend & Persistência):**
  - Implementa camada de persistência PostgreSQL e Drizzle ORM com transações `SELECT ... FOR UPDATE`.
  - Implementa adaptadores de Redis (cache, presença e rate limiting defensivo).
  - Desenvolve migrations versionadas e repositories transacionais.
  - Escreve testes de integração e concorrência para persistência e cache.
- **Claude Code (#a8 - Arquitetura, Revisão e Qualidade):**
  - Análise de conformidade arquitetural e revisão independente de código.
  - Identificação de riscos de segurança e concorrência.
  - Implementação de funcionalidades e documentação técnica detalhada.
  - Testes diagnósticos, identificação de edge cases e auditoria de cobertura.
  - Roteamento configurado: `freellm-fallback` (via gateway FreeLLMAPI) com esforço `medium`.

### 5.2. Protocolo de Comunicação e Handoff

1. Inspecionar agentes ativos antes de iniciar tarefas (`make agents-status`).
2. Definir escopos independentes com critérios de aceite claros antes de despachar.
3. Não realizar edições simultâneas conflitantes nos mesmos arquivos.
4. Diferenciar explicitamente os estados: _PENDING_, _ASSIGNED_, _RUNNING_, _REVIEW_, _VALIDATED_, _COMPLETED_, _BLOCKED_, _REASSIGNING_ e _WAITING_FOR_CAPACITY_.
5. Handoff obrigatório a cada transferência: agente, escopo, arquivos, decisões, testes, resultados parciais e pendências.
6. Nunca presumir conclusão sem verificação nos portões de qualidade.

---

## 6. Gerenciamento de Disponibilidade e Política de Fallback

**Princípio Fundamental:** Nenhum agente é obrigatório quando estiver sem limite de utilização disponível.

### 6.1. Máquina de Estados de Disponibilidade

- `AVAILABLE`: Agente apto para novas tarefas.
- `BUSY`: Executando tarefa.
- `RATE_LIMITED`: Limite temporário atingido (erro 429 / overloaded). Excluído temporariamente durante o cooldown configurado (padrão: 300s ou `Retry-After`).
- `QUOTA_EXHAUSTED`: Cota esgotada (saldo zero / monthly limit). Suspenso até recarga manual.
- `AUTH_ERROR`: Erro 401 / credencial inválida. Suspenso preventivamente.
- `OFFLINE`: Processo ou conexão indisponível.
- `DEGRADED`: Falhas transitórias (gerenciado por circuit breaker de 3 falhas).
- `DISABLED`: Desativado manualmente na configuração.

### 6.2. Regras de Escalonamento e Segurança

- **3 agentes disponíveis:** Distribuição tripartite orientada a especialização.
- **2 agentes disponíveis:** Redistribuição automática das tarefas entre os dois ativos.
- **1 agente disponível:** Execução sequencial com gates automatizados. **Auto-revisão é proibida:** tarefas com `requiresIndependentReview: true` são bloqueadas em `WAITING_FOR_CAPACITY` até revisão independente.
- **0 agentes disponíveis:** Suspensão imediata, persistência de checkpoints em disco e notificação.
- **Custos:** É terminantemente proibido ativar fallbacks pagos automáticos, compras de créditos ou recargas sem autorização explícita (`allow_unapproved_paid_fallback: false`).
