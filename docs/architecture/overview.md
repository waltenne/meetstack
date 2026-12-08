# Visão Geral Arquitetural — MeetStack Event OS

## 1. O que é o MeetStack

O **MeetStack** é uma plataforma concebida para atuar como uma caixa de ferramentas para organizadores de conferências, meetups, workshops e encontros de comunidades técnicas.

A longo prazo, o MeetStack evoluirá para um **Event Operating System (Event OS)**, composto por quatro pilares complementares:

```mermaid
flowchart TD
    subgraph Event_OS ["MeetStack Event OS"]
        direction TB
        ERP["1. ERP Operacional<br/>(Planejamento, Orçamento, Fornecedores, Tarefas)"]
        CRM["2. CRM de Relacionamento<br/>(Patrocinadores, Palestrantes, Participantes)"]
        MGMT["3. Event Management<br/>(Programação, Credenciamento, Inscrições, Salas)"]
        ENG["4. Live Engagement<br/>(Apresentações, Sorteios, Quizzes, Telão, Interação)"]
    end

    classDef active fill:#1e3a8a,stroke:#3b82f6,stroke-width:2px,color:#fff;
    classDef future fill:#1e293b,stroke:#475569,stroke-width:1px,color:#94a3b8;

    class ENG active;
    class ERP,CRM,MGMT future;
```

> **Estado atual (`v0.1.0`):** A release `v0.1.0` entrega a fundação completa de **Live Engagement** (`live-presentations`, `live-raffle`, `live-interactions` com Live Quiz e Word Cloud, e `mascot-racer`) junto com o núcleo da plataforma (Settings 2.0, Module Manager, Feature Flags e infraestrutura híbrida local-first). O módulo `crm` está presente em estágio **Beta** (desativado por padrão via feature flag); **ERP** e **Event Management** permanecem fora do escopo da `v0.1.0`.

---

## 2. Topologia do Monorepo

O monorepo utiliza **pnpm Workspaces** e **Turborepo** para orquestração de compilação, testes e validação estática.

```text
meetstack/
├── apps/
│   ├── web/                     # Single Page Application (React 19 + Vite)
│   └── api/                     # Backend HTTP / REST (Fastify v5 + Node.js)
│
├── packages/
│   ├── contracts/               # Schemas de validação Zod, tipos de dados e manifestos
│   ├── core/                    # ModuleRegistry, SessionService, geração de códigos
│   ├── realtime/                # Envelopes de mensageria versionada e salas
│   ├── ui/                      # Design system (Tailwind + Radix + Acessibilidade)
│   └── config/                  # Configurações TypeScript e ferramentas
│
├── modules/
│   ├── live-presentations/      # Motor de slides (nativo, Slidev, PDF/PPTX), telão offline, remote, Q&A e enquetes
│   ├── live-raffle/             # Sorteios em tempo real com CSPRNG e revelação diferida
│   ├── live-interactions/       # Live Quiz (pódio 3D, pontuação autoritativa) e Word Cloud em tempo real
│   ├── mascot-racer/            # Corridas gamificadas de mascotes em Three.js com resultado autoritativo
│   └── crm/                     # CRM de Eventos (Beta, desativado por padrão na v0.1.0)
│
├── docs/                        # Documentação técnica, guias publicados, design e ADRs
└── e2e/                         # Suíte de testes ponta a ponta (Playwright)
```

---

## 3. Limites de Dependência e Princípio de Modularidade Real

Para evitar acoplamentos perigosos que frequentemente degradam monorepos ao longo do tempo, o MeetStack estabelece barreiras rígidas:

1. **Isolamento Horizontal:** Módulos de domínio (`modules/*`) nunca importam outros módulos de domínio (`live-presentations`, `live-raffle`, `live-interactions`, `mascot-racer` e `crm` não se acoplam diretamente).
2. **Dependência Unidirecional:** Módulos e aplicações dependem exclusivamente dos pacotes de fundação (`@meetstack/contracts`, `@meetstack/core`, `@meetstack/ui`, `@meetstack/realtime`).
3. **Contratos como Verdade:** Todas as fronteiras de dados (entrada em sessões, criação de eventos, manifestos) são validadas em tempo de execução via **Zod**.
4. **Isolamento de Runtime (Client vs Server):**
   - Código que consome APIs do Node.js (como `node:crypto` ou `node:fs`) é exportado em submódulos de servidor (`@meetstack/module-live-raffle/server`).
   - Componentes React e cascas de apresentação são exportados no ponto de entrada de cliente (`@meetstack/module-live-raffle`).

---

## 4. Filosofia de Continuidade Operacional

Eventos presenciais sofrem rotineiramente com instabilidade severa de internet (concorrência de centenas de celulares na mesma rede Wi-Fi).

Por esse motivo, o MeetStack foi desenhado com o princípio de **continuidade operacional**:

- **Telão de Apresentações:** Opera com cache local resiliente (_indexeddb-cache-first_). Uma vez carregada a palestra, o telão projeta e navega slides mesmo que a conexão caia.
- **Sorteios:** O backend executa o sorteio com CSRNG e gerencia o cronômetro de revelação (_deferred reveal_), mantendo o telão dinâmico enquanto o suspense é construído.
- **Desacoplamento de Infraestrutura:** A plataforma inicia e executa localmente sem depender de contêineres Docker ou banco de dados relacional ativo, utilizando adaptadores em memória por padrão.
