# MeetStack v0.3.0 — Release Notes (DRAFT — PT-BR)

> **Status:** Rascunho preparatório. Publicação bloqueada (`NO-GO`) até a conclusão dos bloqueadores registrados em `docs/roadmap/release-v0.3.0/README.md`.

## Destaques

- **Integração Nativa com Slidev (Beta):** Importação segura de pacotes Slidev (`.zip`), execução em sandbox isolado (`sandbox="allow-scripts"`), navegação incremental nativa (`v-click`/`v-clicks`) e interatividade local de componentes Vue no Stage e no Studio.
- **Universal QR Entry (`N+1`) & Audience Welcome Screen 3.0:** Tela de boas-vindas unificada com QR Code de entrada para a plateia sem perda do primeiro slide original.
- **Descoberta Automática de Títulos:** Extração automática de metadados e títulos de apresentações Slidev na importação.

## Novidades

- Bridge Protocol `1.1.0` com playback confirmado autoritativo no servidor e recuperação de estado após reload/reconexão.
- Polyfill de storage efêmero em memória para compatibilidade do Slidev em origem opaca.
- Normalização retrocompatível (`normalizePresentationDeck`) para decks Slidev legados sem migração de banco de dados.

## Melhorias e Correções

- Endurecimento da validação de URLs de runtime (`runtimeBaseUrl`), geração criptográfica de `channelId`/`nonce` e pipeline seguro de extração ZIP.
- Correção de paginação na listagem de perfis IAM/RBAC e sincronização de revisões obsoletas (`409`) no Controle Remoto.

## Segurança

- Zero vulnerabilidades HIGH/CRITICAL em dependências de produção (`pnpm audit`), Gitleaks, Trivy, CodeQL e Semgrep (escopo Slidev).

## Atualização (Upgrade)

- **Obrigatório antes de atualizar:** Realizar backup completo com `scripts/backup.ts` e verificar com `scripts/backup-verify.ts`.
- Nenhuma migração destrutiva de banco de dados é exigida em relação à `v0.2.9`.

## Breaking Changes

- Nenhum breaking change identificado para instalações `v0.2.x`.

## Limitações Conhecidas

- **Remote Custom Actions** não estão implementadas nesta versão (previstas para ciclos futuros).
- **Event CRM** permanece desabilitado por padrão (Beta/Alpha).
- Caso de borda conhecido (`LOW`): comando `GO_TO_SLIDE` direcionado ao primeiro slide original quando já posicionado nele pode retornar à tela de QR Code.

## Contribuidores

- Base verificável via histórico Git (`waltenne`, `rdenadai` e automação Dependabot/GitHub Actions).
