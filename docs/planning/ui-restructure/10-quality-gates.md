# 10 — Portões de Qualidade (Quality Gates), Matriz de Testes e Conformidade

## 1. Definição dos Portões de Qualidade (Quality Gates)

Nenhuma alteração do plano de reformulação de UI/UX poderá ser mesclada na ramificação principal sem satisfazer 100% dos critérios definidos nos 5 Portões de Qualidade:

```
[ Código Novo / PR ]
         │
         ▼
[ Portão 1: Tipagem & Linter ] ──────> TypeScript Strict (0 erros) + ESLint (0 warnings)
         │
         ▼
[ Portão 2: Testes Unitários ] ──────> Vitest: Componentes @meetstack/ui & Síntese Sonora
         │
         ▼
[ Portão 3: Acessibilidade ]   ──────> axe-core: Zero violações críticas WCAG 2.2 AA
         │
         ▼
[ Portão 4: Testes E2E ]       ──────> Playwright: 14/14 fluxos verdes (Multi-Role)
         │
         ▼
[ Portão 5: Performance ]      ──────> Bundle Size < 150KB gzip / 60fps no telão
         │
         ▼
[ Aprovado para Produção / Merge ]
```

---

## 2. Portão 1: Tipagem Estrita e Análise Estática

- **Comando:** `pnpm typecheck && pnpm lint`
- **Critérios Obrigatórios:**
  - `tsc --noEmit` executado em todos os pacotes do monorepo (`apps/web`, `apps/api`, `packages/contracts`, `packages/core`, `packages/ui`, `modules/presentations`, `modules/raffle`).
  - Nenhuma utilização de `any` implícito ou explícito nas propriedades de componentes ou manipuladores de eventos.
  - ESLint sem nenhum erro ou aviso permitido (`--max-warnings 0`).
  - Prettier verificado em todos os arquivos (`pnpm format:check`).

---

## 3. Portão 2: Testes Unitários e de Componentes (Vitest)

- **Comando:** `pnpm test`
- **Escopo no `@meetstack/ui`:**
  - **Primitivas Radix:** Renderização correta de variantes de botões, abertura e fechamento de diálogos, tabs e gavetas móveis (`Sheet`).
  - **CanvasScaler:** Verificação matemática dos fatores de escala em proporções 16:9, 4:3, 16:10 e resoluções extremas (320px a 3840px).
  - **Deduplicação do Sorteio:** Testes unitários com algoritmos de similaridade Dice garantindo que nomes duplicados sejam identificados e sanitizados.
  - **Web Audio API:** Verificação de que `AudioSynthesizer` instancia nós de oscilador e ganho corretos sem falhas em ambientes sem áudio ativado.

---

## 4. Portão 3: Acessibilidade Automatizada (axe-core / WCAG 2.2 AA)

- **Comando:** `pnpm test:a11y`
- **Regras Inegociáveis:**
  - **Contraste de Cor:** Proporção mínima de 4.5:1 para texto normal e 3:1 para elementos de interface e gráficos.
  - **Alvos de Toque:** Verificação de tamanho mínimo de 44x44px em botões públicos e 80px no controle do orador.
  - **Rótulos ARIA:** Todos os botões baseados exclusivamente em ícones devem possuir `aria-label` válido.
  - **Identificadores Únicos:** Zero duplicações de atributos `id` em formulários ou listas de participantes.
  - **Hierarquia de Títulos:** Estrutura estrita de `<h1>`, `<h2>` e `<h3>` sem pular níveis hierárquicos.

---

## 5. Portão 4: Matriz de Testes Ponta-a-Ponta (Playwright E2E)

A suíte Playwright (`pnpm test:e2e`) é executada em navegadores reais (Chromium, Firefox e WebKit), validando a coordenação simultânea entre múltiplos papéis:

| Cenário de Teste E2E                                 | Papéis Envolvidos         | Ações Validadas                                      | Critério de Sucesso                                           |
| :--------------------------------------------------- | :------------------------ | :--------------------------------------------------- | :------------------------------------------------------------ |
| **01. Apresentação: Criação & Inicialização**        | Organizador (Dashboard)   | Criação de deck, adição de slides, disparo de sessão | Sessão gerada com código único, visível no catálogo           |
| **02. Apresentação: Conexão do Telão (Stage)**       | Telão (Projetor 1080p)    | Acesso a `/stage/:code` sem token                    | Exibição em escala 16:9 limpa, sem menus nem barra de rolagem |
| **03. Apresentação: Conexão do Orador (Remote)**     | Orador (Smartphone)       | Acesso a `/remote/:code` com token local             | Carregamento do teleprompter, notas e botão gigante           |
| **04. Apresentação: Avanço de Slide em Tempo Real**  | Orador ➔ Telão            | Clique em "Próximo Slide" no celular                 | Telão atualiza para Slide 2 em < 100ms via Socket.IO          |
| **05. Apresentação: Interação da Plateia**           | 3x Participantes (Mobile) | Acesso a `/session/:code`, envio de reações          | Partículas de emoji flutuam no telão em canvas batching       |
| **06. Apresentação: Apontador Laser Virtual**        | Orador ➔ Telão            | Arrastar do dedo na tela do celular                  | Ponto laser renderizado com coordenadas X,Y no palco          |
| **07. Apresentação: Queda e Reconexão de Rede**      | Telão e Orador            | Simulação de desconexão de rede (offline)            | Sistema mantém slide atual e reconecta sem recarregar         |
| **08. Sorteio: Inscrição Online via QR Code**        | 5x Participantes (Mobile) | Leitura do QR Code, preenchimento do formulário      | Nomes aparecem no painel do host e no ticker do telão         |
| **09. Sorteio: Entrada Local por Upload de CSV**     | Organizador (Host)        | Upload de arquivo `.csv` com 50 participantes        | Lista de 50 pessoas carregada e validada em < 500ms           |
| **10. Sorteio: Entrada Manual por Colagem de Texto** | Organizador (Host)        | Colagem de 100 nomes na caixa de texto               | Sanitização e remoção de duplicatas instantânea               |
| **11. Sorteio: Entrada por Faixa Numérica (1..N)**   | Organizador (Host)        | Configuração de faixa 1 a 200                        | 200 números de crachá gerados para o sorteio                  |
| **12. Sorteio: Giro da Roleta e Ticker no Telão**    | Telão (Palco)             | Acionamento da tecla Espaço pelo host                | Ticker acelera, desacelera e trava no vencedor                |
| **13. Sorteio: Disparo de Efeitos Sonoros**          | Telão (Palco)             | Execução do sorteio                                  | AudioContext sintetiza ruído e fanfarra sem erros             |
| **14. Sorteio: Celebração e Confetes**               | Telão (Palco)             | Anúncio do vencedor                                  | Confetes no canvas e exibição clara do nome sorteado          |

---

## 6. Portão 5: Orçamento de Performance (Performance Budgets)

- **Bundle Inicial de JavaScript:** Menor que **150 KB (gzip)** para a rota principal e menor que **25 KB (gzip)** para a tela do participante (`AudienceLayout` / `RaffleJoinView`).
- **First Contentful Paint (FCP):** Abaixo de **0.8 segundos** em rede 4G simulada.
- **Taxa de Quadros (Frame Rate) no Telão:** Estritamente fixado em **60 FPS** durante a animação da roleta, rotação do ticker e renderização de partículas de confete, sem picos de _garbage collection_.
- **Tempo de Resposta a Comandos:** Latência total entre o clique no controle remoto e a transição visível no telão inferior a **80 ms** em rede local.
