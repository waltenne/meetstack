# 02 — Especificação do Design System (shadcn/ui Nova + Neutral Dark)

## 1. Princípios de Design

O design system do **MeetStack Event OS** é construído sobre quatro pilares intransigíveis:

1. **Alta Densidade e Foco Operacional (Estilo Nova):** Bordas de 1px bem delineadas, microinterações precisas, cantos suavemente contidos (`rounded-lg` para cards, `rounded-md` para inputs e botões). Sem gradientes extravagantes ou sombras difusas que distraiam a operação em tempo real.
2. **Neutral Dark Predominante:** Fundo escuro profundo otimizado para ambientes de pouca luz (palcos de auditório, salas de controle de eventos) que reduz a fadiga visual e o consumo de energia em telas OLED.
3. **Acentos Semânticos Funcionais:**
   - **Blue (`#3B82F6`):** Identifica o ecossistema de **Live Presentations** (decks, slides, projeção, teleprompter).
   - **Violet (`#8B5CF6`):** Identifica o ecossistema de **Live Raffle** (participantes, roleta, tickets, sorteio).
   - **Emerald (`#10B981`):** Conectividade ativa, sucesso, infraestrutura saudável e participantes validados.
   - **Amber (`#F59E0B`):** Conexão degradada, alertas operacionais e atenção necessária.
   - **Rose (`#F43F5E`):** Falha de infraestrutura, erro crítico ou desqualificação.
4. **Tipografia Robusta com Números Tabulares:** Utilização de **Inter** para interfaces gerais e `tabular-nums` obrigatório em contadores, tickers e cronômetros para evitar trepidação de layout durante atualizações a 60fps.

---

## 2. Tokens de Cor e CSS Custom Properties

O sistema define variáveis CSS nativas que suportam Neutral Dark como padrão, mantendo compatibilidade integral com Light Mode quando alternado pelo usuário:

```css
@layer base {
  :root {
    /* Modo Claro (Fallback & Ambientes com Iluminação Diurna) */
    --background: 0 0% 100%; /* #FFFFFF */
    --foreground: 240 10% 3.9%; /* #09090B */
    --card: 0 0% 100%; /* #FFFFFF */
    --card-foreground: 240 10% 3.9%; /* #09090B */
    --popover: 0 0% 100%; /* #FFFFFF */
    --popover-foreground: 240 10% 3.9%; /* #09090B */

    --primary: 240 5.9% 10%; /* #18181B */
    --primary-foreground: 0 0% 98%; /* #FAFAFA */

    --secondary: 240 4.8% 95.9%; /* #F4F4F5 */
    --secondary-foreground: 240 5.9% 10%; /* #18181B */

    --muted: 240 4.8% 95.9%; /* #F4F4F5 */
    --muted-foreground: 240 3.8% 46.1%; /* #71717A */

    --accent: 240 4.8% 95.9%; /* #F4F4F5 */
    --accent-foreground: 240 5.9% 10%; /* #18181B */

    --destructive: 346.8 77.2% 49.8%; /* #E11D48 */
    --destructive-foreground: 0 0% 98%; /* #FAFAFA */

    --border: 240 5.9% 90%; /* #E4E4E7 */
    --input: 240 5.9% 90%; /* #E4E4E7 */
    --ring: 240 5.9% 10%; /* #18181B */

    /* Acentos de Módulos */
    --presentation-accent: 217 91% 60%; /* #3B82F6 Blue */
    --raffle-accent: 262 83% 58%; /* #8B5CF6 Violet */
    --stage-bg: 240 10% 3.9%; /* Telão sempre escuro */
  }

  .dark {
    /* Modo Escuro (Padrão Oficial do MeetStack Event OS) */
    --background: 240 10% 3.9%; /* #09090B Fundo absoluto */
    --foreground: 0 0% 98%; /* #FAFAFA Texto principal */

    --card: 240 5.9% 10%; /* #18181B Superfície elevada */
    --card-foreground: 0 0% 98%; /* #FAFAFA */

    --popover: 240 5.9% 10%; /* #18181B Menus e Tooltips */
    --popover-foreground: 0 0% 98%; /* #FAFAFA */

    --primary: 0 0% 98%; /* #FAFAFA Destaque máximo */
    --primary-foreground: 240 5.9% 10%; /* #18181B */

    --secondary: 240 3.7% 15.9%; /* #27272A Elementos secundários */
    --secondary-foreground: 0 0% 98%; /* #FAFAFA */

    --muted: 240 3.7% 15.9%; /* #27272A Fundos neutros */
    --muted-foreground: 240 5% 64.9%; /* #A1A1AA Texto secundário */

    --accent: 240 3.7% 15.9%; /* #27272A */
    --accent-foreground: 0 0% 98%; /* #FAFAFA */

    --destructive: 346.8 77.2% 49.8%; /* #E11D48 Alerta de erro */
    --destructive-foreground: 0 0% 98%; /* #FAFAFA */

    --border: 240 3.7% 15.9%; /* #27272A Bordas de 1px */
    --input: 240 3.7% 15.9%; /* #27272A Campos de texto */
    --ring: 240 4.9% 83.9%; /* #D4D4D8 Anel de foco acessível */

    /* Acentos de Módulos Dark */
    --presentation-accent: 217 91% 60%; /* #3B82F6 */
    --raffle-accent: 262 83% 58%; /* #8B5CF6 */
    --stage-bg: 240 10% 3.9%; /* #09090B */
  }
}
```

---

## 3. Escala Tipográfica (Inter + Numerais Tabulares)

Todas as telas utilizam a família tipográfica **Inter** carregada localmente para garantir operação sem dependência de internet.

| Nível / Token             | Tamanho / Line Height      | Peso           | Uso Principal                                                              |
| :------------------------ | :------------------------- | :------------- | :------------------------------------------------------------------------- |
| **Stage Title (Display)** | `4rem` (64px) / `1.1`      | Bold (700)     | Título principal de slide e nome do vencedor no telão                      |
| **Stage Subtitle**        | `2.25rem` (36px) / `1.2`   | SemiBold (600) | Subtítulo do slide e ticker rolante do sorteio                             |
| **Heading 1 (h1)**        | `1.875rem` (30px) / `1.25` | Bold (700)     | Títulos das páginas no Dashboard e Deck Manager                            |
| **Heading 2 (h2)**        | `1.5rem` (24px) / `1.3`    | SemiBold (600) | Cabeçalhos de seção e títulos de cards                                     |
| **Heading 3 (h3)**        | `1.25rem` (20px) / `1.4`   | Medium (500)   | Títulos de ferramentas e listas secundárias                                |
| **Body (Default)**        | `0.875rem` (14px) / `1.5`  | Regular (400)  | Texto principal de leitura, descrições e tabelas                           |
| **Body Small**            | `0.75rem` (12px) / `1.4`   | Regular (400)  | Metadados, status de latência, badges e rodapés                            |
| **Mono Tabular**          | `1rem` (16px) / `1.0`      | SemiBold (600) | **Cronômetros, contadores e códigos de sessão** (`font-mono tabular-nums`) |

---

## 4. Sistema de Espaçamento e Grid

- **Unidade Base:** 4px (Grid de 8 pontos: `0.5rem` (8px), `1rem` (16px), `1.5rem` (24px), `2rem` (32px)).
- **Bordas & Raios:**
  - `rounded-sm`: 2px (badges minúsculos, microindicadores).
  - `rounded-md`: 6px (botões normais, campos de texto, tabs).
  - `rounded-lg`: 8px (cards de ferramentas, painéis, modais).
  - `rounded-full`: 9999px (avatares, pílulas de status e botões de reação).
- **Densidade:**
  - Painéis operacionais do host possuem densidade compacta para visualizar mais controles simultaneamente.
  - O controle remoto (mobile) e o telão de projeção possuem densidade espaçada para garantir ergonomia e legibilidade a distância.

---

## 5. Diretrizes de Iconografia (Lucide Icons)

- **Biblioteca:** `lucide-react`.
- **Espessura de Linha (Stroke):** 1.5px uniforme em toda a aplicação.
- **Dimensões Padronizadas:**
  - `16px` (`w-4 h-4`): Embutidos em botões compactos, inputs e badges.
  - `20px` (`w-5 h-5`): Navegação na barra lateral e abas principais.
  - `24px` (`w-6 h-6`): Ações de destaque no controle remoto mobile.
  - `48px - 64px`: Estados vazios (Empty States) e ícones de revelação no telão.

---

## 6. Movimento, Animações e Acessibilidade

- **Duração Máxima:** Transições de interface limitadas a `150ms - 200ms` com curva de aceleração `ease-out` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- **Zero Distração:** Modais e popovers surgem com fade e escala sutil (`scale-98` para `scale-100`).
- **Respeito a `prefers-reduced-motion`:**
  ```css
  @media (prefers-reduced-motion: reduce) {
    *,
    ::before,
    ::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
  ```
- **Contraste de Acessibilidade (WCAG 2.2 AA):**
  - Todo texto normal possui razão de contraste mínima de **4.5:1** contra o fundo `#09090B`.
  - Todo texto em títulos grandes (Stage Display) possui contraste mínimo de **7:1** para visualização clara mesmo em projetores de baixo lúmen com luz ambiente acesa.
