# Contrato de Módulos e Guia de Extensão — MeetStack

## 1. O Conceito de Módulo no MeetStack

No MeetStack, uma ferramenta não é apenas uma rota em um framework web; ela é um **módulo de domínio autônomo**.

Para ser integrado à plataforma, um módulo deve:
1. Ter uma identidade única e kebab-case (`id`).
2. Declarar explicitamente seu manifesto tipado (`ToolManifest`).
3. Declarar suas rotas e papéis de acesso (`host`, `participant`, `screen`, `public`).
4. Declarar suas capacidades funcionais e requisitos de runtime.
5. Ser registrado no `ModuleRegistry` em tempo de compilação (*build-time*).

---

## 2. Estrutura do Manifesto (`ToolManifest`)

O manifesto é definido e validado em tempo de execução via **Zod** no pacote `@meetstack/contracts`:

```typescript
export interface ToolManifest {
  id: string;                         // Identificador único (kebab-case, ex: "live-raffle")
  name: string;                       // Nome amigável de exibição
  description: string;                // Descrição resumida da ferramenta
  version: string;                    // Versão semântica (ex: "0.1.0")
  category: ToolCategory;             // "presentation" | "engagement" | "utility" | "management"
  icon: string;                       // Nome do ícone da biblioteca Lucide
  status: ToolStatus;                 // "available" | "beta" | "planned" | "deprecated"
  routes: ToolRoute[];                // Rotas expostas pela ferramenta
  capabilities: string[];             // Lista de capacidades ativas
  runtime: ToolRuntimeRequirement;    // Necessidades de backend, realtime, banco e cache
  permissions: string[];              // Permissões de controle administrativo
  metadata?: Record<string, unknown>; // Configurações adicionais
}
```

### Validações Obrigatórias do Schema:
- `id`: Regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` (somente minúsculas, números e hífens).
- `version`: Validação estrita de SemVer (ex: `0.1.0`, `1.2.3-beta`).
- `routes`: Ao menos uma rota deve ser informada.
- `routes[].path`: Deve começar com `/tools/<id>`.

---

## 3. Passo a Passo: Como Adicionar uma Nova Ferramenta

Siga este procedimento para adicionar uma ferramenta (exemplo: `live-quiz`):

### Passo 1 — Criar a Estrutura de Pastas
Crie o diretório em `modules/live-quiz/`:

```text
modules/live-quiz/
├── manifest.ts
├── package.json
├── tsconfig.json
├── src/
│   ├── domain/           # Entidades (Question, QuizSession, Answer)
│   ├── application/      # Casos de uso (SubmitAnswer, CalculateScores)
│   ├── infrastructure/   # Repositórios e adaptadores
│   ├── presentation/     # Componentes React (QuizShell.tsx)
│   ├── server.ts         # Ponto de entrada de backend (sem React)
│   └── index.ts          # Ponto de entrada de cliente (React)
└── test/
    └── quiz.test.ts      # Testes de domínio e serviços
```

### Passo 2 — Configurar o `package.json`
Configure as dependências e exportações separadas para cliente e servidor:

```json
{
  "name": "@meetstack/module-live-quiz",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    ".": "./dist/src/index.js",
    "./server": "./dist/src/server.js",
    "./manifest": "./dist/manifest.js"
  },
  "dependencies": {
    "@meetstack/contracts": "workspace:*",
    "@meetstack/core": "workspace:*",
    "@meetstack/realtime": "workspace:*",
    "react": "^19.0.0"
  }
}
```

### Passo 3 — Declarar o Manifesto (`manifest.ts`)

```typescript
import { ToolManifest } from "@meetstack/contracts";

export const liveQuizManifest: ToolManifest = {
  id: "live-quiz",
  name: "Live Quiz",
  description: "Quizzes interativos e gamificados para testar o conhecimento da plateia.",
  version: "0.1.0",
  category: "engagement",
  icon: "HelpCircle",
  status: "available",
  routes: [
    {
      path: "/tools/live-quiz",
      label: "Visão Geral",
      public: true,
    },
    {
      path: "/tools/live-quiz/stage",
      label: "Telão de Placar",
      role: "screen",
    },
  ],
  capabilities: ["realtime_answers", "leaderboard", "timer"],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: true,
  },
  permissions: ["quiz:host", "quiz:participate"],
};

export default liveQuizManifest;
```

### Passo 4 — Registrar no Backend Fastify (`apps/api/src/server.ts`)
No arquivo `apps/api/src/server.ts`, adicione o manifesto ao `registry`:

```typescript
import { liveQuizManifest } from "@meetstack/module-live-quiz/manifest";

if (!registry.has(liveQuizManifest.id)) {
  registry.register(liveQuizManifest);
}
```

### Passo 5 — Adicionar à Lista do Catálogo Web (`apps/web/src/components/CatalogView.tsx`)
Adicione o manifesto à lista `registeredTools`:

```typescript
import { liveQuizManifest } from "@meetstack/module-live-quiz/manifest";

const registeredTools = [livePresentationsManifest, liveRaffleManifest, liveQuizManifest];
```

### Passo 6 — Executar a Validação Automatizada
Execute os testes e o build para assegurar conformidade total:

```bash
pnpm test
pnpm check:all
pnpm test:e2e
```
Pronto! A nova ferramenta já aparece no catálogo, possui endpoint dedicado na API e rotas tipadas navegáveis.
