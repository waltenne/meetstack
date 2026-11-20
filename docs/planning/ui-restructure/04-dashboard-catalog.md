# 04 — Especificação do Dashboard, Catálogo de Ferramentas e Telas de Gestão

## 1. Visão Geral do DashboardLayout

O **DashboardLayout** é a central de comando para os organizadores e operadores de eventos. Ele segue a estética **Nova** com densidade de informação compacta, contrastes nítidos e feedback em tempo real sobre a integridade da infraestrutura.

---

## 2. Header de Alta Densidade e Health Popover

O cabeçalho superior tem altura fixa de 56px (`h-14`), com borda inferior de 1px (`border-b border-border/60 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60`) e elementos alinhados horizontalmente:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [☰] MeetStack Event OS   [Live Presentations] [Live Raffle] │ 🟢 Healthy (4/4)  [☀/🌙] │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1. Componente `HealthStatusPopover`

- **Polling Inteligente:** Consulta a rota `/health` a cada 10 segundos quando a janela está em foco, e a cada 30 segundos em segundo plano.
- **Badge Principal no Header:**
  - `🟢 Healthy`: Quando todos os serviços (Fastify, PostgreSQL, Redis e RustFS) respondem com status `ok`.
  - `🟡 Degraded`: Quando algum serviço secundário (ex: RustFS em modo local ou Redis com reconexão) reporta degradação.
  - `🔴 Offline`: Quando a API não responde ou o banco relacional está inacessível.
- **Conteúdo do Popover (Ao clicar no badge):**
  - **MeetStack API:** Versão, uptime do processo, latência de resposta em ms.
  - **PostgreSQL Database:** Modo (`local` via Docker ou `external`), pool de conexões ativas.
  - **Redis Cache:** Modo (`local` ou `external`), latência ping-pong, contagem de sessões ativas na memória.
  - **RustFS Storage:** Modo (`local` via S3 API, `external` ou `off`), integridade do bucket.
  - **Botão de Verificação Manual:** Permite forçar uma nova checagem imediata sem recarregar a página.

### 2.2. Alternador de Tema e Ações Rápidas

- Botão de alternância Dark/Light mode com ícones suaves `Sun` e `Moon`.
- Atalho rápido para documentação (`/docs`) e botão de atalho para criar uma nova apresentação ou novo sorteio.

---

## 3. Barra Lateral (Sidebar) Retrátil

- **Comportamento em Desktop (≥ 1024px):**
  - Largura expandida: 240px (`w-60`).
  - Largura recolhida: 64px (`w-16`) exibindo apenas ícones centrais com tooltips flutuantes.
  - Atalho global de teclado: `Cmd + B` ou `Ctrl + B` para alternar entre expandido e recolhido, com transição CSS suave de 150ms.
- **Comportamento em Mobile (< 1024px):**
  - Oculta por padrão. Acionada por botão de menu hambúrguer no header, abrindo uma gaveta deslizante (`Sheet`) acessível com fechamento por gesto de arrastar ou toque no backdrop escurecido.
- **Itens de Navegação:**
  1. **Catálogo de Ferramentas (`/catalog`):** Ícone `LayoutGrid`, badge indicando a contagem de módulos instalados.
  2. **Live Presentations (`/deck-manager`):** Ícone `Presentation`, acento azul, lista de apresentações ativas.
  3. **Live Raffle (`/raffle`):** Ícone `Trophy` ou `Ticket`, acento violeta, atalho para abrir sorteio ativo.
  4. **Documentação & Guias (`/docs`):** Ícone `BookOpen`, guias operacionais de contingência e APIs.

---

## 4. Redesign do Catálogo de Módulos (`CatalogView`)

O catálogo deixa de ser uma lista técnica crua e passa a ser uma galeria de módulos operacionais prontos para lançamento:

### 4.1. Anatomia do Card de Módulo (`ToolCard`)

Cada card de ferramenta utiliza a estrutura do `Card` do shadcn/ui:

- **CardHeader:**
  - Ícone de módulo destacado em fundo com cor temática suave (`bg-blue-500/10 text-blue-400` para apresentações; `bg-purple-500/10 text-purple-400` para sorteios).
  - Título do módulo com tipografia `text-lg font-semibold`.
  - Badge de status funcional (`Ativo`, `Sessão Rodando`, `Offline Ready`).
- **CardContent:**
  - Descrição técnica concisa do módulo.
  - Pílulas de recursos suportados (ex: `16:9 Canvas`, `Web Audio`, `CSV Import`, `Laser Virtual`).
  - Metadados de uso (ex: "3 apresentações cadastradas", "Último sorteio com 142 inscritos").
- **CardFooter (Barra de Ações Rápidas):**
  - **Ação Principal:** Botão `Abrir Painel` ou `Criar Nova Sessão`.
  - **Ações Secundárias:** Botões compactos com ícones para `Abrir Telão (Stage)` e `Visualizar QR Code`.

---

## 5. Redesign do Gerenciador de Apresentações (`DeckManager`)

O gerenciador de apresentações ganha uma interface profissional de controle de acervo:

### 5.1. Barra de Controle e Filtros

- Campo de busca instantânea com filtro por título de apresentação ou palestrante.
- Seletor de visualização: Grade de miniaturas (Cards) ou Tabela detalhada.
- Botão primário com destaque azul: `+ Nova Apresentação`.

### 5.2. Card de Apresentação

- **Miniatura Proporcional 16:9:** Exibição do primeiro slide estilizado em proporção exata, simulando o visual real do telão.
- **Informações do Deck:**
  - Título da palestra e nome do apresentador.
  - Contador de slides (`badge` compacto: "18 slides").
  - Data da última modificação com formatação relativa ("Editado há 2 horas").
- **Painel de Disparo de Sessão:**
  - Seletor para iniciar sessão em tempo real.
  - Quando a sessão está ativa:
    - Exibe o código da sessão em tipografia mono com destaque (`font-mono text-lg font-bold tracking-wider text-blue-400`).
    - Botões dedicados:
      - `Abrir Telão (Stage)`: Abre nova janela sem bordas pronta para arrastar para o projetor externo.
      - `Abrir Controle Remoto (Host)`: Exibe o QR Code e link para o orador abrir no smartphone.
      - `Copiar Link Público`: Copia a URL amigável resolvida para o público.
      - `Encerrar Sessão`: Botão destrutivo protegido por diálogo de confirmação Radix.

---

## 6. Redesign da Documentação Técnica (`DocsView`)

- **Navegação em Duas Colunas:**
  - Coluna esquerda fixa com índice de tópicos navegáveis (Arquitetura, Live Presentations, Live Raffle, Contingência de Rede, Backups).
  - Coluna direita com conteúdo em Markdown renderizado sob tipografia precisa (`prose prose-invert max-w-none`).
- **Blocos de Código com Realce de Sintaxe:** Blocos estilizados com botão de cópia com 1 clique e feedback tátil.
- **Callouts Semânticos:** Avisos de segurança e contingência destacados em bordas coloridas (`Note`, `Tip`, `Important`, `Warning`).
