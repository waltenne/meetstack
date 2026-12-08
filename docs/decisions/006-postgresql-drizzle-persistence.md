# ADR 006: Persistência Durável com PostgreSQL e Drizzle ORM

## Status

Aceito

## Contexto

O MeetStack requer persistência durável para suportar sessões, histórico de apresentações, participantes e rodadas de sorteios.
Na Fase 0, foram adotados repositórios em memória para validar o domínio sem acoplamento a banco de dados. Para a Fase 02 e produção, é indispensável persistência transacional com conformidade ACID, garantindo que operações concorrentes (como sorteios simultâneos ou inscrições em massa) não criem estados inconsistentes, duplicação de ganhadores ou corrupção de rodadas.

## Decisão

1. **PostgreSQL 16+** é o banco de dados relacional oficial de produção para dados duráveis.
2. **Drizzle ORM** é adotado como biblioteca de mapeamento objeto-relacional e manipulação de schema TypeScript-first, oferecendo tipagem estrita de ponta a ponta sem overhead desnecessário de runtime.
3. **Drizzle Kit** gerencia migrações SQL versionadas e reproduzíveis em `packages/core/drizzle/`.
4. **Isolamento Transacional Atômico:** Sorteios e alterações de estado de rodadas utilizam `db.transaction()` com locks transacionais pessimistas (`SELECT ... FOR UPDATE` ou guardas de rodada esperada) para impedir condições de corrida.
5. **Preservação de Test Doubles:** As implementações em memória existentes (`InMemorySessionStore`, `InMemoryRaffleRepository`) são mantidas como adaptadores para testes unitários rápidos e execução sem infraestrutura externa.

## Consequências

- **Positivas:**
  - Garantia de consistência transacional e integridade referencial com chaves estrangeiras e índices.
  - Migrações determinísticas aplicáveis via Makefile (`make db-migrate`).
  - Compatibilidade com Postgres local em Docker ou provedores gerenciados (Neon, Supabase, AWS RDS).
- **Negativas / Mitigações:**
  - Testes de integração com banco real requerem container ou instância PostgreSQL ativa (suportado via `docker compose up -d postgres`).
