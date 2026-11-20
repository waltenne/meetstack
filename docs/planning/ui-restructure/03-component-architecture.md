# 03 — Arquitetura de Componentes e Estrutura do Pacote `@meetstack/ui`

## 1. Organização do Pacote `@meetstack/ui`

O pacote `@meetstack/ui` (`packages/ui/src`) atua como a única fonte de verdade para componentes visuais, primitivas de interação e utilitários de estilo compartilhados entre todos os módulos (`apps/web`, `modules/presentations`, `modules/raffle`).

A árvore de diretórios do pacote é estruturada da seguinte forma:

```
packages/ui/src/
├── primitives/                 # Componentes puros baseados em Radix UI + Tailwind
│   ├── button.tsx              # Botão com variantes: default, secondary, outline, ghost, destructive
│   ├── card.tsx                # Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter
│   ├── badge.tsx               # Badge com variantes semânticas e cores de status
│   ├── dialog.tsx              # Modais acessíveis via @radix-ui/react-dialog
│   ├── dropdown-menu.tsx       # Menus de contexto via @radix-ui/react-dropdown-menu
│   ├── tabs.tsx                # Abas operacionais via @radix-ui/react-tabs
│   ├── sheet.tsx               # Gaveta lateral (Drawer/Sheet) para menus mobile
│   ├── tooltip.tsx             # Dicas de interface acessíveis via @radix-ui/react-tooltip
│   ├── input.tsx               # Campos de texto de alta densidade
│   ├── textarea.tsx            # Área de texto com auto-resize para notas e listas
│   ├── progress.tsx            # Barra de progresso para cronômetros e uploads
│   ├── separator.tsx           # Linhas divisórias semânticas de 1px
│   ├── popover.tsx             # Janelas flutuantes ancoradas
│   └── alert.tsx               # Banners informativos e de contingência
├── components/                 # Componentes especializados para eventos
│   ├── SessionQRCode.tsx       # Renderizador de QR Code dinâmico com proteção de credenciais
│   ├── StatusBadge.tsx         # Indicador de conectividade em tempo real com pulso LED
│   ├── CanvasScaler.tsx        # Viewport virtual 1600x900 com auto-scaling matemático
│   ├── RaffleStageTicker.tsx   # Ticker contínuo acelerado por hardware para telão
│   ├── ConfettiCanvas.tsx      # Partículas de celebração leves com guard de reduced-motion
│   ├── LaserPointerCanvas.tsx  # Apontador laser e holofote virtual sobreposto
│   └── AudioSynthesizer.ts     # Gerador de efeitos sonoros procedurais via Web Audio API
├── lib/
│   ├── utils.ts                # Utilitário `cn()` combinando clsx e tailwind-merge
│   └── sound-effects.ts        # Presets de áudio (countdown, tick, drumroll, fanfare)
└── index.ts                    # Barrel export limpo com suporte a tree-shaking
```

---

## 2. Especificação das Primitivas Radix UI

Todas as primitivas adotam o padrão oficial do **shadcn/ui**, estendendo os atributos HTML nativos correspondentes através de `React.forwardRef` e suportando composição com `asChild` (Radix Slot):

### 2.1. Button (`primitives/button.tsx`)

- **Variantes CVA (class-variance-authority):**
  - `default`: Fundo `#FAFAFA`, texto `#18181B`, hover suave.
  - `secondary`: Fundo `#27272A`, texto `#FAFAFA`, borda de 1px `#3F3F46`.
  - `outline`: Fundo transparente, borda de 1px `#27272A`, hover `#18181B`.
  - `ghost`: Sem borda, hover sutil com fundo `#18181B`.
  - `destructive`: Fundo vermelho escuro com texto claro, para ações irreversíveis.
  - `presentation`: Destaque azul (`#3B82F6`) para orquestração de slides.
  - `raffle`: Destaque violeta (`#8B5CF6`) para sorteios e revelações.
- **Tamanhos:**
  - `sm`: 32px de altura, padding horizontal 12px (tabelas e densidade alta).
  - `default`: 38px de altura, padding horizontal 16px (formulários gerais).
  - `lg`: 48px de altura, padding horizontal 24px (ações primárias).
  - `xl`: 64px de altura, padding horizontal 32px (**Controle Remoto do Orador** para acionamento confiável com polegar).

---

## 3. Especificação dos Componentes Especializados para Eventos

### 3.1. CanvasScaler (`components/CanvasScaler.tsx`)

Componente fundamental inspirado na arquitetura de projeção do `talkinloop`. Elimina deformações de slides em projetores heterogêneos mantendo um canvas virtual fixo de **1600x900**:

```typescript
export interface CanvasScalerProps {
  children: React.ReactNode;
  targetWidth?: number; // Default: 1600
  targetHeight?: number; // Default: 900
  className?: string;
}
```

- **Mecanismo:**
  1. Observa o redimensionamento da janela através de um `ResizeObserver` com debounce.
  2. Calcula `scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900)`.
  3. Aplica estilos inline acelerados por GPU:
     ```css
     position: absolute;
     left: 50%;
     top: 50%;
     width: 1600px;
     height: 900px;
     transform: translate(-50%, -50%) scale(${scale});
     transform-origin: center center;
     overflow: hidden;
     ```
  4. Garante que qualquer slide seja visualizado de forma idêntica em um MacBook Retina, em um projetor VGA de 1024x768 ou em um telão LED 4K.

### 3.2. SessionQRCode (`components/SessionQRCode.tsx`)

- **Resolução de URL Canônica:** Utiliza o `PublicUrlResolver` para montar a URL amigável (`/session/:code` ou `/raffle/join/:code`).
- **Prevenção de Vazamento de Credenciais:** Proibição estrita de inclusão de qualquer `hostToken` ou chave secreta na URL embutida no QR Code.
- **Aviso de Localhost:** Caso a aplicação detecte que a URL pública é `localhost` ou `127.0.0.1`, exibe um alerta visual claro com ícone de aviso indicando que aparelhos celulares na plateia não conseguirão acessar a rede local sem um túnel Cloudflare ou IP de LAN configurado.
- **Dimensionamento Adaptativo (talkinloop):**
  - No slide inicial e de encerramento: QR Code grande (240px) no centro/lateral com texto de chamada.
  - Durante o conteúdo: QR Code mini (80px) discreto no rodapé, permitindo que participantes retardatários entrem sem cobrir o texto da apresentação.

### 3.3. RaffleStageTicker (`components/RaffleStageTicker.tsx`)

- Componente de esteira contínua com os nomes de todos os inscritos.
- Em estado de espera: Deslocamento suave a 30px/s utilizando animação CSS pura `transform: translate3d(-50%, 0, 0)` com repetição infinita.
- Em estado de sorteio ativo: A velocidade acelera exponencialmente para 1200px/s simulando rotação veloz de roleta, desacelerando gradualmente até parar exatamente no vencedor selecionado criptograficamente.

### 3.4. AudioSynthesizer (`lib/sound-effects.ts`)

- Módulo isolado sem dependência de bibliotecas pesadas de áudio ou arquivos `.mp3`/`.wav` remotos.
- Instancia um `AudioContext` nativo do navegador sob demanda (obedecendo à política de autoplay do navegador ao primeiro clique do usuário).
- Sintetiza frequências com osciladores senoidais (`oscillator.type = 'sine'`), ruído branco para rufar de tambores e envelopes ADSR rápidos para garantir zero latência.

---

## 4. Arquitetura dos Layout Shells

A hierarquia de layouts garante isolamento total de rotas:

```mermaid
classDiagram
    class DashboardLayout {
        +HeaderWithHealthStatus
        +CollapsibleSidebar
        +ThemeToggle
        +Container
    }
    class StageLayout {
        +CanvasScaler16x9
        +ZeroChrome
        +BlackBackdrop
        +LaserOverlay
    }
    class RemoteLayout {
        +TimerHeader
        +NextSlidePreview
        +BigTouchControls
        +SpeakerNotes
    }
    class AudienceLayout {
        +LightweightHeader
        +InteractiveFeedback
        +OfflineBanner
    }
```

- Cada layout exporta seu próprio wrapper de contexto e regras de viewport:
  - `StageLayout`: Adiciona classe `overflow-hidden select-none bg-[#09090B] cursor-none` (oculta cursor do mouse após 3 segundos de inatividade).
  - `RemoteLayout`: Desabilita gestos nativos de swipe (`touch-action: manipulation`) para evitar navegação acidental do histórico do Safari/Chrome.
  - `AudienceLayout`: Limita largura a `max-w-md mx-auto` com padding ergonômico para telas de 360px a 430px.
