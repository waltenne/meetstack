# ADR 015: Redesign Completo com shadcn/ui, Modularização de Interfaces e Experiências Interativas

## Status

Aceito

## Contexto

O MeetStack Event OS evoluiu para suportar múltiplos módulos interativos de eventos em tempo real: **Live Presentations** (apresentações dinâmicas, controle móvel e palco offline-first) e **Live Raffle** (sorteios ao vivo com aleatoriedade criptográfica).

A interface anterior acumulava dívidas visuais e estruturais:

1. Componentes visuais acoplavam controles administrativos e exibições públicas em telas compartilhadas.
2. O telão e as telas de participação mobile exibiam ou herdavam elementos da sidebar e do header administrativo.
3. O status de infraestrutura exibia um valor fixo e incorreto ("Modo Local In-Memory") em vez de refletir os serviços reais em execução (Fastify, PostgreSQL, Redis e RustFS).
4. O catálogo de ferramentas misturava detalhes técnicos de depuração com a experiência do usuário.
5. Tokens administrativos corriam risco de vazamento se transportados via parâmetros de consulta ou links de QR code.

## Decisões Arquiteturais

### 1. Centralização do Design System no `@meetstack/ui`

- Adoção de componentes compatíveis com a especificação **shadcn/ui** construídos com Radix UI primitives e Tailwind CSS.
- Componentes unificados e reutilizáveis:
  - `Button` com suporte a variantes semânticas e `asChild` (Radix Slot).
  - `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
  - `Badge` com tokens de status (`default`, `secondary`, `success`, `warning`, `destructive`, `info`).
  - `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` baseados em Radix Tabs acessíveis.
  - `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter` para confirmações seguras sem alertas nativos.
  - `Input`, `Textarea`, `Separator`, `Progress`.
  - `StatusBadge` com indicador pulsante de conectividade (`online`, `degraded`, `offline`, `connecting`).
  - `SessionQRCode` com resolução de endpoints, avisos amigáveis para localhost e prevenção de vazamento de credenciais.
  - `Confetti` com animação leve em canvas para celebração de sorteios, com limpeza no desmonte e respeito estrito a `prefers-reduced-motion`.

### 2. Separação Estrita de 4 Layouts Independentes

- **DashboardLayout (`apps/web`):**
  - Destinado a organizadores e administração.
  - Header moderno com título, seleção de tema e popover de status real da infraestrutura via `/health`.
  - Sidebar recolhível em desktop e gaveta móvel (Sheet) em smartphones.
- **StageLayout (`/stage/:code`):**
  - Destinado exclusivamente a projetores e telões de eventos (1080p e 4K).
  - Ocupa 100% da viewport em proporção 16:9 de alto contraste.
  - **Livre de sidebar, menus administrativos, botões de ação destrutiva ou notas privadas de orador.**
- **AudienceLayout (`/session/:code`):**
  - Destinado a smartphones do público geral que acessam via QR Code.
  - Interface mobile-first limpa, sem barra lateral ou permissões privilegiadas.
- **RemoteLayout (`/remote/:code`):**
  - Destinado ao orador no smartphone com ergonomia de uma mão.
  - Alvos de toque grandes (≥ 48px), pré-visualização de próximo slide, notas privadas e cronômetro.

### 3. Resolução Canônica de Sessões e Segurança

- O roteador consulta o endpoint canônico `GET /api/sessions/:code` para descobrir o `toolId` da sessão em vez de tentar adivinhar ou fazer fallback simulado em caso de erro.
- O endpoint `GET /api/sessions/:code/endpoint` resolve a URL pública para o QR code, garantindo que celulares externos recebam o endereço correto (Cloudflare Tunnel ou LAN_URL) com aviso explícito quando em localhost.
- **Segurança de credenciais:** Host tokens **nunca** são transmitidos via query string, hash de URL ou codificados no QR Code.

### 4. Jornadas Independentes no Live Raffle

- **Organizador (HostPanel):** Cabeçalho de sessão, controles com confirmação via Dialog, mural de participantes em tempo real e histórico de rodadas.
- **Telão (StagePanel):** Quatro estados visuais bem definidos:
  - _Estado A — Inscrições:_ QR Code grande de alta resolução, código em destaque, contador e mural animado de participantes.
  - _Estado B — Preparação:_ Inscrições encerradas e confirmação de participantes elegíveis.
  - _Estado C — Sorteando:_ Roleta e contagem sincronizada com o `revealAt` do servidor (o backend é a única autoridade da aleatoriedade).
  - _Estado D — Resultado:_ Pódio de vencedores, exibição do prêmio (RustFS S3) e celebração com confetes sem duplicação de efeitos em reconexões.
- **Participante (ParticipantView):** 8 estados mobile-first de entrada, espera, sorteio e resultado (contemplado ou não contemplado).

### 5. Resiliência Offline e Pacing no Live Presentations

- **StageView:** Pré-carregamento eager de imagens de slides em cache local (`localStorage`), permitindo que a apresentação continue visualmente perfeita no telão mesmo se houver queda total da conexão durante o evento.
- **RemoteControlView:** Cronômetro e indicador de pacing visual comparando o tempo transcorrido com a duração estimada do deck.

## Consequências

- A interface atende a requisitos profissionais para conferências e meetups.
- Alto contraste e excelente legibilidade em projetores de grande porte.
- Nenhuma regressão na arquitetura modular, persistência relacional ou contratos existentes.
