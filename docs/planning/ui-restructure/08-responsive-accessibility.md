# 08 — Responsividade, Acessibilidade e Ergonomia Operacional

## 1. Estratégia de Breakpoints e Dispositivos-Alvo

O MeetStack Event OS opera em uma diversidade de telas físicas muito mais ampla do que um aplicativo web comum. O design system divide os dispositivos em 4 perfis operacionais rigorosamente mapeados:

| Perfil de Dispositivo | Faixa de Resolução | Dispositivo Típico                           | Layout Atribuído                   | Prioridade de UX                                                                     |
| :-------------------- | :----------------- | :------------------------------------------- | :--------------------------------- | :----------------------------------------------------------------------------------- |
| **Mobile Compact**    | 360px a 480px      | Smartphones da plateia e controle do orador  | `AudienceLayout`<br>`RemoteLayout` | Alvos de toque grandes (≥ 48px), carregamento ultra-rápido, zero rolagem horizontal. |
| **Tablet / Foldable** | 641px a 1024px     | iPads e tablets de operadores de áudio/vídeo | `DashboardLayout` (Adaptativo)     | Sidebar retrátil em gaveta deslizante (`Sheet`), grids de 2 colunas.                 |
| **Desktop / Laptop**  | 1025px a 1920px    | Notebook do organizador no backstage         | `DashboardLayout`                  | Alta densidade, atalhos de teclado globais, tabelas detalhadas e métricas.           |
| **Stage / Projector** | 1080p / 4K / 4:3   | Projetores HDMI/VGA, telões de LED           | `StageLayout`                      | **Canvas rígido 1600x900**, fontes gigantes (Display ≥ 48px), visibilidade a 20m.    |

---

## 2. Ergonomia Tátil e Alvos de Toque (Touch Targets)

A operação de eventos envolve operadores nervosos, palestrantes caminhando no palco com luz nos olhos e participantes em auditórios escuros:

1. **Controle Remoto do Orador (`RemoteLayout`):**
   - **Botão "Próximo Slide":** Altura mínima de 80px e largura de 100% ou 65% da tela, localizado na zona ergonômica de alcance do polegar.
   - **Botão "Slide Anterior":** Menor (48px) e posicionado com separador visual para evitar toques acidentais para trás.
   - **Espaçamento Mínimo:** Distância de pelo menos 16px entre controles de ação oposta.
2. **Interface do Participante (`AudienceLayout`):**
   - Botões de reação com formato circular de no mínimo 56x56px, com espaçamento generoso para permitir toques rápidos repetidos sem disparar o botão vizinho.
3. **Painéis Administrativos (`DashboardLayout`):**
   - Alvos mínimos de clique de 36px em desktop e 44px em tablets, respeitando a diretriz WCAG 2.5.5 (Target Size).

---

## 3. Navegação por Teclado e Foco Visível

Para operadores profissionais no backstage que não utilizam mouse durante o evento, toda a suíte é 100% navegável e operável por teclado:

### 3.1. Atalhos Globais de Teclado

- `Cmd + B` ou `Ctrl + B`: Alterna a visibilidade da barra lateral (Sidebar) no Dashboard.
- `Espaço` ou `Seta Direita` (`→`): Avança para o próximo slide no telão ou inicia a roleta no sorteio.
- `Seta Esquerda` (`←`): Retorna ao slide anterior.
- `F` ou `F11`: Alterna o telão para modo de Tela Cheia nativo (Fullscreen API).
- `L`: Ativa ou desativa o apontador laser virtual no telão.
- `Esc`: Fecha modais, gavetas e menus popover, devolvendo o foco ao elemento disparador.

### 3.2. Anel de Foco Acessível (Focus Indicators)

- Todos os elementos interativos possuem indicadores de foco de alto contraste visíveis:
  ```css
  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background
  ```
- O anel de foco adota cor clara de alto contraste (`#FAFAFA` em modo escuro), garantindo que um usuário navegando por `Tab` saiba exatamente onde está.

---

## 4. Acessibilidade para Leitores de Tela (WCAG 2.2 Nível AA)

1. **Marcação Semântica Estrita:**
   - O Dashboard utiliza tags semânticas HTML5: `<header>`, `<aside>`, `<main>`, `<nav>`, `<footer>`.
2. **Regiões Vivas (ARIA Live Regions):**
   - O telão do sorteio (`RaffleStageView`) e o painel do host utilizam `aria-live="polite"` e `aria-atomic="true"` nas áreas onde o nome do vencedor é anunciado, garantindo que sintetizadores de voz para pessoas cegas anunciem o resultado em tempo real.
   - O contador de participantes inscritos utiliza `aria-live="polite"`.
3. **Avisos para Botões Baseados em Ícones:**
   - Todos os botões sem texto visível (ex: botão de alternar tema, botão de tela cheia, botão de fechar modal) incluem obrigatoriamente a propriedade `aria-label="Descrição da ação"` ou um componente oculto `<span className="sr-only">Descrição</span>`.

---

## 5. Respeito Rigoroso a `prefers-reduced-motion`

Muitos usuários sofrem de cinetose ou vertigem provocada por movimentos velozes na tela. O sistema implementa verificações programáticas do hook `useReducedMotion()` e classes utilitárias CSS:

1. **Ticker de Participantes:** Quando `prefers-reduced-motion` está ativo, o ticker não fica deslizando continuamente; em vez disso, exibe uma lista paginada estática com transição suave por fade.
2. **Confetes:** O gerador de confetes cancela a explosão de partículas e exibe apenas um brilho dourado estático no card do vencedor.
3. **Transição de Slides:** Substitui deslizamentos horizontais por um cross-fade suave e instantâneo.
