# Roadmap Técnico e Planejamento Incremental — MeetStack

Este documento descreve a trajetória evolutiva do MeetStack desde a fundação inicial até o Event Operating System completo.

---

## 1. Visão das Fases Evolutivas

```mermaid
flowchart LR
    F0["Fase 0 (Concluída)<br/>Fundação & Monorepo"] --> F1["Fase 1 (Próxima)<br/>Live Engagement Real"]
    F1 --> F2["Fase 2<br/>Event Management"]
    F2 --> F3["Fase 3<br/>CRM & ERP"]
```

---

## 2. Detalhamento por Fase

### Fase 0 — Fundação Arquitetural e Estrutura Inicial (Status: ✅ Concluída)

- [x] Monorepo estruturado com Turborepo e pnpm Workspaces.
- [x] TypeScript estrito configurado em todos os pacotes.
- [x] Pacote `@meetstack/contracts` com validação de manifestos e schemas Zod.
- [x] Pacote `@meetstack/core` com `ModuleRegistry` e `SessionService`.
- [x] Pacote `@meetstack/realtime` com definição de salas e envelopes versionados.
- [x] Pacote `@meetstack/ui` com componentes acessíveis e tokens dark-theme first.
- [x] Backend Fastify com healthcheck e rotas do catálogo.
- [x] Frontend React + Vite com catálogo navegável e filtros em tempo real.
- [x] Registro das duas ferramentas inaugurais: `live-presentations` e `live-raffle`.
- [x] Cascas funcionais (_shells_) demonstrando visualmente os fluxos de telão, controle remoto e mobile join.
- [x] Suíte de testes unitários e de integração (14 testes) com Vitest.
- [x] Suíte de testes E2E com Playwright (5 testes) validando catálogo, filtros e temas.
- [x] Pipeline de CI no GitHub Actions (`.github/workflows/ci.yml`).

---

### Fase 1 — Implementação Funcional Completa dos Módulos Iniciais (Próximo Incremento)

O objetivo da Fase 1 é transformar os shells das duas ferramentas em implementações operacionais de produção para eventos reais:

#### 1. Live Presentations

- Motor de renderização de slides baseado em componentes React e Markdown técnico.
- Realce de sintaxe (_syntax highlighting_) para blocos de código com passos progressivos.
- Sincronização em tempo real via WebSocket entre o telão e o controle remoto do apresentador.
- Controle remoto móvel com teleprompter, notas privadas, ponteiro laser virtual e spotlight.
- Motor de persistência offline no palco com IndexedDB para imunidade a quedas de rede.
- Canal de reações da plateia via QR Code com agrupamento em lote (_burst batching_).

#### 2. Live Raffle

- Animação de nomes flutuantes no telão com simulação física leve (canvas/CSS).
- Roleta animada de suspense com duração de 5 segundos sincronizada com o backend.
- Conexão opcional com Upstash Redis para retenção de estado efêmero e rate limiting por IP.
- Painel administrativo com controle de quantidade de vencedores por rodada e exclusão de ganhadores anteriores.
- Exportação do histórico de sorteios em formato CSV/JSON.

---

### Fase 2 — Event Management Domain

- Criação da entidade `Event` (evento macro com data, local e branding).
- Associação de múltiplas apresentações e sorteios a um único evento mestre.
- Grade de programação de palestras por trilha/sala.
- Credenciamento simplificado de participantes na portaria via QR Code.

---

### Fase 3 — CRM & ERP Domains

- Módulo de relacionamento com patrocinadores (cotas, entregáveis, logos, contatos).
- Gestão orçamentária do evento (custos de local, coffee break, brindes, balanceamento de receitas).
- Painel de tarefas da equipe organizadora e voluntários.
