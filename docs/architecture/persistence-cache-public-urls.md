# Persistência, cache e URLs públicas

Os adaptadores de servidor são exportados por `@meetstack/core/server`. As implementações `InMemorySessionStore` e `InMemoryRaffleRepository` continuam disponíveis e não exigem serviços externos. A inicialização da API injeta os repositórios PostgreSQL quando `DATABASE_URL` está configurada; sem ela, usa memória. O fluxo de sorteio está descrito em [Live Raffle: API e realtime](live-raffle-api.md).

## PostgreSQL

`createDatabase({ connectionString })` recebe opções de `pg.Pool` e retorna `{ db, pool, checkDbHealth, close }`. O pool usa, por padrão, até dez conexões, timeout de conexão de três segundos e timeout de statement de dez segundos. `checkDbHealth()` executa `SELECT 1` e retorna um booleano sem repassar erros com informações de conexão. Encerre o pool com `close()` durante o shutdown.

`PostgresSessionRepository(db)` implementa `SessionStore`: `save`, `findById`, `findByPublicCode`, `delete`, `listActive` e `clear`. O código público é normalizado nas consultas. Sessões expiradas são omitidas das leituras; seus registros permanecem no banco. `listActive` mantém a semântica existente de listar sessões não expiradas, inclusive as encerradas. `clear()` remove todas as sessões e os registros dependentes; reserve seu uso para bancos de teste isolados.

O schema contém `sessions`, `presentations`, `raffle_sessions`, `participants`, `draw_history` e `audit_logs`. Além dos campos operacionais, sessões preservam `tool_id`, `expires_at` e `version` do contrato existente. `config` armazena `Session.metadata`. `title` e `host_name` são colunas opcionais; o contrato atual de `SessionStore` não as preenche separadamente.

Execute os comandos na raiz do repositório:

```sh
pnpm --filter @meetstack/core db:generate
pnpm --filter @meetstack/core db:migrate
```

`db:generate` não precisa de conexão. `db:migrate` exige `DATABASE_URL` no ambiente e aplica as migrations versionadas em `packages/core/drizzle`. Não use `push` para substituir esse histórico. As migrations podem ser reaplicadas pelo runner sem recriar as tabelas.

### Sorteios transacionais

`PostgresRaffleRepository(db)` oferece comandos específicos:

- `registerSession({ sessionId, title, maxWinnersPerDraw?, allowRepeatWinners? })` cria o sorteio em estado `registering`, vinculado a uma sessão existente.
- `addParticipant(sessionId, { name, phoneHash? })` inscreve e incrementa o contador na mesma transação. Nomes são únicos por sorteio, ignorando caixa e espaços nas extremidades; hashes de telefone, quando informados, também são únicos. `phoneHash` recebe 64 caracteres hexadecimais, nunca telefone em texto puro. O chamador é responsável por uma derivação segura do hash.
- `executeDraw(sessionId, { roundNumber, count, revealDelayMs? })` exige a próxima rodada exata. Bloqueia a linha do sorteio com `FOR UPDATE`, seleciona participantes elegíveis com `node:crypto.randomInt`, grava os vencedores e o histórico, atualiza o estado e registra auditoria na mesma transação. O retorno contém apenas ID, rodada e horários; não contém os vencedores.
- `revealDraw(sessionId, roundNumber)` usa o relógio do PostgreSQL para impedir revelações antecipadas. A revelação é idempotente e retorna os IDs dos vencedores somente após o prazo.
- `findBySessionId` e `findByPublicCode` retornam os campos do sorteio, sem histórico de vencedores ou hashes de participantes.

Uma rodada bloqueia novas inscrições até a reabertura explícita com `setRegistration`. Uma nova rodada pode começar após a revelação. Vencedores anteriores são excluídos, salvo quando `allowRepeatWinners` estiver ativo. A quantidade solicitada deve caber no limite configurado e no conjunto elegível; requisições inválidas não alteram o estado.

O construtor aceita um `WinnerSelector` opcional para adaptação ao motor de domínio existente. O repositório verifica quantidade, unicidade e elegibilidade do resultado. Esse callback é código confiável do servidor, nunca entrada de API. `randomness_seed` é um nonce de auditoria; não permite reproduzir a seleção nem comprovar sua justiça. `is_verified` permanece falso.

Esses comandos não implementam `save(snapshot)` do `RaffleRepository` da Fase 0. `LiveRaffleService` chama o contrato `RafflePersistence`, incluindo criação atômica de sessão/sorteio e inscrição idempotente com `registerParticipant`. O serviço verifica o token do organizador antes dos comandos administrativos. `actor_role` é uma descrição de auditoria, não uma credencial.

## Redis e fallback local

`new RedisCache({ url })` usa ioredis, reconexão com espera crescente limitada a três segundos e comandos com timeout de um segundo. Sem URL ou durante indisponibilidade, usa memória local com TTL. `close()` encerra a conexão. A opção `client` permite injetar uma conexão existente; o cache assume seu encerramento.

`cacheKeys.session(id)`, `cacheKeys.rate(ip)` e `cacheKeys.presence(sessionId, participantId)` centralizam os namespaces. Segmentos são escapados para impedir injeção de glob. Os métodos são `get<T>`, `set`, `del` e `invalidatePattern`; a invalidação aceita chave exata ou prefixo com `*` no final, restritos a `meetstack:`. `get` retorna `null` em cache miss: o chamador consulta o repositório persistente e preenche o cache com `set`.

`heartbeat(sessionId, participantId, ttlSeconds = 30)` renova a presença; `activeCount(sessionId)` conta somente chaves ainda existentes. `rateLimit(ip, limit, windowSeconds)` usa um script Lua com `INCR` e `EXPIRE` atômicos e retorna `{ allowed, remaining, retryAfterSeconds }`. Configure a origem confiável do IP na camada HTTP antes de chamá-lo.

O fallback mantém até dez mil entradas por instância por padrão. Dados efêmeros podem ser descartados ao atingir esse limite. Durante falhas, presença e rate limiting são locais a cada processo; não garantem coordenação global. Na reconexão, chaves de cache modificadas durante a falha são invalidadas no Redis antes das próximas operações. Os dados locais não são promovidos a estado durável. Leituras locais durante uma falha podem estar desatualizadas, portanto não devem autorizar ações ou substituir consultas transacionais. Contadores locais de rate limiting não são reconciliados entre processos nem promovidos ao Redis.

## URLs e QR Codes

`new PublicUrlResolver({ mode, publicUrl, tunnelUrl })` resolve URLs de participantes com `resolve(code)` e gera PNG Data URL com `qrCode(code)` ou SVG com `qrCode(code, "svg")`.

| Modo    | Origem selecionada                         |
| ------- | ------------------------------------------ |
| `auto`  | `publicUrl`, ou `tunnelUrl` quando ausente |
| `quick` | `tunnelUrl`                                |
| `named` | `publicUrl`, ou `tunnelUrl` quando ausente |
| `off`   | Somente `publicUrl`; o túnel é ignorado    |

A origem deve ser HTTPS, sem usuário, senha, query string, fragmento, caminho adicional ou porta não padrão. IPs literais, hosts sem domínio e sufixos locais conhecidos são rejeitados. O resolver não faz DNS nem inicia processos de túnel; a configuração deve apontar para um domínio público controlado pelo operador. Ele não aceita nem repassa tokens administrativos. Sem origem válida, a geração falha em vez de usar o hostname de um container. O resultado tem a forma `${baseUrl}/session/${code}`; a existência dessa rota na aplicação web deve ser validada pela integração.

## Validação

`pnpm --filter @meetstack/core test` executa os testes isolados sem serviços externos. Para executar também os testes reais de PostgreSQL e Redis, forneça `MEETSTACK_TEST_DATABASE_URL` e `MEETSTACK_TEST_REDIS_URL` no ambiente, apontando exclusivamente para instâncias de teste. Sem essas variáveis, os testes de integração correspondentes são marcados como ignorados, não como aprovados.

Os testes de PostgreSQL aplicam as migrations, criam dados próprios e removem suas sessões ao terminar. Cobrem round-trip de `SessionStore`, expiração, constraints, inscrições concorrentes, rollback, disputa pela mesma rodada, exclusão de vencedores anteriores, revelação antecipada e idempotência. Os testes de Redis verificam TTL, presença e limitação concorrente de requisições.
