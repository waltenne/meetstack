<div align="center">
  <p>
    <a href="README.md">English</a> | <strong>Português do Brasil</strong>
  </p>

  <br />

  <img src="docs/assets/branding/generated/logo-128.png" alt="Logotipo oficial do MeetStack" width="96" height="96" />

  <h1>MeetStack</h1>

  <p><strong>Conecte pessoas. Crie experiências.</strong></p>

  <p>
    A plataforma open source, self-hosted e local-first para eventos, meetups, workshops e apresentações interativas.
  </p>

  <p>
    <a href="https://github.com/waltenne/meetstack/actions/workflows/ci.yml"><img src="https://github.com/waltenne/meetstack/actions/workflows/ci.yml/badge.svg" alt="Status do CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981?style=flat-square" alt="Licença MIT" /></a>
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square" alt="TypeScript" />
    <img src="https://img.shields.io/badge/deploy-Docker_Compose-2496ed?style=flat-square" alt="Docker Compose" />
    <img src="https://img.shields.io/badge/architecture-local--first-0f172a?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/self--hosted-open_source-5e9e8d?style=flat-square" alt="Self-Hosted Open Source" />
  </p>

  <p>
    <a href="#funcionalidades-e-vitrine-de-módulos">Funcionalidades</a> ·
    <a href="#veja-o-meetstack-em-ação">Demonstração</a> ·
    <a href="#início-rápido">Início Rápido</a> ·
    <a href="#central-de-documentação">Documentação</a> ·
    <a href="#sistema-de-módulos-e-roadmap">Roadmap</a> ·
    <a href="#contribuir">Contribuir</a>
  </p>
</div>

---

## Conheça o MeetStack

O MeetStack reúne palestrantes, organizadores e plateia em uma única experiência ao vivo coesa — sem dependência de fornecedores, contas obrigatórias na nuvem ou ferramentas de eventos fragmentadas.

Assista ao **Product Explainer** oficial narrado em Português do Brasil ou Inglês (com trilha sonora original, sound design e legendas sincronizadas em `SRT` / `WebVTT`):

|                                                                                                                                                                                                                                                                                                               Português do Brasil (`pt-BR`)                                                                                                                                                                                                                                                                                                               |                                                                                                                                                                                                                                                                                                             English (`en-US`)                                                                                                                                                                                                                                                                                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <a href="docs/assets/explainer/meetstack-explainer-pt-BR.mp4"><img src="docs/assets/explainer/meetstack-explainer-thumbnail-pt-BR.webp" alt="Product Explainer do MeetStack em Português do Brasil — Conecte pessoas. Crie experiências." width="100%" /></a><br />**Português (`pt-BR`)** · `1m 20s` · Narrado<br /><sub><a href="docs/assets/explainer/meetstack-explainer-pt-BR.mp4">Assistir MP4</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR-subtitled.mp4">Com Legendas</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR.srt">SRT</a> · <a href="docs/assets/explainer/meetstack-explainer-pt-BR.vtt">VTT</a></sub> | <a href="docs/assets/explainer/meetstack-explainer-en-US.mp4"><img src="docs/assets/explainer/meetstack-explainer-thumbnail-en-US.webp" alt="Product Explainer do MeetStack em Inglês — Connect people. Create experiences." width="100%" /></a><br />**English (`en-US`)** · `1m 14s` · Narrado<br /><sub><a href="docs/assets/explainer/meetstack-explainer-en-US.mp4">Assistir MP4</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US-subtitled.mp4">Com Legendas</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US.srt">SRT</a> · <a href="docs/assets/explainer/meetstack-explainer-en-US.vtt">VTT</a></sub> |

<sub>Quer personalizar vozes ou renderizar localmente? Veja a [Pipeline do Explainer Bilíngue](docs/explainer-pipeline.md) (`make explainer`).</sub>

---

## Veja o MeetStack em Ação

Cada quadro abaixo foi capturado diretamente da interface real do MeetStack com o telão desktop e a visão móvel da plateia sincronizados:

<div align="center">
  <img src="docs/assets/demo/meetstack-demo.gif" alt="Montagem animada dos destaques dos módulos da Camada 1 do MeetStack: Dashboard, Live Presentations, Live Quiz, Word Cloud, Live Draw e Mascot Racer" width="100%" />
  <p>
    <sub>
      Montagem de 16 segundos ·
      <a href="docs/assets/demo/meetstack-demo.mp4">Assistir ao Product Showcase Completo em 1080p (70s · MP4)</a> ·
      <a href="docs/assets/demo/meetstack-preview.webp">Prévia Estática</a> ·
      <a href="docs/demo-pipeline.md">Reproduzir Localmente (<code>make demo</code>)</a>
    </sub>
  </p>
</div>

---

## Sobre o Projeto

Conduzir um meetup, workshop ou conferência envolvente muitas vezes significa equilibrar cinco ferramentas desconectadas: um app para slides, outro para perguntas e respostas, uma planilha para sorteios, um plano SaaS pago para quizzes e improvisos frágeis quando o Wi-Fi do local cai.

O **MeetStack** foi criado para resolver essa fragmentação. Ele traz o engajamento ao vivo da audiência para uma única plataforma open source e modular que comunidades e organizadores podem hospedar por conta própria — em um notebook no local do evento, em um servidor local ou na própria infraestrutura em nuvem. Participantes entram instantaneamente pelo celular via QR Code, sem instalar aplicativos e sem cadastro obrigatório.

---

## Por que MeetStack?

| Pilar                      | O que significa na prática                                                                                                                                                                                                                                                                                         |
| :------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open Source**            | Licenciado sob a [Licença MIT](LICENSE). Inspecione o código, adapte os módulos ao seu evento e contribua com melhorias de volta para a comunidade.                                                                                                                                                                |
| **Self-Hosted**            | Execute a stack completa no seu próprio hardware ou nuvem usando Docker Compose — mantendo os dados do evento sob seu controle.                                                                                                                                                                                    |
| **Local-First**            | Projetado para operar com confiabilidade em redes locais e rodar completamente em memória para desenvolvimento ou palcos offline (como decks de slides em cache). _Recursos como embeds externos (Google Slides/Canva), URLs públicas via Cloudflare Tunnel e storage S3 externo requerem conexão com a internet._ |
| **Tempo Real**             | Canais sincronizados via HTTP e Socket.IO mantêm a sala de controle do organizador, o controle remoto do palestrante, o telão e os smartphones da plateia em perfeita sintonia.                                                                                                                                    |
| **Modular**                | Cada ferramenta vive como um módulo de domínio isolado (`modules/<tool-id>`) gerenciado em tempo de execução via Gerenciador de Módulos e feature flags.                                                                                                                                                           |
| **Guiado pela Comunidade** | Construído especialmente para meetups, conferências, workshops, salas de aula e comunidades de desenvolvedores — com interface bilíngue (`en` / `pt-BR`) e design acessível.                                                                                                                                       |

---

## Funcionalidades e Vitrine de Módulos

O MeetStack `v0.1.0` entrega a **Camada 1 — Engajamento ao Vivo**, uma suíte completa de cinco módulos interativos para palco e plateia apoiada pelo MeetStack Core (Configurações, Gerenciador de Módulos, Feature Flags e i18n).

| Módulo                 | Maturidade | Resumo                                                                                                                | Guia                                               |
| :--------------------- | :--------- | :-------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| **Live Presentations** | `Stable`   | Palco resiliente offline, controle remoto do palestrante, importação Slidev/PDF/PPTX, Q&A, enquetes e reações ao vivo | [Docs](docs/published/pt-BR/live-presentations.md) |
| **Live Quiz**          | `Stable`   | Quizzes com cronômetro autoritativo no servidor, ranking em tempo real e pódio cinematográfico 3D                     | [Docs](docs/published/pt-BR/live-interactions.md)  |
| **Word Cloud**         | `Beta`     | Coleta de palavras da plateia em tempo real, moderação, fusão de termos e 6 layouts dinâmicos                         | [Docs](docs/published/pt-BR/live-interactions.md)  |
| **Live Draw**          | `Stable`   | Sorteios com aleatoriedade CSPRNG, entrada por QR Code, animação de revelação com suspense e histórico de rodadas     | [Docs](docs/published/pt-BR/live-raffle.md)        |
| **Mascot Racer**       | `Beta`     | Corridas gamificadas de mascotes em Three.js / Canvas 2D com 18 mascotes nativos, 6 pistas e ready check              | [Docs](docs/published/pt-BR/mascot-racer.md)       |

### Live Presentations (`Stable`)

Apresente slides no telão enquanto controla ritmo, anotações e interação com a plateia pelo celular ou notebook.

- **Decks multiformato:** Markdown nativo, pacotes Slidev (`pnpm slidev:pack`), importação isolada em sandbox de PDF/PPTX (via LibreOffice + Poppler) e embeds do Google Slides / Canva.
- **Palco resiliente offline:** Faz cache local dos slides (`StageView`) para que a navegação por teclado, o modo blackout (`B`) e o cronômetro do palco continuem funcionando caso o Wi-Fi do local caia.
- **Controle remoto privado do palestrante:** Visão dedicada em `/remote/:code` com notas de orador privadas (estritamente isoladas das rotas públicas), ferramentas de laser/holofote e liberação de links sob demanda.
- **Visão ao vivo da plateia:** Entrada instantânea por QR Code (`/session/:code`) para reações flutuantes com emojis, Q&A ao vivo moderado, enquetes e links compartilhados sob demanda.

<img src="docs/assets/demo/live-presentations.webp" alt="Telão do MeetStack Live Presentations exibindo slide de abertura, reações flutuantes da plateia, indicador de Q&A aberto e QR Code" width="100%" />

<sub>Documentação: [Guia de Live Presentations](docs/published/pt-BR/live-presentations.md) · [Contrato da API](docs/architecture/live-presentations-api.md)</sub>

### Live Quiz (`Stable`)

Transforme palestras e workshops em competições energéticas com cronômetro e pontuação autoritativos no servidor.

- **Criador de Quiz e Sala de Controle:** Crie, publique e conduza perguntas cronometradas de múltipla escolha com pontuação configurável e acompanhamento de respostas ao vivo.
- **Palco e Mobile Sincronizados:** Contagens regressivas em tempo real, gráficos de distribuição de respostas e atualizações instantâneas do ranking entre telão (`/quiz/stage/:code`) e celular (`/quiz/join/:code`).
- **Pódio Cinematográfico 3D:** Desenvolvido com Three.js (com fallback automático para 2D) e áudio de palco local-first para celebrar os vencedores.

<img src="docs/assets/demo/live-quiz.webp" alt="Pódio Cinematográfico 3D do MeetStack Live Quiz em Three.js celebrando o campeão do quiz" width="100%" />

<sub>Documentação: [Guia de Live Interactions](docs/published/pt-BR/live-interactions.md) · [ADR do Pódio Cinematográfico](docs/decisions/019-cinematic-podium-3d.md)</sub>

### Word Cloud (`Beta`)

Capture o sentimento, ideias e feedback da audiência em segundos e veja padrões emergirem ao vivo no telão.

- **Agregação em tempo real:** Normalização Unicode agrupa respostas equivalentes automaticamente conforme participantes enviam termos em `/interactions/wc/:code`.
- **Moderação e fusão pelo organizador:** Aprove, oculte ou funda termos semelhantes na hora sem interromper o palco.
- **6 visualizações ao vivo:** Alterne com fluidez entre os layouts Classic, Bubbles, Ranking, Bars, Tag Wall e Treemap.

<img src="docs/assets/demo/word-cloud.webp" alt="Telão do MeetStack Word Cloud exibindo termos agregados da plateia em tempo real" width="100%" />

<sub>Documentação: [Guia de Live Interactions](docs/published/pt-BR/live-interactions.md)</sub>

### Live Draw (`Stable`)

Realize sorteios transparentes e memoráveis com seleção de ganhadores criptograficamente segura.

- **Aleatoriedade CSPRNG auditável:** Seleção no servidor usando `node:crypto.randomInt` com travamento atômico e prevenção de duplicidades.
- **Inscrição instantânea via QR:** Participantes entram com um código de 6 caracteres ou leitura de QR Code enquanto os nomes aparecem ao vivo no mural do telão.
- **Revelação cheia de suspense no palco:** Roleta com contagem regressiva de 5 segundos, suporte a múltiplos vencedores, celebração com confete e histórico persistente de rodadas.

<img src="docs/assets/demo/live-draw.webp" alt="Telão do MeetStack Live Draw revelando o ganhador sorteado com confete" width="100%" />

<sub>Documentação: [Guia de Live Raffle](docs/published/pt-BR/live-raffle.md) · [API e Protocolo](docs/architecture/live-raffle-api.md)</sub>

### Mascot Racer (`Beta`)

Transforme sorteios de brindes e intervalos de eventos em um espetáculo interativo onde cada participante escolhe um corredor.

- **Personalização rica:** 18 mascotes nativos em pixel art, 6 paletas de cores, 6 pistas temáticas (`countryside`, `enchanted-forest`, `community-festival`, `cyber-city`, `beach`, `cerrado`) e suporte a mascotes customizados em PNG/WebP.
- **Lobby com Ready-Check:** Participantes escolhem seu mascote pelo celular (`/racer/join/:code`) com fallback automático de confirmação por tempo antes de o anfitrião liberar a largada.
- **Motor Three.js + Canvas 2D:** Renderizador híbrido 2.5D com fallback automático para Canvas 2D, arquibancadas animadas, ultrapassagens e resultado de chegada autoritativo no servidor.

<img src="docs/assets/demo/mascot-racer.webp" alt="MeetStack Mascot Racer exibindo 8 mascotes animados correndo na pista Community Festival" width="100%" />

<sub>Documentação: [Guia do Mascot Racer](docs/published/pt-BR/mascot-racer.md) · [ADR do Renderizador](docs/decisions/017-mascot-racer-threejs-r3f.md)</sub>

---

## Casos de Uso

O MeetStack se adapta naturalmente a encontros ao vivo de qualquer porte:

- **Comunidades Tech e Meetups:** Conduza palestras com Live Presentations, colete sugestões de temas com Word Cloud e encerre com um sorteio de brindes no Mascot Racer.
- **Conferências e Summits:** Combine múltiplas sessões de Live Presentations com Q&A moderado, links para a plateia e pausas energéticas com Live Quiz.
- **Workshops, Treinamentos e Salas de Aula:** Verifique o entendimento em tempo real com Live Quiz e traga à tona dúvidas dos participantes via Word Cloud.
- **Hackathons e Eventos Corporativos:** Mantenha participantes presenciais e remotos conectados com entrada via QR Code e rodadas transparentes de Live Draw.

---

## Galeria — Visão Geral da Plataforma

Um workspace unificado nos temas escuro e claro reúne todos os módulos da Camada 1, configurações e controles de disponibilidade de módulos em um só lugar:

|                                                               Dashboard e Catálogo de Ferramentas                                                                |                                                 Visão Geral do Product Showcase                                                  |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/demo/dashboard.webp" alt="Dashboard e Catálogo de Ferramentas do MeetStack exibindo os módulos da Camada 1 em modo escuro" width="100%" /> | <img src="docs/assets/demo/meetstack-preview.webp" alt="Miniatura de visão geral da plataforma MeetStack v0.1.0" width="100%" /> |

---

## Início Rápido

### Pré-requisitos

- **Docker** e **Docker Compose** (recomendado para a stack completa self-hosted)
- Ou **Node.js 22+** e **pnpm 10+** para desenvolvimento local em memória

### Executar com Docker Compose

```bash
git clone https://github.com/waltenne/meetstack.git
cd meetstack
cp .env.example .env
make docker-up
```

Assim que os contêineres estiverem saudáveis:

- **Aplicação Web:** `http://localhost:3000`
- **Health da API:** `http://localhost:3002/health`

Verifique a conectividade ao vivo ou encerre a stack (preservando volumes persistentes):

```bash
make docker-smoke
make docker-down
```

---

## Instalação e Configuração

### Desenvolvimento Local (Sem Docker Obrigatório)

O MeetStack executa, compila e passa em toda a suíte de testes sem exigir contêineres locais de PostgreSQL, Redis ou S3. Quando `DATABASE_URL` e `REDIS_URL` não estão definidos, a API utiliza automaticamente fallbacks em memória:

```bash
pnpm install
pnpm dev
```

- **Servidor Web Dev (Vite):** `http://localhost:5173` (faz proxy de `/api` e `/socket.io` para `http://localhost:3001`)
- **Servidor da API (Fastify):** `http://localhost:3001`

### Infraestrutura Híbrida Local-First

Combine contêineres Docker locais com serviços gerenciados externos de forma independente via flags do `Makefile`:

```bash
make docker-up                                           # Stack 100% local (PostgreSQL 16, Redis 7, RustFS S3, API, Web)
make docker-up DATABASE_MODE=external                    # PostgreSQL externo, Redis e RustFS locais
make docker-up REDIS_MODE=external STORAGE_MODE=external # Redis e S3 externos (AWS/R2/B2), PostgreSQL local
make infra-status                                        # Inspeciona modos ativos, contêineres e volumes
make infra-check                                         # Verificação de conectividade TCP/HTTP ao vivo
```

### Acesso Público (Cloudflare Tunnel) e Backup/DR

- **Cloudflare Tunnel:** Exponha sessões locais para entrada móvel via QR Code usando `TUNNEL_MODE=quick` ou `TUNNEL_MODE=named` (`make tunnel-up`, `make tunnel-url`). Nunca exponha portas do PostgreSQL, Redis ou RustFS diretamente para a internet pública.
- **Backup e Disaster Recovery:** Crie e valide backups com `make backup`, `make backup-verify` e `make restore-test`.
- **Variáveis de Ambiente:** Copie `.env.example` para `.env` e nunca faça commit de segredos. Todas as variáveis de inicialização são validadas com Zod.

Veja o [Guia de Infraestrutura e DR](docs/published/pt-BR/infrastructure-dr.md) e [Adaptadores de Backend Híbrido](docs/architecture/hybrid-backend-adapters.md) para detalhes completos.

---

## Arquitetura

```mermaid
flowchart LR
    O["Organizador / Palestrante"] -->|HTTP & Socket.IO| W["App Web (React + Three.js)"]
    S["Palco & Plateia (QR)"] -->|HTTP & Socket.IO| W
    W --> A["Servidor API (Fastify + Socket.IO)"]
    A --> M["Módulos da Camada 1\n(Presentations · Quiz · Word Cloud · Draw · Racer)"]
    A --> PG["PostgreSQL 16\n(ou Em Memória)"]
    A --> RD["Redis 7\n(ou Em Memória)"]
    A --> RS["RustFS / S3\n(Storage Opcional)"]
```

### Princípios Arquiteturais

- **Isolamento Estrito de Domínio:** Módulos em `modules/<tool-id>` nunca importam código uns dos outros; contratos compartilhados vivem exclusivamente em `@meetstack/contracts`, `@meetstack/core`, `@meetstack/realtime` e `@meetstack/ui`.
- **Separação Limpa de Camadas:** Cada módulo separa `domain/`, `application/`, `infrastructure/` e `presentation/`, com entrypoints distintos de cliente (`src/index.ts`) e servidor (`src/server.ts`).
- **Estado Autoritativo no Servidor:** Cronômetros e pontuação de quiz, sorteios CSPRNG, moderação do Word Cloud e vencedores do Mascot Racer são calculados estritamente no backend.

Aprofunde-se: [Visão Geral da Arquitetura](docs/published/pt-BR/architecture-overview.md) · [Contrato de Módulos](docs/architecture/module-contract.md) · [Arquitetura Realtime](docs/architecture/realtime.md).

---

## Stack Tecnológica

| Camada                                                   | Tecnologias                                                                                                            |
| :------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| **Frontend e UI**                                        | React 19, TypeScript 5.7, Vite 6, Tailwind CSS, shadcn/ui (Radix UI), Lucide Icons, `i18next` (`en` / `pt-BR`)         |
| **Gráficos 3D e Palco**                                  | Three.js, React Three Fiber 9, fallback Canvas 2D, `canvas-confetti`                                                   |
| **Backend e Tempo Real**                                 | Node.js 22, Fastify 5, Socket.IO 4, Zod 4                                                                              |
| **Dados e Infraestrutura**                               | PostgreSQL 16, Drizzle ORM, Redis 7 (`ioredis`), RustFS / S3 (`@aws-sdk/client-s3`), Docker Compose, Cloudflare Tunnel |
| **Testes e Qualidade**                                   | Vitest, Playwright (Chromium), ESLint 10, Prettier, Turborepo, pnpm 10                                                 |
| **Pipeline Audiovisual** _(isolado em `demo-pipeline/`)_ | Remotion 4, FFmpeg, Playwright Capture Engine, `edge-tts` _(zero impacto nas dependências de runtime)_                 |

---

## Estrutura do Projeto

```text
meetstack/
├── apps/
│   ├── api/                # Servidor backend Fastify + Socket.IO
│   └── web/                # Frontend React + Vite + Three.js
├── modules/
│   ├── live-presentations/ # Decks, palco offline, controle remoto, Q&A e reações
│   ├── live-interactions/  # Live Quiz (pódio 3D) e Word Cloud (6 visualizações)
│   ├── live-raffle/        # Motor CSPRNG do Live Draw e revelação no palco
│   ├── mascot-racer/       # Motor de corrida gamificada de mascotes 2.5D/3D
│   └── crm/                # Event CRM da Camada 2 (Beta, desabilitado por padrão)
├── packages/
│   ├── contracts/          # Schemas Zod compartilhados, manifestos e contratos de eventos
│   ├── core/               # Registro de módulos, feature flags, persistência e configurações
│   ├── realtime/           # Salas Socket.IO e envelopes tipados de eventos
│   └── ui/                 # Componentes do design system e MeetStackLogo oficial
├── docs/                   # Guias bilíngues, ADRs, arquitetura e assets de marca
├── e2e/                    # Suítes de testes ponta a ponta com Playwright
├── scripts/                # Verificações de infra, backups e validadores de docs/i18n
└── demo-pipeline/          # Estúdio isolado do Product Showcase e Explainer bilíngue
```

---

## Sistema de Módulos e Roadmap

O MeetStack inclui um **Gerenciador de Módulos** em tempo de execução e um sistema de **Feature Flags** (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`) com sobrescritas por workspace e trilhas de auditoria.

| Camada                                  | Escopo                                                                                                                                           | Status                                                     |
| :-------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| **Camada 1 — Engajamento ao Vivo**      | Live Presentations (`Stable`), Live Draw (`Stable`), Live Quiz (`Stable`), Word Cloud (`Beta`), Mascot Racer (`Beta`), MeetStack Core (`Stable`) | **Disponível (`v0.1.0`)**                                  |
| **Camada 2 — Gestão de Relacionamento** | Event CRM (Contatos, Organizações, Patrocínios, Atividades)                                                                                      | **Beta** _(desabilitado por padrão atrás de feature flag)_ |
| **Camada 3 — Gestão de Eventos**        | Agenda, Palestrantes, Check-in, Ingressos                                                                                                        | **Planejado**                                              |
| **Camada 4 — Operações e ERP**          | Faturamento e Operações de Eventos                                                                                                               | **Planejado**                                              |

Veja o [Roadmap completo do Produto](ROADMAP.md) e o [Changelog](CHANGELOG.md).

---

## Central de Documentação

- **Primeiros Passos:** [Início da Documentação](docs/README.md) · [Visão Geral do MeetStack](docs/published/pt-BR/overview.md) · [Diretrizes de Marca](docs/design/brand-guidelines.md)
- **Guias de Uso:** [Live Presentations](docs/published/pt-BR/live-presentations.md) · [Live Quiz e Word Cloud](docs/published/pt-BR/live-interactions.md) · [Live Draw](docs/published/pt-BR/live-raffle.md) · [Mascot Racer](docs/published/pt-BR/mascot-racer.md) · [Event CRM (Beta)](docs/published/pt-BR/crm-guide.md)
- **Arquitetura Técnica:** [Visão Geral da Arquitetura](docs/architecture/overview.md) · [Contrato de Módulos](docs/architecture/module-contract.md) · [Protocolo Realtime](docs/architecture/realtime.md) · [Segurança de Sessão](docs/architecture/session-security.md) · [Pipeline de Importação de Apresentações](docs/architecture/presentation-import.md) · [ADRs](docs/decisions/001-monorepo-modular-architecture.md)
- **Operações e Deploy:** [Infraestrutura e DR](docs/published/pt-BR/infrastructure-dr.md) · [Adaptadores de Backend Híbrido](docs/architecture/hybrid-backend-adapters.md) · [Runbook de Release](docs/engineering/ci-cd/06-release-runbook.md)
- **Desenvolvimento e Mídia:** [Pipeline do Product Showcase](docs/demo-pipeline.md) · [Pipeline do Explainer Bilíngue](docs/explainer-pipeline.md) · [Arquitetura de CI/CD](docs/engineering/ci-cd/02-ci-cd-architecture.md)

---

## Desenvolvimento e Qualidade

Execute os portões oficiais de validação localmente antes de abrir um pull request:

```bash
pnpm typecheck          # Verificação estrita de TypeScript em todos os workspaces
pnpm lint               # Análise estática com ESLint v10
pnpm format:check       # Verificação de formatação com Prettier
pnpm test               # Suítes de testes unitários e de integração com Vitest
pnpm build              # Build completo de produção via Turborepo
pnpm test:e2e           # Suíte E2E com Playwright (Chromium)
make check              # Combina format-check, lint, typecheck e test
```

Workflows automatizados no GitHub Actions garantem qualidade de código, validação de documentação/i18n, smoke tests de contêineres ([`ci.yml`](.github/workflows/ci.yml)), varredura de dependências e segredos com CodeQL + Trivy + Gitleaks ([`security.yml`](.github/workflows/security.yml)), releases SemVer ([`release.yml`](.github/workflows/release.yml)) e geração sob demanda do showcase ([`demo-showcase.yml`](.github/workflows/demo-showcase.yml)).

---

## Contribuir

Contribuições de todos os tipos são bem-vindas — código, documentação, traduções (`en` / `pt-BR`), melhorias de acessibilidade e UX, testes, relatos de bugs e propostas de funcionalidades.

1. Leia o [Guia de Contribuição](CONTRIBUTING.md), a [Governança](GOVERNANCE.md) e o [Código de Conduta](CODE_OF_CONDUCT.md).
2. Abra um [Relato de Bug](.github/ISSUE_TEMPLATE/bug_report.yml) ou uma [Solicitação de Funcionalidade](.github/ISSUE_TEMPLATE/feature_request.yml) antes de mudanças maiores (novos módulos exigem um ADR em `docs/decisions/`).
3. Siga Conventional Commits (`feat(...)`, `fix(...)`, `docs(...)`) e execute `make check` antes de abrir seu [Pull Request](.github/PULL_REQUEST_TEMPLATE.md).

---

## Segurança, Licença e Agradecimentos

- **Segurança:** Reporte vulnerabilidades de forma privada seguindo [SECURITY.md](SECURITY.md) — nunca abra issues públicas para divulgações de segurança.
- **Licença:** Distribuído sob a [Licença MIT](LICENSE).
- **Atribuições de Áudio e Marca:** Músicas procedurais originais e efeitos sonoros são licenciados sob MIT ([Licenças de Áudio](demo-pipeline/explainer/AUDIO_LICENSES.md)). O uso oficial da marca está documentado nas [Diretrizes de Marca](docs/design/brand-guidelines.md).
- **Agradecimentos:** Muito obrigado a cada organizador de comunidade, palestrante e contribuidor open source que ajuda a tornar eventos ao vivo mais humanos e interativos.

<div align="center">
  <br />
  <p><strong>Feito para pessoas. Movido pela comunidade.</strong></p>
  <p><sub><a href="README.md">English</a> | <strong>Português do Brasil</strong></sub></p>
</div>
