# ADR 001: Arquitetura Modular e Monorepo com Turborepo e pnpm Workspaces

## Status

Aceito (Accepted) — Novembro de 2026

## Contexto

O MeetStack é concebido como uma caixa de ferramentas para eventos que evoluirá para um Event OS. O sistema precisa suportar múltiplas aplicações (Frontend Web, API Backend) e ferramentas independentes (Live Presentations, Live Raffle), garantindo velocidade de desenvolvimento, integridade de tipos compartilhados e barreiras de domínio estritas para evitar acoplamento espaguete.

## Decisão

Adotamos um monorepo gerenciado por **pnpm Workspaces** e **Turborepo**:

1. **Separação por Camadas:**
   - `apps/`: pontos de entrada executáveis (`web`, `api`).
   - `packages/`: contratos tipados (`contracts`), runtime do núcleo (`core`), componentes visuais (`ui`), padronização de canais (`realtime`).
   - `modules/`: ferramentas funcionais independentes com isolamento de domínio.
2. **TypeScript em Modo Estrito:**
   - `"strict": true` em todos os pacotes através de um `tsconfig.base.json` comum.
3. **Isolamento de Domínio:**
   - Módulos de domínio nunca importam outros módulos de domínio.
   - O compartilhamento ocorre exclusivamente através dos pacotes centrais de contratos e infraestrutura.

## Consequências

### Positivas

- Cacheamento inteligente de compilação e testes via Turborepo.
- Refatorações seguras ponta a ponta com TypeScript estrito.
- Modularidade real: novas ferramentas podem ser adicionadas sem alterar o núcleo.
- Clareza nas fronteiras entre código de navegador e código de servidor.

### Negativas / Mitigações

- Exige atenção redobrada com exports de pacotes (`"type": "module"` e separação de entrypoints client vs server). Resolvido através de subpath exports (`/server`, `/manifest`).
