# Infraestrutura e Recuperação

**Status:** Disponível (`v0.1.0`)

## Stack Híbrida Local-First

O MeetStack roda localmente via Docker Compose com modos independentes de infraestrutura (`DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE`, `TUNNEL_MODE`):

- **meetstack-web** (porta `3000`): frontend estático servido por Nginx com proxy reverso para `/api` e `/socket.io`.
- **meetstack-api** (porta `3002`): API Fastify e servidor WebSocket.
- **meetstack-postgres** (porta `5434`): banco PostgreSQL 16 com migrations Drizzle ORM (`local` ou `external` com TLS verificado).
- **meetstack-redis** (porta `6379`): Redis 7 para pub/sub, rate limiting e estado efêmero em tempo real (`local` ou `external`).
- **meetstack-rustfs** (portas `9000-9001`): armazenamento S3-compatível para arquivos importados, slides renderizados e mascotes customizados (`local` ou `external` S3/R2/B2).
- **Cloudflare Tunnel** (perfil opcional `tunnel`): expõe o ponto de entrada web via HTTPS sem abrir portas administrativas de banco ou storage.

## Backup e Recuperação

- **Queda de Wi-Fi no palco**: o telão de apresentações pré-carrega os slides localmente para continuar avançando e mantendo o cronômetro sem depender da rede.
- **Reconexão**: ao recarregar ou reconectar, o cliente recupera o estado confirmado pelo servidor via snapshot REST e Socket.IO.
- **Backup e Testes Automatizados**:
  - `make backup` — cria backup criptográfico do PostgreSQL e Object Storage.
  - `make backup-verify` — valida integridade e checksums SHA-256 do backup.
  - `make restore-test` — executa teste de restauração não destrutivo em banco isolado.
