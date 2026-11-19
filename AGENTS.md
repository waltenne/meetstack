# AGENTS.md — Diretrizes Técnicas para Agentes de Desenvolvimento

Este documento estabelece as regras e restrições obrigatórias para agentes de IA (Antigravity, Codex, Claude Code, OpenCode, etc.) que atuam no repositório **MeetStack**.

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

Antes de considerar qualquer tarefa ou pull request concluído, o agente **DEVE** executar e obter sucesso nos portões:

```bash
# 1. Verificação de tipos TypeScript em modo estrito
pnpm typecheck

# 2. Análise estática com ESLint (v10)
pnpm lint

# 3. Formatação Prettier
pnpm format:check

# 4. Testes unitários e de integração com Vitest
pnpm test

# 5. Testes de orquestração multiagente e rotação de modelos
make orchestration-test

# 6. Build de produção do monorepo (Turborepo)
pnpm build

# 7. Testes E2E com Playwright (Chromium)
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

## 4. Política de Segurança, Privacidade e Segredos

- **Nunca** armazene tokens, senhas ou URLs completas de produção em arquivos rastreados pelo git.
- **Validação com Zod** obrigatória em todas as rotas e entradas de API e variáveis de ambiente no startup.
- **CSRNG:** Utilize sempre aleatoriedade criptograficamente segura (`node:crypto.randomInt`) no backend para sorteios e geração de códigos de sessão.
- **Idempotência e Transacionalidade:** Valide transações e sorteios via PostgreSQL (`db.transaction`) com locks para evitar concorrência ou duplicações acidentais.
- **URLs Públicas & QR Codes:** O `PublicUrlResolver` e QR Codes do participante NUNCA devem incluir segredos administrativos, tokens do organizador ou hosts de redes privadas.
- **Filtro de Dados Sensíveis (`SensitiveDataFilter`):** Tarefas contendo arquivos `.env`, segredos, chaves de API, senhas ou dados pessoais de participantes são estritamente **PROIBIDAS** de serem enviadas a modelos gratuitos externos e serão automaticamente roteadas para agentes seguros locais.

---

## 5. Diretriz Obrigatória — Coordenação Multiagente via Facade (4 Agentes)

O desenvolvimento do MeetStack utiliza a coordenação entre quatro agentes através do **Facade**:

### 5.1. Papéis e Especializações

- **Antigravity (#a5 - `Strut` | Prioridade 1):**
  - Orquestrador geral e integrador.
  - Implementa frontend React, UX, Docker, docker-compose, Makefile e testes E2E do Playwright.
  - Integra código entre componentes, executa suítes de validação e consolida documentação/ADRs.
- **Codex (#a4 - `Nickel` | Prioridade 2):**
  - Engenharia de backend e persistência.
  - Implementa persistência PostgreSQL e Drizzle ORM com transações `SELECT ... FOR UPDATE`.
  - Implementa adaptadores de Redis (cache, presença e rate limiting defensivo).
  - Desenvolve migrations versionadas e repositories transacionais.
- **Claude Code (#a8 - `Rover` | Prioridade 3):**
  - Arquitetura, revisão cruzada e qualidade.
  - Análise de conformidade arquitetural e revisão independente de código.
  - Implementação de funcionalidades e documentação técnica detalhada.
  - Roteamento configurado: `freellm-fallback` (via gateway FreeLLMAPI) com esforço `medium`.
- **OpenCode (#a10 - `Bit` | Prioridade 4):**
  - Documentação, testes unitários, refatorações pontuais, pequenos componentes e análise de logs.
  - **Política Absoluta FREE_ONLY:** Utiliza exclusivamente modelos 100% gratuitos com custo $0.00 de entrada e saída.
  - Rotação dinâmica entre modelos elegíveis do catálogo (`FreeModelScheduler`).
  - Suspensão automática em `WAITING_FOR_FREE_CAPACITY` quando todos os modelos gratuitos estiverem esgotados.

### 5.2. Protocolo de Comunicação e Handoff

1. Inspecionar agentes ativos antes de iniciar tarefas (`make orchestration-status` ou `make agents-status`).
2. Definir escopos independentes com critérios de aceite claros antes de despachar.
3. Não realizar edições simultâneas conflitantes nos mesmos arquivos.
4. Diferenciar explicitamente os estados: _PENDING_, _ASSIGNED_, _RUNNING_, _REVIEW_, _VALIDATED_, _COMPLETED_, _BLOCKED_, _REASSIGNING_, _WAITING_FOR_CAPACITY_ e _WAITING_FOR_FREE_CAPACITY_.
5. Handoff obrigatório a cada transferência: agente, escopo, arquivos, decisões, testes, resultados parciais e pendências.
6. Nunca presumir conclusão sem verificação nos portões de qualidade.

---

## 6. Política FREE_ONLY e Rotação de Modelos do OpenCode

### 6.1. Critérios de Elegibilidade

Um modelo somente pode ser selecionado pelo OpenCode se atender simultaneamente a:

1. `cost.input === 0` e `cost.output === 0` (custo monetário estritamente zero).
2. Sem custos adicionais e preço conhecido no catálogo (`reject_unknown_pricing: true`).
3. Provedor autorizado na allowlist (`allowed_providers: ["opencode"]`).
4. Suporte a tool calling (`tool_call: true`).
5. Status ativo (`status !== "deprecated" && status !== "locked"`).

### 6.2. Modelos Aprovados e Rejeitados (Catálogo Oficial FREE_ONLY)

Conforme auditoria do catálogo OpenCode e diretriz de modelos 100% gratuitos ($0.00 de custo e tool calling habilitado):

**Modelos Aprovados (12 modelos 100% gratuitos elegíveis):**

1. `opencode/beam-free`: **APROVADO** (Beam Free | $0.00 in / $0.00 out | Contexto: 200k).
2. `opencode/big-pickle`: **APROVADO** (Big Pickle | $0.00 in / $0.00 out | Contexto: 200k).
3. `opencode/deepseek-v4.1-flash-free`: **APROVADO** (DeepSeek V4.1 Flash Free | $0.00 in / $0.00 out | Contexto: 160k).
4. `opencode/flint-40b-free`: **APROVADO** (Flint 40B Free | $0.00 in / $0.00 out | Contexto: 131k).
5. `opencode/hy4-flash-free`: **APROVADO** (Hy4 flash Free | $0.00 in / $0.00 out | Contexto: 256k).
6. `opencode/iceman-free`: **APROVADO** (Iceman Free | $0.00 in / $0.00 out | Contexto: 128k).
7. `opencode/inkling-2-small-free`: **APROVADO** (Inkling 2 Small Free | $0.00 in / $0.00 out | Contexto: 131k).
8. `opencode/longcat-2.5-free`: **APROVADO** (LongCat 2.5 Free | $0.00 in / $0.00 out | Contexto: 256k).
9. `opencode/mimo-v2.6-flash-free`: **APROVADO** (MiMo-V2.6-Flash Free | $0.00 in / $0.00 out | Contexto: 204.8k).
10. `opencode/nemotron-3.5-lightning-free`: **APROVADO** (Nemotron 3.5 Lightning Free | $0.00 in / $0.00 out | Contexto: 204.8k).
11. `opencode/nemotron-3.5-super-vl-free`: **APROVADO** (Nemotron 3.5 Super VL Free | $0.00 in / $0.00 out | Contexto: 204.8k).
12. `opencode/tidepool-alpha-free`: **APROVADO** (Tidepool Alpha Free | $0.00 in / $0.00 out | Contexto: 131k).

**Modelos Rejeitados por Custo:**

- `opencode/grok-build-0.1`: **REJEITADO** (Custo $1.00 in / $2.00 out / $0.20 cache — proibido pela política FREE_ONLY).

### 6.3. Rotação e Suspensão

- Se um modelo atingir rate limit (429), ele entra em cooldown e o scheduler rotaciona imediatamente para o próximo modelo gratuito.
- Se o erro for global do provedor (`sharedProviderLimit`), todos os modelos do provedor são suspensos simultaneamente.
- Se todos os modelos gratuitos estiverem em cooldown/esgotados, OpenCode transiciona para `WAITING_FOR_FREE_CAPACITY`, preserva seus checkpoints em disco e libera suas tarefas pendentes para redistribuição aos demais agentes.
- Retomada automática ocorre assim que o cooldown expira ou o comando `make opencode-resume` é acionado.

---

## 7. Comandos do Makefile

```bash
# Infraestrutura Híbrida Local-First
make docker-up               # Sobe todos os serviços locais (PostgreSQL, Redis, RustFS, API, Web)
make docker-up DATABASE_MODE=external # PostgreSQL gerenciado externo, demais locais
make docker-up REDIS_MODE=external    # Redis externo (Upstash/Cloud), demais locais
make docker-up STORAGE_MODE=external  # S3 externo (AWS/R2/B2), demais locais
make docker-up DATABASE_MODE=external REDIS_MODE=external STORAGE_MODE=external # Todos externos
make docker-down             # Encerra contêineres preservando volumes persistentes
make docker-clean-volumes    # Destrutivo: remove volumes com confirmação obrigatória
make infra-status            # Diagnóstico visual de modos, contêineres e volumes
make infra-check             # Verificação de conectividade TCP/HTTP ao vivo
make storage-smoke           # Teste de fumaça real de upload, download e SHA256 no S3/RustFS

# Status da orquestração dos 4 agentes
make orchestration-status

# Inspeção e verificação de saúde
make agents-check
make opencode-check

# Gestão de modelos OpenCode
make opencode-models        # Lista catálogo completo e status de aprovação
make opencode-free-models   # Lista apenas modelos 100% gratuitos elegíveis
make opencode-status        # Exibe modelo ativo e modelos em cooldown
make opencode-resume        # Limpa cooldowns e reavalia capacidade
make opencode-suspend       # Testa suspensão em WAITING_FOR_FREE_CAPACITY

# Testes de orquestração (36 cenários consolidados)
make orchestration-test
```

---

## 8. Diretrizes para o Módulo Live Presentations (Talk in Loop MVP)

1. **Garantia Offline-First Obrigatória no Palco:**
   - O telão (`StageView`) deve armazenar o deck completo em cache local (`meetstack_stage_cache_${code}`).
   - Toda navegação de slides (`ArrowRight`, `Space`, `PageDown`, `ArrowLeft`, `Backspace`, `PageUp`) e modo Blackout (tecla `B`) devem funcionar localmente sem requisições de rede ativas.
   - O cronômetro do palco deve manter a contagem de tempo contínua mesmo em modo offline.
   - Ao restabelecer conectividade, a reconciliação com o backend deve ser suave e não alterar o slide do orador bruscamente.

2. **Isolamento Estrito de Notas de Orador:**
   - As anotações do orador (`speakerNotes` / `notes`) pertencem exclusivamente ao controle remoto (`RemoteControlView`) com autenticação via `Host Token`.
   - As rotas públicas (`/api/presentations/sessions/:code/public`) e os sockets de telão/plateia **NUNCA** devem incluir notas de orador ou conteúdo de slides futuros.

3. **Interação com a Plateia (Audience View):**
   - Acesso móvel instantâneo via QR Code para `/session/:code`.
   - Envio de reações com animação flutuante no telão e links liberados sob demanda pelo palestrante.
   - Throttling e batching de eventos Socket.IO para evitar sobrecarga do servidor.
