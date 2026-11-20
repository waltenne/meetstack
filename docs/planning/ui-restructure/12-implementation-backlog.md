# 12 — Backlog Atômico de Implementação (Tarefas Detalhadas e Critérios de Aceite)

## 1. Visão Geral do Backlog

Este backlog atômico traduz as 11 fases de migração em tarefas de engenharia granulares e auto-contidas. Cada tarefa possui dependências declaradas, estimativa de complexidade e critérios objetivos de aceitação para validação de conclusão.

---

## 2. Tabela de Tarefas Atômicas

| ID da Tarefa   | Fase | Título da Tarefa                                                   | Prioridade | Complexidade | Dependências           |
| :------------- | :--- | :----------------------------------------------------------------- | :--------- | :----------- | :--------------------- |
| **TSK-UI-001** | 1    | Configuração de Tokens CSS e Tailwind Neutral Dark                 | P0         | S            | Nenhuma                |
| **TSK-UI-002** | 1    | Empacotamento Local da Fonte Inter e Tabular Nums                  | P0         | S            | TSK-UI-001             |
| **TSK-UI-003** | 2    | Primitiva `Button` com Variantes e Tamanho XL                      | P0         | S            | TSK-UI-001             |
| **TSK-UI-004** | 2    | Primitivas `Card`, `Badge` e `Separator`                           | P0         | S            | TSK-UI-001             |
| **TSK-UI-005** | 2    | Primitivas `Dialog`, `DropdownMenu` e `Popover`                    | P0         | M            | TSK-UI-003             |
| **TSK-UI-006** | 2    | Primitivas `Tabs`, `Sheet` e `Tooltip`                             | P0         | M            | TSK-UI-003             |
| **TSK-UI-007** | 2    | Primitivas de Formulário: `Input`, `Textarea`, `Progress`          | P0         | S            | TSK-UI-001             |
| **TSK-UI-008** | 3    | Componente `CanvasScaler` (1600x900 Virtual Viewport)              | P0         | M            | TSK-UI-001             |
| **TSK-UI-009** | 3    | Componente `SessionQRCode` com Resolução e Aviso Localhost         | P0         | M            | TSK-UI-004             |
| **TSK-UI-010** | 3    | Componente `StatusBadge` com Pulso de Latência e Estados           | P0         | S            | TSK-UI-004             |
| **TSK-UI-011** | 3    | Módulo de Síntese Sonora `AudioSynthesizer` (Web Audio API)        | P0         | M            | Nenhuma                |
| **TSK-UI-012** | 4    | Shell `DashboardLayout` com Suporte a Gaveta Móvel                 | P0         | M            | TSK-UI-006             |
| **TSK-UI-013** | 4    | Shell `StageLayout` com Canvas 16:9 e Ocultação de Cursor          | P0         | M            | TSK-UI-008             |
| **TSK-UI-014** | 4    | Shell `AudienceLayout` Otimizado para Mobile Web                   | P0         | S            | TSK-UI-004             |
| **TSK-UI-015** | 4    | Shell `RemoteLayout` com Ergonomia de Uma Mão                      | P0         | M            | TSK-UI-003             |
| **TSK-UI-016** | 5    | Header com Popover de Diagnóstico `/health` em Tempo Real          | P0         | M            | TSK-UI-010, TSK-UI-012 |
| **TSK-UI-017** | 5    | Barra Lateral Retrátil com Atalho `Cmd+B`                          | P1         | S            | TSK-UI-012             |
| **TSK-UI-018** | 5    | Redesign do `CatalogView` com Cards de Alta Densidade              | P1         | M            | TSK-UI-004, TSK-UI-012 |
| **TSK-UI-019** | 5    | Redesign do `DeckManager` com Miniaturas e Ações Rápidas           | P0         | L            | TSK-UI-004, TSK-UI-009 |
| **TSK-UI-020** | 5    | Redesign do `DocsView` com Tipografia Acentuada e Callouts         | P2         | S            | TSK-UI-004             |
| **TSK-UI-021** | 6    | `StageView`: Integração do `CanvasScaler` e Fundo Escuro           | P0         | M            | TSK-UI-008, TSK-UI-013 |
| **TSK-UI-022** | 6    | `DynamicSessionQRCode`: Alternância Capa (240px) / Conteúdo (80px) | P1         | S            | TSK-UI-009, TSK-UI-021 |
| **TSK-UI-023** | 6    | Canvas de Partículas de Reação com Batching a 60 FPS               | P1         | L            | TSK-UI-021             |
| **TSK-UI-024** | 6    | Camada de Apontador Laser e Holofote Virtual via WebSocket         | P1         | M            | TSK-UI-021             |
| **TSK-UI-025** | 7    | `RemoteControlView`: Botão Próximo de 80px e Vibração Tátil        | P0         | M            | TSK-UI-015             |
| **TSK-UI-026** | 7    | `RemoteControlView`: Teleprompter com Notas e Cronômetro           | P0         | M            | TSK-UI-025             |
| **TSK-UI-027** | 7    | `AudienceView`: Barra de Reações Agregadas (Throttling 300ms)      | P0         | S            | TSK-UI-014             |
| **TSK-UI-028** | 8    | `LocalRafflePanel`: Importação de CSV via PapaParse                | P0         | M            | TSK-UI-005, TSK-UI-007 |
| **TSK-UI-029** | 8    | `LocalRafflePanel`: Colagem Manual e Faixa Numérica (1..N)         | P0         | S            | TSK-UI-028             |
| **TSK-UI-030** | 8    | Motor de Deduplicação e Salvamento Automático em LocalStorage      | P0         | M            | TSK-UI-029             |
| **TSK-UI-031** | 9    | `RaffleStageTicker`: Esteira Contínua Acelerada por GPU            | P0         | L            | TSK-UI-013             |
| **TSK-UI-032** | 9    | Integração de Áudio Procedural no Sorteio do Telão                 | P0         | M            | TSK-UI-011, TSK-UI-031 |
| **TSK-UI-033** | 9    | Modal do Vencedor com Confetes e Suporte a Reduced-Motion          | P0         | M            | TSK-UI-005, TSK-UI-031 |
| **TSK-UI-034** | 10   | Sincronização Local Multi-Janela via `BroadcastChannel`            | P1         | L            | TSK-UI-021, TSK-UI-025 |
| **TSK-UI-035** | 11   | Suíte de Validação E2E (14 Cenários) e Auditoria axe-core          | P0         | L            | Todas as anteriores    |
| **TSK-UI-036** | 6    | `SlideMarkdownRenderer`: Parser Tipográfico Semântico e AST        | P0         | M            | TSK-UI-021             |
| **TSK-UI-037** | 7    | `TouchpadBounds`: Moldura 16:9 e Miniatura Wireframe no Remoto     | P0         | M            | TSK-UI-025             |
| **TSK-UI-038** | 4    | Casca Mobile-First Centralizada para `AudienceLayout` no Desktop   | P1         | S            | TSK-UI-014             |

---

## 3. Especificação Detalhada de Tarefas Críticas (Amostra Operacional)

### TSK-UI-008: Componente `CanvasScaler` (1600x900 Virtual Viewport)

- **Descrição:** Implementar um componente React no pacote `@meetstack/ui` que encapsula o slide em uma resolução virtual fixa de 1600x900 e aplica `transform: scale(min(scaleX, scaleY))` centralizado.
- **Critérios de Aceite:**
  1. Mantém proporção 16:9 exata sem distorção em resoluções de 1024x768, 1280x800, 1920x1080 e 3840x2160.
  2. Adiciona letterboxing preto `#09090B` nas sobras de tela sem barra de rolagem visível.
  3. Atualiza dinamicamente no redimensionamento da janela usando `ResizeObserver` com debounce de 50ms.

### TSK-UI-028: `LocalRafflePanel` — Importação de CSV via PapaParse

- **Descrição:** Criar uma aba dedicada no painel do organizador de sorteio permitindo o upload de arquivos `.csv` (Sympla, Eventbrite ou planilha manual).
- **Critérios de Aceite:**
  1. Permite arrastar ou selecionar arquivo `.csv` e faz parsing no cliente via `papaparse` sem envio para servidor.
  2. Detecta automaticamente ou permite ao usuário selecionar qual coluna contém o "Nome" dos participantes.
  3. Carrega 1.000 linhas em menos de 500 milissegundos e exibe contagem total de participantes elegíveis.

### TSK-UI-031: `RaffleStageTicker` — Esteira Contínua Acelerada por GPU

- **Descrição:** Desenvolver o componente de ticker rolante contínuo no telão do sorteio, garantindo transparência visual e alta tensão dramática.
- **Critérios de Aceite:**
  1. Em repouso, desliza suavemente em loop contínuo a 60 FPS sem trepidação de texto.
  2. Ao disparar o sorteio, acelera em curva cúbica e depois desacelera até parar exatamente no vencedor selecionado.
  3. Respeita `prefers-reduced-motion`, substituindo o movimento rápido por exibição paginada estática.

### TSK-UI-034: Sincronização Local Multi-Janela via `BroadcastChannel`

- **Descrição:** Implementar canal de comunicação local direto entre a aba de controle do orador e a aba do telão quando abertas no mesmo navegador.
- **Critérios de Aceite:**
  1. Comandos de avançar/voltar slide são refletidos no telão em menos de 10ms sem trafegar pelo servidor Socket.IO.
  2. O funcionamento permanece inalterado mesmo se o cabo de rede for fisicamente desconectado ou o Wi-Fi desligado.

### TSK-UI-036: `SlideMarkdownRenderer` — Parser Tipográfico Semântico com Suporte a Fragments

- **Descrição:** Desenvolver o componente de renderização tipográfica para slides, substituindo a interpolação de texto bruto (`whitespace-pre-wrap`) por elementos semânticos HTML com estilização shadcn/ui.
- **Critérios de Aceite:**
  1. Converte cabeçalhos `#`, `##`, `###` em elementos com tamanhos tipográficos hierarquizados e limpos, eliminando caracteres literais `#` da tela.
  2. Suporta sintaxe inline de negrito (`**bold**`), código (`inline code`) e marcadores de lista com espaçamento balanceado.
  3. Integração com classes e atributos `[data-frag]` para revelação progressiva passo a passo (`stepIndex`).

### TSK-UI-037: `TouchpadBounds` — Moldura 16:9 e Miniatura Wireframe no Remoto

- **Descrição:** Envolver a superfície interativa do touchpad do orador em um container de aspect-ratio 16:9 estrito com moldura visual e miniatura sutil do slide ativo.
- **Critérios de Aceite:**
  1. O container mantém proporção 16:9 exata e nunca se expande como um abismo preto sem limites no desktop ou em smartphones grandes.
  2. Apresenta feedback visual de mira e mapeia coordenadas de toque normalizadas `(0..1, 0..1)` com precisão pixel-perfect.

### TSK-UI-038: Casca Mobile-First Centralizada para `AudienceLayout` no Desktop

- **Descrição:** Adicionar casca responsiva (`max-w-md mx-auto`) ao layout da plateia quando renderizado em viewports largas (notebooks e monitores).
- **Critérios de Aceite:**
  1. Em telas desktop (`sm:` ou superior), a interface é centralizada em uma moldura com borda sutil `#27272A` e sombra, simulando a ergonomia mobile.
  2. Em smartphones, preenche 100% da largura útil sem margens desnecessárias.
