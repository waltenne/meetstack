# 09 — Roteiro de Migração Incremental em 11 Fases (Zero Regressão)

## 1. Princípios de Execução da Migração

A reformulação de UI/UX do MeetStack Event OS é planejada como uma **migração estritamente incremental**. O repositório e os serviços em produção não podem ser interrompidos ou colocados em estado intermediário quebrado. A qualquer momento entre as fases, o sistema deve compilar perfeitamente (`pnpm build`), passar na tipagem TypeScript estrita (`pnpm typecheck`), obedecer às regras do linter (`pnpm lint`) e manter todos os fluxos de ponta a ponta funcionais.

---

## 2. As 11 Fases de Implementação

```mermaid
gantt
    title Cronograma de Implementação em 11 Fases
    dateFormat  X
    axisFormat  Fase %s
    section Fundação
    Fase 1: Configuração Base & Tokens       :f1, 0, 1
    Fase 2: Primitivas shadcn/ui             :f2, after f1, 1d
    Fase 3: Componentes Especializados       :f3, after f2, 1d
    section Estrutura
    Fase 4: Shells de Layouts                :f4, after f3, 1d
    Fase 5: Dashboard & Gestão               :f5, after f4, 1d
    section Apresentações
    Fase 6: Presentations Telão 1600x900     :f6, after f5, 1d
    Fase 7: Presentations Remote & Audience  :f7, after f6, 1d
    section Sorteio
    Fase 8: Raffle Painel Local/CSV          :f8, after f7, 1d
    Fase 9: Raffle Telão, Ticker & Som       :f9, after f8, 1d
    section Resiliência & QA
    Fase 10: Sincronização BroadcastChannel  :f10, after f9, 1d
    Fase 11: Validação E2E & Auditoria Final :f11, after f10, 1d
```

### Fase 1: Configuração Base, Tokens e Tipografia

- **Objetivo:** Estabelecer a infraestrutura de estilos sem alterar nenhum componente existente.
- **Entregas:**
  - Configuração do Tailwind CSS com a paleta **Neutral Dark** e acentos Blue/Violet.
  - Declaração das variáveis CSS em `@meetstack/ui/src/styles/globals.css`.
  - Instalação e empacotamento local da fonte **Inter** com suporte a `tabular-nums`.
- **Dependências:** Nenhuma.
- **Critério de Saída:** Build do `@meetstack/ui` e `apps/web` sem erros.

### Fase 2: Biblioteca de Primitivas Radix UI (`@meetstack/ui`)

- **Objetivo:** Implementar as primitivas puras shadcn/ui no pacote compartilhado.
- **Entregas:**
  - `Button` (com variantes CVA e tamanhos `sm` a `xl`).
  - `Card`, `Badge`, `Dialog`, `DropdownMenu`, `Tabs`, `Sheet`, `Tooltip`, `Input`, `Textarea`, `Progress`, `Separator`, `Popover`.
- **Dependências:** Fase 1.
- **Critério de Saída:** Suíte de testes unitários de renderização das primitivas passando.

### Fase 3: Componentes Especializados de Evento

- **Objetivo:** Criar os componentes ricos reutilizáveis para eventos no `@meetstack/ui`.
- **Entregas:**
  - `CanvasScaler` (matemática de escala 1600x900 para telão).
  - `SessionQRCode` (com resolução pública e aviso de localhost).
  - `StatusBadge` (indicador pulsante de latência).
  - `AudioSynthesizer` (Web Audio API procedural isolada).
- **Dependências:** Fase 2.
- **Critério de Saída:** Testes isolados de escala e síntese de áudio sem dependência de assets remotos.

### Fase 4: Desacoplamento dos 4 Shells de Layout

- **Objetivo:** Isolar as cascas visuais no `apps/web` para garantir separação de contextos.
- **Entregas:**
  - `DashboardLayout` (para rotas administrativas).
  - `StageLayout` (para rotas de telão puro).
  - `AudienceLayout` (para rotas mobile públicas).
  - `RemoteLayout` (para rotas de controle do orador).
- **Dependências:** Fase 3.
- **Critério de Saída:** Rotas mapeadas no React Router sem vazamento de cabeçalhos ou barras laterais nas telas públicas.

### Fase 5: Dashboard, Catálogo e Gestão de Apresentações

- **Objetivo:** Reformular o painel do organizador.
- **Entregas:**
  - Novo Header com popover de diagnóstico `/health`.
  - Barra lateral retrátil com atalho `Cmd+B`.
  - `CatalogView` com visualização de cards de alta densidade.
  - `DeckManager` com miniaturas 16:9 e ações rápidas de sessão.
- **Dependências:** Fase 4.
- **Critério de Saída:** Fluxos de criação e navegação de decks operando com as novas interfaces.

### Fase 6: Live Presentations — Telão do Palco (`StageView`)

- **Objetivo:** Modernizar a exibição dos slides para projetores.
- **Entregas:**
  - Integração do `CanvasScaler` (1600x900 travado).
  - `DynamicSessionQRCode` adaptativo (grande na capa, discreto no conteúdo).
  - Canvas de partículas de reação com batching a cada 100ms.
  - Camada de apontador laser e holofote virtual.
- **Dependências:** Fase 5.
- **Critério de Saída:** Telão projetando em proporção perfeita em qualquer resolução de janela.

### Fase 7: Live Presentations — Controle Remoto e Tela da Plateia

- **Objetivo:** Reformular a experiência do orador no celular e da plateia.
- **Entregas:**
  - `RemoteControlView` com ergonomia de uma mão, botão de avanço gigante (80px), feedback vibratório (`navigator.vibrate`) e teleprompter.
  - Cronômetro inteligente com alertas visuais por cor.
  - `AudienceView` com barra de reações agregadas (throttling de 300ms) e envio de perguntas.
- **Dependências:** Fase 6.
- **Critério de Saída:** Passagem de slides pelo smartphone com vibração física e notas legíveis.

### Fase 8: Live Raffle — Painel Híbrido (`LocalRafflePanel`)

- **Objetivo:** Adicionar os modos de contingência do `123123123123123` ao organizador do sorteio.
- **Entregas:**
  - Abas "Online (QR Code)" e "Local / Manual".
  - Importação de CSV via `papaparse` direto no navegador.
  - Colagem de texto de lista bruta de nomes.
  - Faixa numérica sequencial (1 a N).
  - Sanitização de duplicatas e persistência automática em `localStorage`.
- **Dependências:** Fase 5.
- **Critério de Saída:** Criação e execução de sorteio com 1.000 nomes colados em menos de 1 segundo sem usar internet.

### Fase 9: Live Raffle — Telão de Alta Tensão, Ticker e Efeitos Sonoros

- **Objetivo:** Transformar o telão de sorteio em um show de engajamento.
- **Entregas:**
  - `RaffleStageTicker` contínuo com aceleração e desaceleração física.
  - Síntese de áudio procedural (`playCountdownTick`, `playDrumRoll`, `playFanfare`).
  - Efeito comemorativo de confetes com guard de `prefers-reduced-motion`.
- **Dependências:** Fase 8.
- **Critério de Saída:** Execução do sorteio completo com tensão visual, áudio sincronizado e revelação triunfal do ganhador.

### Fase 10: Sincronização Local e Resiliência de Conexão

- **Objetivo:** Garantir redundância máxima em caso de perda de rede.
- **Entregas:**
  - Integração do `BroadcastChannel` para comunicação direta entre janelas no mesmo computador.
  - Máquina de estados de reconexão do Socket.IO com retry exponencial.
  - Snapshot de contingência em `localStorage` para recuperação após reload.
- **Dependências:** Fases 7 e 9.
- **Critério de Saída:** Desconexão física do cabo de rede durante a apresentação e sorteio sem interrupção da passagem de slides ou perda da lista.

### Fase 11: Validação de Qualidade, E2E e Polimento Final

- **Objetivo:** Garantia de conformidade com todos os critérios de aceitação.
- **Entregas:**
  - Execução e validação de 100% dos testes Playwright E2E.
  - Auditoria de acessibilidade automatizada (axe-core) comprovando conformidade WCAG 2.2 AA.
  - Auditoria de bundle size e tree-shaking do Vite.
  - Geração das imagens Docker finais e teste em contêineres reais.
- **Dependências:** Fase 10.
- **Critério de Saída:** Zero regressões funcionais, testes verdes, documentação completa e aprovação para produção.
