# 01 — Auditoria Completa da Interface Atual e Diagnóstico em Ambientes Reais

## 1. Inventário de Componentes e Telas Existentes

A auditoria cobriu o código em `apps/web/src` e nos módulos de negócio em `modules/`:

| Componente / Tela       | Localização                                      | Propósito Atual                  | Estado / Débito Técnico Identificado                                                                                                                 |
| :---------------------- | :----------------------------------------------- | :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App.tsx / AppRoutes** | `apps/web/src/App.tsx`                           | Roteamento principal             | Mistura roteamento de páginas com regras de autenticação e fallback agressivo de rotas.                                                              |
| **DashboardLayout**     | `apps/web/src/layouts/DashboardLayout.tsx`       | Shell do painel administrativo   | Acoplamento de header com polling de `/health`; comportamento mobile dependente de breakpoint arbitrário.                                            |
| **CatalogView**         | `apps/web/src/views/CatalogView.tsx`             | Catálogo de módulos              | Lista cartões de ferramentas com ações e badges; tipografia inconsistente com o padrão de alta densidade.                                            |
| **DocsView**            | `apps/web/src/views/DocsView.tsx`                | Documentação técnica             | Exibe guias e arquitetura; formatação de código e tabelas sem tokens semânticos unificados.                                                          |
| **DeckManager**         | `apps/web/src/views/DeckManager.tsx`             | Gerenciador de apresentações     | Criação e listagem de decks; botões de ação com contrastes variados; modais nativos ou rudimentares.                                                 |
| **PresentationShell**   | `modules/presentations/ui/PresentationShell.tsx` | Shell do módulo de apresentações | Responsável por renderizar Host, Stage, Remote ou Audience baseado em props ou sub-rotas.                                                            |
| **StageView**           | `modules/presentations/ui/StageView.tsx`         | Visualização do telão de slides  | Uso de CSS viewport (`vh`/`vw`) sem cálculo de aspect-ratio travado; distorção em projetores 4:3 e 16:10.                                            |
| **RemoteControlView**   | `modules/presentations/ui/RemoteControlView.tsx` | Controle remoto do orador        | Botões com alvos táteis subdimensionados em telas pequenas; ausência de vibração tátil e teleprompter.                                               |
| **AudienceView**        | `modules/presentations/ui/AudienceView.tsx`      | Tela do participante mobile      | Botões de reação com flood descontrolado via websocket; sem feedback de latência ou reconexão.                                                       |
| **RaffleHostView**      | `modules/raffle/ui/RaffleHostView.tsx`           | Painel do organizador do sorteio | Depende exclusivamente de participantes online; sem suporte a importação de CSV, colagem ou números.                                                 |
| **RaffleStageView**     | `modules/raffle/ui/RaffleStageView.tsx`          | Telão público do sorteio         | Animação rudimentar de revelação; ausência de ticker contínuo de nomes e ausência de efeitos sonoros.                                                |
| **RaffleJoinView**      | `modules/raffle/ui/RaffleJoinView.tsx`           | Formulário de entrada mobile     | Bloqueado se a rede do local falhar; sem persistência local do bilhete sorteado.                                                                     |
| **@meetstack/ui**       | `packages/ui/src`                                | Biblioteca compartilhada         | Já possui botões, badges, cards e diálogos básicos (ADR 015), mas faltam componentes avançados (Sheet, Tooltip, DropdownMenu, Ticker, CanvasScaler). |

---

## 2. Diagnóstico Técnico: Por que o Live Raffle Falha em Eventos Reais

Em eventos com 50 a 500 participantes técnicos (auditórios de empresas, conferências em hotéis ou meetups de comunidade), o módulo **Live Raffle** enfrentou três pontos de falha severos:

```
[Participante no Celular]
         │ (Escaneia QR Code)
         ▼
[Rede Wi-Fi / 4G Saturada] ───❌ Falha de DNS / Timeout HTTP
         ▼
[Tela de Cadastro Travada] ───❌ Participante de fora do sorteio
         ▼
[Organizador no Palco Pressionado] ───❌ Não consegue adicionar quem não tem internet
```

### 2.1. Dependência Exclusiva do Fluxo Online por QR Code

- **Sintoma:** O organizador projeta o QR Code na tela. O Wi-Fi do evento está congestionado e as antenas 4G dentro do auditório têm blindagem de concreto. Apenas 15% das pessoas conseguem abrir a página e registrar o nome. O restante é excluído, gerando descontentamento generalizado.
- **Causa Raiz:** O MeetStack atual não previa modos de contingência off-line ou híbridos.
- **Solução (Inspirada no projeto `123123123123123`):**
  1. **Aba Local / Manual (LocalRafflePanel):** O organizador pode colar uma lista de nomes diretamente (um por linha), fazer upload de arquivo CSV exportado do Sympla, Eventbrite ou Google Sheets (processado com `papaparse` direto no navegador do host), ou acionar um sorteio por faixa numérica sequencial (ex: números dos crachás de 1 a 250).
  2. **Deduplicação Inteligente:** Sanitização de entradas duplicadas por normalização de texto e algoritmo de similaridade Dice / Levenshtein para evitar inscrições repetidas.
  3. **Preservação de Histórico Local:** Armazenamento das rodadas em `localStorage` com timestamp, prevenindo que um fechamento acidental de aba perca a lista e os ganhadores já anunciados.

### 2.2. Ausência de Ticker Dinâmico no Telão

- **Sintoma:** Enquanto o sorteio não começa, o telão exibe apenas uma tela estática ou contagem vazia, sem dinamismo visual.
- **Causa Raiz:** Falta de um componente de carrossel contínuo (ticker) que mostre os nomes cadastrados circulando em alta velocidade, o que gera confiança de que o nome da pessoa realmente está na roleta.
- **Solução (`RaffleStageTicker`):** Ticker animado via hardware acceleration (`transform: translate3d`) que projeta uma esteira contínua com os nomes dos participantes cadastrados, mudando para rotação frenética durante o acionamento do sorteio.

### 2.3. Silêncio e Falta de Tensão Sonora

- **Sintoma:** O sorteio roda em silêncio absoluto no telão, obrigando o mestre de cerimônias a fazer barulhos com a boca ou pedir aplausos forçados.
- **Causa Raiz:** Nenhuma integração com áudio. Tentar carregar arquivos de áudio `.mp3` de CDNs externas em eventos frequentemente resulta em erro 404 ou atraso de carregamento por restrições de rede.
- **Solução (`effects.ts` do `123123123123123`):** Síntese sonora pura via **Web Audio API** no navegador do palco, sem nenhum arquivo externo:
  - `playCountdownTick()`: Beep agudo em rampa exponencial para contagem regressiva.
  - `playRouletteTick()`: Cliques mecânicos oscilantes que diminuem a frequência conforme a roleta desacelera.
  - `playDrumRoll()`: Ruído branco modulado por oscilador senoidal simulando rufar de tambores.
  - `playFanfare()`: Arpejo triunfal em ondas dente-de-serra simulando metais de fanfarra no momento da revelação.

---

## 3. Diagnóstico Técnico: Por que o Live Presentations Falha em Eventos Reais

O módulo **Live Presentations** apresentou problemas durante projeções reais devido a pressupostos incorretos sobre o hardware dos auditórios e a topologia de rede:

```
[Projetor 1080p / 4:3] ─── Escala incorreta ───> Slide quebrado / Texto cortado
[Notebook do Orador]   ─── Wi-Fi desconecta ───> Remote não passa slide
[Público no Celular]   ─── 200 pessoas reagem ───> Socket.IO satura render da tela
```

### 3.1. Distorção de Aspect-Ratio e Quebra de Linhas no Telão

- **Sintoma:** O slide desenhado em um monitor 16:9 full HD fica com textos cortados ou sobrepostos quando conectado a um projetor com resolução 1024x768 (4:3), 1280x800 (16:10) ou 1366x768.
- **Causa Raiz:** O layout dependia de classes utilitárias CSS como `h-screen`, `w-screen` e `text-3xl`, que se ajustam proporcionalmente ao tamanho da janela física em vez de manter uma proporção matemática rígida.
- **Solução (Inspirada no projeto `talkinloop`):**
  - **Canvas Fixo de 1600x900:** O slide é sempre renderizado em um container com largura exata de 1600px e altura de 900px (`position: absolute`).
  - **Auto-Scale Matemático via CSS Transform:**
    ```typescript
    const scaleX = windowWidth / 1600;
    const scaleY = windowHeight / 900;
    const scale = Math.min(scaleX, scaleY);
    // Aplicado diretamente no container centralizado:
    // transform: `scale(${scale}) translate(-50%, -50%)`
    ```
  - Isso garante leiturabilidade pixel-perfect em qualquer projetor do planeta, preenchendo as bordas com letterboxing neutro (`#09090B`).

### 3.2. Saturação por Reações da Plateia (Burst Flooding)

- **Sintoma:** Quando 100 pessoas clicam repetidamente no emoji de coração e palmas, o cliente do telão e do orador congelam a renderização tentando renderizar 500 animações DOM simultâneas por segundo.
- **Causa Raiz:** Emissão individual de eventos via WebSocket sem estrangulamento (throttling) no cliente e sem agrupamento (batching) no telão.
- **Solução (`talkinloop` burst batching):**
  - O cliente mobile limita a emissão a no máximo 1 pulso a cada 300ms por participante.
  - O telão agrupa as reações recebidas em janelas de 100ms via `requestAnimationFrame` e renderiza partículas de emoji utilizando um canvas HTML5 único e leve, liberando o DOM da árvore React.

### 3.3. Queda de Conexão entre o Controle Remoto e o Palco

- **Sintoma:** O orador caminha pelo palco, o sinal do celular cai momentaneamente e o botão "Próximo Slide" para de responder. Ao reconectar, o orador não sabe em qual slide está.
- **Causa Raiz:** O controle remoto dependia puramente de confirmação de ida e volta do servidor central Socket.IO.
- **Solução:**
  1. **BroadcastChannel Local:** Se o orador e o telão estiverem abertos no mesmo computador (modo duas telas: monitor do laptop + projetor externo), a comunicação ocorre instantaneamente via `BroadcastChannel`, com latência zero e 100% imune a problemas de Wi-Fi ou internet.
  2. **Otimismo e Fila de Comandos:** O controle remoto armazena comandos offline em buffer e sincroniza assim que a conexão Socket.IO restabelece o handshake.
  3. **Teleprompter e Timer Integrados:** O controle exibe o tempo decorrido, tempo restante, slide atual, miniatura do próximo slide e as notas de orador (speaker notes) com fonte grande legível à luz ambiente.

### 3.4. Diagnóstico Específico dos Erros Visuais em Telas Reais (Auditoria de Screenshots)

A inspeção visual das telas reais em execução local (`/stage/:code`, `/remote/:code` e `/session/:code`) evidenciou três defeitos graves de renderização que afetam diretamente a legibilidade e a ergonomia:

1. **Exibição de Markdown Bruto (Raw Markdown Strings) no Telão, Remoto e Plateia:**
   - **Evidência Visual:** Nas capturas de tela do telão (`/stage`) e da plateia (`/session`), os títulos e tópicos são impressos literalmente com `# MeetStack`, `### A Caixa de Ferramentas Definitiva...` e `- **Arquitetura Modular:** Ferramentas plugáveis e desacopladas`.
   - **Causa Raiz:** O componente `StageView` e `AudienceView` renderizam `{currentSlide.content}` dentro de uma `<div>` com `whitespace-pre-wrap` sem passar por um compilador/parser de Markdown ou AST semântico.
   - **Solução no Plano shadcn/ui:** Implementação de um componente tipográfico semântico (`SlideMarkdownRenderer` e `MarkdownContent`) utilizando tokens Tailwind typography/shadcn, convertendo cabeçalhos `#` em fontes hierarquizadas (`text-5xl font-extrabold`), listas `-` em bullets estilizados com ícones e `**` em negritos com cores de destaque semântico.

2. **Abismo Negro e Perda Espacial no Touchpad do Controle Remoto (`/remote/:code`):**
   - **Evidência Visual:** Na captura do controle remoto em visualização desktop/landscape, o centro da tela se transforma em um enorme retângulo preto vazio sem moldura, grade ou miniatura do slide.
   - **Causa Raiz:** O container de toque do touchpad não possui aspect-ratio 16:9 delimitado com contraste visual (`border border-zinc-800 bg-zinc-950/60 rounded-xl`) nem renderiza a miniatura visual escalonada do slide ativo, fazendo com que o orador não saiba onde o dedo tocará em relação ao telão.
   - **Solução no Plano shadcn/ui:** Delimitação rígida do container de touchpad com aspect-ratio 16:9 travado, contendo a miniatura wireframe/SVG do slide ativo em segundo plano (`opacity-30`), permitindo ao apresentador mirar com precisão visual absoluta no slide projetado.

3. **Distorção e Esticamento da Interface da Plateia (`/session/:code`) em Desktops:**
   - **Evidência Visual:** Quando o link de participação é aberto em tela cheia no navegador desktop, o layout mobile-first estica-se por 1920px de largura, criando margens vazias gigantescas e cards centrais flutuantes desproporcionais.
   - **Causa Raiz:** `AudienceLayout` não aplica uma restrição de largura máxima (`max-w-md mx-auto` ou grid responsivo com barra lateral de contexto no desktop).
   - **Solução no Plano shadcn/ui:** Estrutura responsiva com contêiner centrado com bordas sutis no desktop (`max-w-md mx-auto sm:border sm:border-zinc-800 sm:rounded-2xl sm:my-8 sm:shadow-2xl sm:bg-zinc-950`) que reproduz a ergonomia ideal de smartphone mesmo quando aberto no computador, ou abre uma experiência desktop estendida em telas maiores.

---

## 4. Auditoria de Estilo, Consistência e Acessibilidade

1. **Inconsistência de Cores e Contraste:**
   - Telas antigas misturavam tons de cinza (`gray-800`, `zinc-900`, `slate-950`).
   - A especificação **Neutral Dark** padronizará todo o sistema na escala Tailwind Neutral: `#09090B` (fundo absoluto), `#18181B` (superfícies), `#27272A` (bordas) e `#FAFAFA` (texto).
2. **Acessibilidade (WCAG 2.2 Nível AA):**
   - Vários botões de ação e ícones carecem de `aria-label` explícito.
   - O foco por teclado (`focus-visible:ring-2`) estava ausente em controles personalizados.
   - Alvos de clique no mobile (como reações e navegação de slides) mediam menos de 44x44px.
3. **Respeito a Preferências de Movimento (`prefers-reduced-motion`):**
   - As animações de transição de slides e explosão de confetes não checavam a preferência do sistema operacional, causando desconforto para usuários com sensibilidade vestibular.
