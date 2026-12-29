# UI/UX Workflow

## Política Obrigatória: Visual Identity Preservation Policy

Toda tarefa de frontend deve seguir a [Visual Identity Preservation Policy](../design/visual-identity-preservation-policy.md):

- **Evolução incremental:** não realizar redesign completo nem reescrever o frontend.
- **Preservar obrigatoriamente:** identidade visual verde, logotipo e marca, estética minimalista, influência Lofi/Cozy discreta, Light/Dark Mode, Theme Studio, personalização das cores de destaque, design tokens existentes (corrigindo inconsistências), `shadcn/ui`, `Lucide Icons`, arquitetura modular, Application Shell, Module Manager, internacionalização e preferências de acessibilidade.
- **Princípios de experiência:** _Workspace/Admin Center_ funcional, profissional e minimalista; _Audience_ mobile-first, legível, simples e leve; _Stage_ imersivo (animações, efeitos, pódios, interações) respeitando acessibilidade e limites de performance.
- **Restrições:** evitar gradientes, glassmorphism e animações decorativas excessivas; não remover personalizações; não criar funcionalidades fictícias; não comprometer contratos, segurança, acessibilidade ou performance. Toda alteração deve ter justificativa funcional, arquitetural ou de experiência do usuário.

## Fluxo Obrigatório para Futuros Tasks Frontend

Este documento descreve o fluxo obrigatório que deve ser seguido para qualquer tarefa relacionada a frontend, UI/UX, design systems, componentes, layouts, dashboards, formulários, telas administrativas, animações, responsividade, acessibilidade, ou revisões visuais.

### 1. Discovery do Produto e da Interface Existente

- Analisar o design system existente (`@meetstack/ui`, `components.json`, tokens)
- Identificar componentes reutilizáveis
- Mapear layouts e padrões atuais
- Verificar branding e identidade visual existente
- Verificar regras de negócio e contratos de API

### 2. Identificação do Público e Objetivo da Tela

- Definir o público-alvo (organizador, participante, admin)
- Identificar o objetivo principal da tela
- Mapear user flows críticos
- Considerar contexto de uso (desktop, mobile, telão, offline)

### 3. Seleção das Skills Relevantes

Consultar a **Matriz de Seleção** no `ui-ux-orchestrator`:

| Tipo de tarefa                   | Skills prioritárias         |
| -------------------------------- | --------------------------- |
| Criar interface                  | Uizze + Taste Skill         |
| Redesign                         | Impeccable + Uizze          |
| Auditoria visual                 | Impeccable + Anti-slop      |
| Pesquisa de referências          | ThinkUI + UI Radar          |
| Prototipação conceitual          | Outclass, quando habilitado |
| Screenshot para código           | Uizze Image-to-UI           |
| Design system                    | Uizze + Impeccable          |
| Animações e microinterações      | Taste Skill + Impeccable    |
| Dashboard administrativo         | Uizze + Impeccable          |
| Landing page                     | Taste Skill + Impeccable    |
| Interface para telão             | Uizze + Taste Skill         |
| Revisão de pull request frontend | Impeccable + Anti-slop      |

Carregar **apenas** as skills selecionadas (progressive disclosure).

### 4. Análise do Design System

- Verificar tokens de design (cores, tipografia, espaçamento, bordas)
- Validar componentes existentes em `@meetstack/ui`
- Verificar `components.json` (shadcn/ui config)
- Identificar gaps no design system
- Documentar decisões de design

### 5. Planejamento Visual

- Definir hierarquia visual
- Planejar layout responsivo
- Identificar estados: loading, empty, success, error
- Planejar navegação por teclado
- Considerar dark/light mode
- Planejar microinterações e animações
- Verificar acessibilidade (WCAG 2.2 AA)

### 6. Implementação Incremental

- Implementar em pequenos incrementos
- Preservar stack existente (React, TypeScript, Tailwind, shadcn/ui, Lucide)
- Reutilizar componentes existentes
- Não adicionar bibliotecas sem necessidade
- Separar server/client entrypoints
- Manter modularidade real (não importar entre módulos)

### 7. Renderização Real em Navegador

- Executar aplicação (`pnpm dev` ou equivalent)
- Abrir no Playwright/Chrome
- Verificar em múltiplos viewports (mobile, tablet, desktop, telão)
- Testar navegação por teclado
- Verificar reduced motion
- Testar dark/light mode

### 8. Captura de Screenshots

- Capturar screenshots de todos os estados
- Documentar visual diffs se houver
- Registrar URLs testadas

### 9. Auditoria Visual e Funcional

Executar critérios Anti-AI-Slop Quality Gate:

- ✓ WCAG 2.2 AA compliance
- ✓ Navegação por teclado funcional
- ✓ Estados de foco visíveis
- ✓ Reduced motion respeitado
- ✓ Loading, empty, success, error states
- ✓ Dark e light mode (se existentes)
- ✓ Responsividade
- ✓ Performance
- ✓ Consistência entre componentes
- ✓ Internacionalização
- ✓ Ausência de regressões funcionais

Identificar e evitar (contexto-dependente):

- Gradientes decorativos sem propósito
- Glassmorphism excessivo
- Uso indiscriminado de sombras
- Cards desnecessários ou excessivamente aninhados
- Layouts repetitivos
- Excesso de bordas arredondadas
- Hierarquia visual fraca
- Espaçamento inconsistente
- Textos genéricos
- Ícones sem significado
- Emojis como substitutos de iconografia
- Animações excessivas
- Interfaces sem personalidade
- Baixo contraste
- Componentes visualmente desconectados
- Redesigns que comprometem usabilidade

### 10. Correção dos Problemas Identificados

- Priorizar: segurança > acessibilidade > identidade visual > arquitetura > skill guidelines > estética
- Corrigir regressões funcionais primeiro
- Corrigir problemas de acessibilidade
- Corrigir inconsistências visuais
- Validar novamente no navegador

### 11. Validação Final

- Executar portões de validação (Verification Gates):
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm format:check`
  - `pnpm test`
  - `pnpm build`
  - `pnpm test:e2e`
- Confirmar que não houve regressões
- Documentar mudanças

## Integração com AGENTS.md

Este fluxo deve ser integrado ao `AGENTS.md` existente como instrução para utilização automática da `ui-ux-orchestrator` em tarefas relacionadas a:

- Frontend
- UI/UX
- Design systems
- Componentes
- Layouts
- Dashboards
- Formulários
- Telas administrativas
- Animações
- Responsividade
- Acessibilidade
- Revisões visuais

A integração deve ser não destrutiva e idempotente.
