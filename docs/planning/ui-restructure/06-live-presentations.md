# 06 — Especificação do Live Presentations: Projeção 1600x900, Teleprompter e Sincronização Local

## 1. Visão Geral e Arquitetura de Apresentação

O módulo **Live Presentations** é reformulado para oferecer estabilidade e sofisticação visual comparável às melhores ferramentas de conferência técnica internacionais. Ele aborda os três maiores problemas de palestrantes: deformação visual em projetores descalibrados, latência no controle remoto e perda de sincronismo durante flutuações de rede.

As especificações técnicas a seguir incorporam os princípios e mecanismos comprovados no projeto de referência `talkinloop` (`Deck.tsx`, `Remote.tsx`, `Live.tsx`, `Chrome.tsx`, `QrCode.tsx`).

---

## 2. Telão do Palco (`StageView`) com Auto-Scale Matemático

O telão é projetado para operar sem distrações: sem menus, sem botões de controle, sem barra de rolagem e sem cursores de mouse visíveis (`cursor: none` após inatividade).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [ CANVAS VIRTUAL FIXO: 1600 x 900 px ]                         (Escalado perfeitamente)│
│                                                                                        │
│   # Arquitetura de Sistemas Híbridos em Tempo Real                                     │
│                                                                                        │
│   • Processamento local-first com failover assíncrono                                  │
│   • Sincronização multi-janela via BroadcastChannel nativo                             │
│   • Telemetria e batching de eventos sob alta concorrência                             │
│                                                                                        │
│                                                     ┌───────────────────────────────┐  │
│                                                     │ [QR Code 80px] Participe      │  │
│                                                     │ meetstack.live/session/abc    │  │
│                                                     └───────────────────────────────┘  │
│  [ Slide 04 / 22 ]                                            [ ❤️ 14  👏 32  🔥 8 ]   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1. O Algoritmo de Canvas Fixo 1600x900 (`CanvasScaler`)

Em vez de utilizar propriedades CSS flexíveis baseadas na altura física do monitor (`100vh`), o telão renderiza internamente um container rígido de `1600px` por `900px`. O componente `CanvasScaler` calcula dinamicamente o fator de escala ideal e aplica aceleração de hardware:

```typescript
// Implementação inspirada em talkinloop
const scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
const style: React.CSSProperties = {
  position: "absolute",
  left: "50%",
  top: "50%",
  width: "1600px",
  height: "900px",
  transform: `translate(-50%, -50%) scale(${scale})`,
  transformOrigin: "center center",
  overflow: "hidden",
  backgroundColor: "#09090B",
};
```

- **Vantagem Absoluta:** O orador cria os slides sabendo exatamente como as fontes, quebras de linha e gráficos se comportarão. Se o projetor for 4:3 (ex: 1024x768), o sistema adiciona letterboxing preto neutro superior/inferior sem achatar nem cortar o conteúdo.

### 2.2. QR Code Dinâmico Adaptativo (`DynamicSessionQRCode`)

Inspirado na lógica de `QrCode.tsx` do `talkinloop`:

- **Slides de Capa e Encerramento:** O QR Code é exibido em tamanho grande (240x240px) com chamada explícita para o público escanear e participar da sessão.
- **Slides de Conteúdo Intermediário:** O QR Code se miniaturiza automaticamente para 80x80px no canto inferior direito, permanecendo legível para quem sentou tarde sem cobrir código ou diagramas.

### 2.3. Partículas de Reação em Canvas com Batching a 60fps

- Quando a plateia envia reações em massa (corações, palmas, fogo), o telão não renderiza elementos no DOM do React.
- Os eventos de reação recebidos via WebSocket são enfileirados em um buffer e consumidos em lotes a cada `100ms` via `requestAnimationFrame` em um elemento `<canvas>` transparente sobreposto ao slide.
- As partículas flutuam suavemente do canto inferior direito em direção ao topo e desaparecem com fade out progressivo, consumindo menos de 2% da CPU do notebook do palco.

### 2.4. Apontador Laser e Holofote Virtual

- Quando o orador arrasta o dedo no controle remoto, o telão renderiza um ponto laser vermelho brilhante com rastro luminoso suave na posição exata `(x, y)` normalizada (0 a 1).
- Suporte a modo "Spotlight" (Holofote): escurece 70% do slide e ilumina apenas a região circular em volta do ponteiro do apresentador.

### 2.5. Renderização Tipográfica Semântica com Markdown Parser (`SlideMarkdownRenderer`)

- Em vez de renderizar texto bruto com `whitespace-pre-wrap` (o que provocava a exibição de símbolos como `#`, `###` e `- **` diretamente no telão e na tela do público), a nova arquitetura introduz um renderizador semântico tipográfico:
  - Cabeçalhos (`#`, `##`, `###`) mapeados para tipografia monumental com Inter Display (`text-6xl`, `text-4xl`, `text-2xl font-bold tracking-tight text-white`).
  - Listas com marcadores convertidas em bullets discretos estilizados (`•`) ou pills enumeradas com microtransição de opacidade baseada no fragment step (`data-frag`).
  - Blocos de código em monospace (`JetBrains Mono` / `font-mono`) com fundo neutro `#18181B` e borda sutil `#27272A`.
  - Destaques em negrito (`**texto**`) com cor de acento semântico (azul `#3B82F6` para apresentações e violeta `#8B5CF6` para sorteios).

---

## 3. Controle Remoto do Orador (`RemoteControlView`)

O controle remoto foi concebido para uso com uma só mão em smartphones modernos (iOS e Android), priorizando ergonomia, feedback tátil e previsibilidade.

```
┌───────────────────────────────────────┐
│ ⏱ 14:20  [Restante: 15:40]   [ 🟢 LAN ]│
├───────────────────────────────────────┤
│ SLIDE 04 / 22                         │
│ "Arquitetura de Sistemas Híbridos..." │
├───────────────────────────────────────┤
│ [ NOTAS DO ORADOR (TELEPROMPTER) ]    │
│ "Enfatizar que o broadcast local      │
│ garante que mesmo se o roteador cair, │
│ os slides continuam passando..."      │
├───────────────────────────────────────┤
│ [ TOUCHPAD 16:9 COM MINIATURA WIREFRAME]
│  ┌─────────────────────────────────┐  │
│  │     (Área delimitada de laser)  │  │
│  │      Slide 04 - Visual Preview  │  │
│  └─────────────────────────────────┘  │
├───────────────────────────────────────┤
│ PRÓXIMO SLIDE:                        │
│ [ Miniatura 16:9 do Slide 05 ]        │
├───────────────────────────────────────┤
│                                       │
│   ┌───────────────┐ ┌───────────────┐ │
│   │   ◀ ANTERIOR  │ │   PRÓXIMO ▶   │ │
│   │    (48px)     │ │    (80px)     │ │
│   └───────────────┘ └───────────────┘ │
│                                       │
│   [ 🔴 ATIVAR APONTADOR LASER ]       │
└───────────────────────────────────────┘
```

### 3.1. Ergonomia Tátil e Prevenção de Falhas

- **Botão "Próximo Slide" Superdimensionado:** Altura mínima de 80px posicionado na zona confortável de alcance do polegar direito.
- **Feedback Háptico Imediato:** Cada comando de transição dispara uma vibração mecânica de 40ms via `navigator.vibrate(40)`, dando certeza física ao orador de que o comando foi emitido sem que ele precise olhar para o celular.
- **Trava contra Gestos Acidentais:** `touch-action: manipulation` e cancelamento de `pull-to-refresh` para evitar recarregar o navegador sem querer.

### 3.2. Teleprompter Integrado com Ajuste Dinâmico

- Exibição em tempo real das **Notas do Orador** cadastradas para o slide atual.
- Controles de tamanho de fonte `[A-]` e `[A+]` no cabeçalho do teleprompter para garantir legibilidade mesmo a 1 metro de distância sob iluminação forte de palco.

### 3.3. Cronômetro Inteligente com Avisos de Cor

- **Tempo Decorrido e Tempo Restante:** Baseado na duração planejada da palestra (ex: 30 minutos).
- Se o tempo restante for menor que 5 minutos: o contador passa para amarelo (`#F59E0B`).
- Se o tempo restante for menor que 2 minutos: o contador pulsa em vermelho (`#E11D48`) e o celular vibra duas vezes de forma discreta para avisar o orador.

### 3.4. Touchpad 16:9 Delimitado com Wireframe em Escala

- Em vez de um espaço preto aberto e infinito (que provocava desorientação espacial do orador no desktop ou em celulares grandes), o touchpad é rigorosamente delimitado em uma proporção 16:9 (`aspect-video`) com borda sutil `#27272A` e canto arredondado.
- Exibe o wireframe semitransparente (`opacity-25`) dos elementos principais do slide ativo, permitindo que o orador saiba exatamente onde está apontando antes de tocar a tela.

---

## 4. Sincronização Multi-Janela via `BroadcastChannel`

Um dos maiores diferenciais técnicos do MeetStack para apresentações em palco é a coexistência harmoniosa entre WebSocket remoto e `BroadcastChannel` local:

```mermaid
flowchart LR
    subgraph HostLaptop ["Notebook do Orador (Mesmo Computador)"]
        RemoteTab[Aba do Orador / Host]
        StageTab[Aba do Telão / Projetor]
        BC[BroadcastChannel: 'meetstack_presentations']

        RemoteTab <-->|Latência < 1ms / Zero Wi-Fi| BC
        BC <-->|Sincronia Instantânea| StageTab
    end

    subgraph MobileNetwork ["Rede Externa / Dispositivos Remotos"]
        MobileRemote[Celular do Orador]
        AudienceMobile[Celulares da Plateia]
        Server[Servidor Socket.IO / Fastify]

        MobileRemote <-->|Socket.IO| Server
        Server <-->|Socket.IO| StageTab
        AudienceMobile -->|Reações| Server
    end
```

- **Cenário de Apresentação em Computador Único:** Quando o orador conecta seu notebook ao projetor em modo "Estender Monitores" e abre o telão no projetor e o controle no monitor do laptop:
  - As abas comunicam-se via `new BroadcastChannel('meetstack_presentations_${deckId}')`.
  - **Latência Zero (< 1ms):** A passagem de slide é instantânea.
  - **Imunidade Total a Quedas de Rede:** Mesmo que o cabo de rede seja desconectado e o Wi-Fi desligado, o orador continua controlando a apresentação normalmente sem falhas.

---

## 5. Tela do Participante na Plateia (`AudienceView`)

- **Espelhamento em Baixa Resolução:** A plateia visualiza o título e pontos principais do slide atual em seu próprio smartphone (ideal para quem está sentado no fundo de auditórios compridos).
- **Barra de Interatividade com Throttling (300ms):**
  - Emojis interativos: ❤️ (Adorei), 👏 (Palmas), 🔥 (Incrível), 💡 (Ideia), ❓ (Dúvida).
  - O botão registra localmente as pressões e envia pulsos agregados a cada 300ms, impedindo o bloqueio do servidor por spam de cliques.
- **Aba de Perguntas (Q&A):** Envio de perguntas curtas que podem ser moderadas pelo orador em seu painel.
