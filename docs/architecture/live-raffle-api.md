# Live Raffle: API e realtime

`LiveRaffleService`, no módulo `live-raffle`, valida entradas, autentica o organizador e chama o contrato `RafflePersistence`. O startup da API injeta `PostgresRaffleRepository` quando `DATABASE_URL` está configurada; sem ela, usa `InMemoryLiveRaffleRepository`. Os adaptadores em memória da Fase 0 continuam disponíveis para seus testes existentes.

Com PostgreSQL configurado, uma falha de conexão impede o startup. A API não troca silenciosamente dados duráveis por memória. A criação da sessão e do sorteio ocorre na mesma transação, utilizando `PostgresSessionRepository`. Colisões de código público são repetidas até dez vezes; outros erros não são tratados como colisão.

## Autorização e privacidade

A criação gera `hostToken` com 32 bytes de `node:crypto.randomBytes`, codificados em 64 caracteres hexadecimais. O token é retornado apenas nessa resposta. O banco armazena seu SHA-256 em `raffle_sessions.host_token_hash`; a autorização compara hashes com `timingSafeEqual`. Ações administrativas exigem `Authorization: Bearer <hostToken>`. Um token de outra sessão não autoriza a operação.

O token não deve aparecer em URLs, QR Codes, logs, screenshots ou fixtures versionadas. Todas as respostas das rotas de sorteio têm `Cache-Control: no-store`. Nomes de participantes são públicos nos eventos de inscrição e nas rodadas reveladas. Telefones opcionais são normalizados e transformados em HMAC-SHA256 com uma chave específica da sessão antes da persistência; nem o telefone nem seu hash são retornados pela API.

O Mascot Racer usa um sorteio por baixo de cada corrida, mas não guarda o `hostToken` do sorteio. Ele emite seus próprios tokens de apresentador (persistindo só os SHA-256, até 10 por sessão) e chama as operações de host do sorteio por `LiveRaffleService.trustedHost()`, ligado em `apps/api/src/server.ts`. Esse acesso não verifica token e nunca é exposto por rota HTTP: quem chama autoriza a requisição antes.

A migration `0001_tidy_thunderball.sql` adiciona `host_token_hash` e `registrations_open`. Sessões anteriores continuam no banco, mas não recebem tokens fabricados: se não têm hash de organizador, a autorização é recusada. Não há recuperação ou rotação de token neste incremento.

## HTTP

Os schemas compartilhados ficam em `packages/contracts/src/raffle.ts`. Campos desconhecidos nos bodies são recusados. Códigos públicos são normalizados para maiúsculas.

| Método e rota                                       | Entrada                                              | Resposta                                         | Acesso                   |
| --------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------ | ------------------------ |
| `POST /api/raffle/sessions`                         | `{ title, maxWinnersPerDraw?, allowRepeatWinners? }` | `{ id, code, hostToken }`                        | Público, limitado por IP |
| `GET /api/raffle/:code/public`                      | —                                                    | Snapshot público                                 | Público                  |
| `GET /api/raffle/:code/admin`                       | Bearer                                               | Snapshot e `rounds` reveladas                    | Organizador              |
| `POST /api/raffle/:code/registration`               | `{ state: "open" \| "closed" }`                      | Snapshot atualizado                              | Organizador              |
| `POST /api/raffle/:code/participants`               | `{ name, phone? }`                                   | `{ id, name, created, totalParticipants }`       | Público                  |
| `POST /api/raffle/:code/draw`                       | `{ roundNumber, count }`                             | `{ roundNumber, drawnAt, revealAt }`             | Organizador              |
| `POST /api/raffle/:code/reveal`                     | `{ roundNumber }`                                    | `{ roundNumber, winnerParticipantIds, winners }` | Organizador              |
| `GET /api/raffle/:code/history`                     | —                                                    | `{ rounds }`                                     | Público                  |
| `GET /api/raffle/:code/result?participantId=<uuid>` | ID retornado na inscrição                            | `{ participantId, hasWon, rounds }`              | Público                  |

O snapshot contém `id`, `code`, `title`, `state`, `totalParticipants`, `currentRound`, `allowRepeatWinners`, `registrationsOpen`, `maxWinnersPerDraw` e `pendingDraw`. `currentRound` começa em zero e representa a última rodada criada; o próximo draw envia `currentRound + 1`. `pendingDraw` contém somente rodada e horários, ou `null`. Cada rodada revelada contém `roundNumber`, `drawnAt`, `revealAt`, `revealedAt` e `winners: [{ id, name }]`.

Inscrições novas retornam HTTP 201; retries idempotentes retornam HTTP 200 com o mesmo ID e `created: false`. O nome é normalizado com NFKC, trim e redução de espaços; a deduplicação ignora caixa. Telefone tem de conter de sete a quinze dígitos após normalização; omita `phone` quando vazio. Nome e telefone que apontem para dois participantes diferentes geram conflito. Retries de participantes existentes continuam idempotentes após o fechamento das inscrições.

Uma inscrição ou mudança de estado bloqueia a linha do sorteio com `FOR UPDATE`. O draw exige a rodada esperada, fecha as inscrições, seleciona vencedores e grava o histórico na mesma transação. O banco impede duplicação de rodada, e o repositório impede participantes repetidos no mesmo draw. Vencedores de rodadas anteriores são excluídos quando `allowRepeatWinners` é falso. A abertura de inscrições é recusada durante um draw pendente.

O countdown tem cinco segundos definidos pelo servidor. O cliente não pode reduzir esse prazo pelo body. A revelação exige ação explícita do organizador e usa o relógio do PostgreSQL. Mesmo após `revealAt`, histórico e resultado continuam vazios até o commit de `revealDraw`. Retries da revelação não criam outra entrada de auditoria. Snapshot administrativo também não revela os vencedores antecipadamente.

Erros: HTTP 400 para entradas inválidas, 401 para token ausente, 403 para token inválido, 404 para sessão/participante inexistente, 409 para conflito de estado ou rodada, 429 com `Retry-After` para quota excedida e 503 para falhas internas de persistência. Respostas de falha interna não incluem SQL ou credenciais.

## Socket.IO

O gateway usa o mesmo servidor HTTP do Fastify em `/socket.io/`. O cliente envia `auth: { code, role, hostToken? }`, com `role` igual a `host`, `participant` ou `screen`. A conexão de host exige o mesmo token da API; a conexão pública não exige token. `Authorization: Bearer` também é aceito na conexão de host quando o cliente consegue enviar esse header.

Todos os clientes autorizados entram em `session:${code}`. Somente hosts autorizados entram também em `session:${code}:host`. Não há evento de cliente que permita escolher salas arbitrárias ou executar mutações. O gateway valida a origem configurada para o handshake e limita conexões por endereço remoto.

| Evento               | Payload                                                                           |
| -------------------- | --------------------------------------------------------------------------------- |
| `raffle:snapshot`    | Snapshot público com `rounds` reveladas; enviado na conexão/reconexão             |
| `participant:joined` | `{ count, participantName }`; somente para inscrição nova                         |
| `raffle:state`       | `{ state, registrationsOpen }`                                                    |
| `raffle:countdown`   | `{ roundNumber, revealAt, durationSeconds: 5 }`                                   |
| `raffle:winners`     | `{ roundNumber, winners: [{ id, name }] }`; somente depois do commit de revelação |

O cliente deve usar `revealAt` para atualizar o relógio visual e consultar o snapshot após reconectar. Eventos não são uma fonte durável; o histórico vem do PostgreSQL. O adapter Socket.IO é local à instância neste incremento. Implantação com várias instâncias requer um adapter de broadcast compartilhado; Redis de cache sozinho não distribui os eventos Socket.IO.

## Cache e quotas

Snapshots públicos usam cache-aside com TTL de três segundos. Inscrição, abertura/fechamento, draw e reveal invalidam a chave da sessão. Autorização, sorteio, histórico e resultados consultam o repositório; não dependem de cache para decidir permissões ou revelar vencedores. Uma leitura pública concorrente à invalidação pode permanecer desatualizada até o TTL.

Criação permite dez requisições por minuto/IP, inscrição sessenta por minuto/IP/sessão, draw seis por minuto/sessão e conexão Socket.IO trinta por minuto/endereço remoto. A API mantém uma janela deslizante local em paralelo com o contador atômico Redis. Assim, queda ou reconexão do Redis não reinicia a quota local. A tabela de quotas tem capacidade limitada e recusa novas chaves quando cheia, sem descartar quotas ainda ativas.

Na ausência de Redis, o limite é por instância. `request.ip` usa o endereço de conexão do Fastify: headers encaminhados não são aceitos como prova de identidade de rede. Atrás de um reverse proxy, clientes podem compartilhar a quota; a implantação deve configurar uma política de proxy confiável antes de habilitar IPs encaminhados. Tokens de organizador não aparecem nas chaves de rate limiting.

## Validação e operação

Na raiz do repositório, compile as dependências de workspace e aplique a migration oficial antes de iniciar uma API com PostgreSQL:

```sh
pnpm build
pnpm --filter @meetstack/core db:migrate
pnpm --filter @meetstack/api start
```

O runner de migrations usa `DATABASE_URL`. Os testes isolados não exigem Docker. Para integração real, use um banco de teste migrado em `MEETSTACK_TEST_DATABASE_URL` e, opcionalmente, Redis de teste em `MEETSTACK_TEST_REDIS_URL`, então execute `pnpm --filter @meetstack/api test`. Esses testes abrem novas instâncias de API e pools, verificam persistência da autorização/histórico, disputas de inscrição e draw, e esperam o prazo real de revelação. Sem a variável de banco, essa integração é explicitamente ignorada.

As suítes do módulo e da API cobrem autorização, tokens de outra sessão, idempotência, revelação antecipada, quotas durante falhas, snapshots e eventos Socket.IO. Elas não substituem a validação das telas e do proxy Docker feita na integração frontend/infraestrutura.
