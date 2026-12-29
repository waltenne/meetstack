# 03 — Application Shell Audit

## 1. Estrutura Atual do Shell

O Application Shell em `apps/web/src/` organiza-se em:

- **Layouts (`apps/web/src/layouts/`):** `DashboardLayout.tsx`, `AdministrationLayout.tsx`, `DocumentationLayout.tsx`, `StageLayout.tsx`, `AudienceLayout.tsx`, `RemoteLayout.tsx`.
- **Navegação e Chrome:** `Header.tsx`, `Sidebar.tsx` (1.032 LOC), `WorkspaceHome.tsx` (389 LOC), `CatalogView.tsx` (419 LOC), `ModuleManagerView.tsx` (422 LOC), `SettingsView.tsx` (573 LOC).
- **Autenticação e IAM:** `AuthenticationGate.tsx`, `GlobalLoginModal.tsx`, `MustChangePasswordGate.tsx`, `InitialSetupWizard.tsx`, `AuthCompactUser.tsx`, `ProfileDropdown.tsx`, `FeatureGuard.tsx` (`RouteFeatureBoundary`, `ToolAccessBoundary`).

## 2. Pontos Fortes

- Separação clara entre superfícies de **Workspace/Admin**, **Stage (Telão)**, **Audience (Público)** e **Remote (Apresentador)** por meio de layouts dedicados.
- `FeatureGuard` integra Feature Flags e permissões RBAC na visibilidade de rotas e itens de navegação.
- Fluxos de `InitialSetupWizard` (bootstrap do primeiro admin) e `MustChangePasswordGate` bem integrados ao ciclo inicial.

## 3. Problemas Identificados

1. **Roteamento centralizado em `App.tsx` (775 LOC) e `Sidebar.tsx` (1.032 LOC):**
   - Apesar de `react-router-dom` v7 estar em `apps/web/package.json`, grande parte do estado de navegação, retorno de rotas (`docs-navigation.ts`, `admin-navigation.ts`) e mapeamento de módulos (`TOOL_FEATURE_MAP`) está acoplada manualmente em `App.tsx` e `Sidebar.tsx`.
2. **Escalabilidade para Event OS (Event Management, CRM, Event Business):**
   - A `Sidebar.tsx` já soma 1.032 LOC misturando agrupamento de domínios, estado responsivo, tooltips, badges e lógica de permissão. Adicionar novos domínios (Eventos, Agenda, Palestrantes, Credenciamento, Financeiro/ERP) agravará a complexidade se não houver um **Navigation Registry declarativo** alimentado pelos manifestos dos módulos.
3. **Settings & Admin monolíticos:**
   - `SettingsView.tsx` (573 LOC) + `SettingsAdminPanels.tsx` (1.462 LOC) + `UsersAdminPanel.tsx` (1.639 LOC) + `SettingsPersonalPanels.tsx` (992 LOC) = **4.666 LOC** em 4 arquivos.
4. **Navegação mobile e breadcrumbs:**
   - Breadcrumbs não são padronizados entre sub-rotas de Settings, Module Manager e módulos (ex.: Presentations → Deck → Preparation).

## 4. Recomendações para Event OS (Wave 1)

- Extrair um **Route & Navigation Registry** tipado a partir dos manifestos dos módulos (`@meetstack/contracts`).
- Decompor `Sidebar.tsx` e `App.tsx` em subcomponentes focados + `AppErrorBoundary` e `ModuleErrorBoundary`.
- Padronizar breadcrumbs e topbar contextual para suportar o futuro seletor de **Evento Ativo** (Event OS).
