# API de Live Presentations

## Persistência e autorização

`presentation_decks` guarda o deck e o hash SHA-256 do token de edição. A tabela `presentations` mantém o vínculo com `sessions`, um snapshot independente do deck, o estado da apresentação e o hash do token de host. A migration `0002_omniscient_crystal.sql` adiciona colunas opcionais à tabela existente; registros antigos não recebem credenciais nem acesso administrativo implícito.

Cada criação gera um token de 32 bytes via `randomBytes`, retornado uma única vez. O token da sessão é diferente do token do deck. Envie `Authorization: Bearer <hostToken>` nas operações administrativas. Tokens não entram em URLs, eventos ou snapshots públicos. Notas ficam disponíveis somente no deck autenticado e no snapshot do host.

O PostgreSQL serializa alterações por sessão com `SELECT ... FOR UPDATE`. Uma alteração incrementa `sessions.version`, grava o estado e confirma a transação antes de emitir eventos. Exceções no callback revertem a alteração. A implementação em memória usa exclusão mútua por sessão e cópia antes de alterar. Sem `DATABASE_URL`, ela é o fallback; uma falha de conexão configurada não troca silenciosamente a persistência para memória.

## HTTP

Prefixo: `/api/presentations`. Respostas usam `Cache-Control: no-store`.

| Método e caminho         | Autorização       | Entrada / resposta                                                              |
| ------------------------ | ----------------- | ------------------------------------------------------------------------------- |
| `POST /decks`            | Pública, limitada | `PresentationDeckCreateInput` → `{id, deck, hostToken}`                         |
| `GET /decks/:id`         | Token do deck     | Deck completo, incluindo notas                                                  |
| `PUT /decks/:id`         | Token do deck     | Campos parciais; não modifica sessões já criadas                                |
| `POST /sessions`         | Token do deck     | `{deckId}` → `{id, code, hostToken}`                                            |
| `GET /:code/public`      | Pública           | `PresentationPublicState`                                                       |
| `GET /:code/deck`        | Pública           | Snapshot do deck para cache offline, sem notas nem links não liberados          |
| `GET /:code/admin`       | Token da sessão   | Estado com notas do slide atual                                                 |
| `POST /:code/nav`        | Token da sessão   | `{slideIndex, stepIndex?}`                                                      |
| `POST /:code/blackout`   | Token da sessão   | `{isBlackout}`                                                                  |
| `POST /:code/timer`      | Token da sessão   | `{action: "start" \| "pause" \| "reset"}`                                       |
| `POST /:code/links`      | Token da sessão   | `{linkId, released}`                                                            |
| `POST /:code/end`        | Token da sessão   | Encerra a sessão                                                                |
| `POST /:code/reactions`  | Pública, limitada | `{emoji}` → `{reactions}`                                                       |
| `POST /:code/poll/voter` | Pública, limitada | `{voterId}` assinado para a sessão                                              |
| `POST /:code/poll/vote`  | Pública, limitada | `{choice: "up" \| "down", cid: voterId}` → `{poll}`; `403` sem `voterId` válido |

Índices são baseados em zero. `stepIndex` é a quantidade de passos visíveis, de zero até o número de passos do slide. O servidor rejeita limites inválidos e comandos após o encerramento. O cronômetro usa o relógio do servidor; `elapsedSeconds` recebido do cliente não altera o tempo. Links aceitam apenas HTTP/HTTPS sem credenciais na URL. Identificadores de slides, passos e links devem ser únicos em seus respectivos conjuntos.

Erros: `400` entrada inválida; `401` token ausente; `403` token incorreto; `404` recurso inexistente; `409` conflito de domínio; `429` limite com `Retry-After`; `503` indisponibilidade sem detalhes internos.

## Socket.IO

O namespace `/presentations` compartilha o servidor HTTP e o caminho `/socket.io/` com o sorteio, que mantém o namespace padrão. Conexão:

```typescript
io("/presentations", {
  auth: { code, role: "stage" },
});
```

Papéis: `host`, `stage`, `audience`. O host precisa de `auth.hostToken`. Salas são atribuídas pelo servidor: `presentation:<code>` e `presentation:<code>:<role>`. O cliente não pode escolher salas arbitrárias. Comandos administrativos passam pela API HTTP; não há comandos de escrita pelo socket.

`presentation:snapshot` é enviado na conexão, reconexão e após comandos. O snapshot da sala host pode conter `speakerNotes`; as demais salas recebem a projeção pública. Eventos específicos: `presentation:slide_changed`, `presentation:step_changed`, `presentation:blackout_toggled`, `presentation:timer_updated`, `presentation:links_updated`, `presentation:ended`. Reações são persistidas individualmente e agrupadas em bursts de 250 ms, limitados aos 50 itens recentes, em `presentation:reaction_burst`.

## Limites e operação

- Limites por IP/instância: 10 decks/min, 20 sessões/min, 240 comandos/min/sessão, 30 reações/min/sessão e 30 conexões/min. O limitador existente combina Redis com janela local defensiva.
- O adapter Socket.IO padrão transmite somente dentro da instância. Múltiplas instâncias exigem adapter distribuído antes de prometer broadcasts entre processos.
- O deck público permite renderização offline sem expor notas; reconciliação de navegação offline é responsabilidade do frontend. Comandos offline não são aceitos como autoridade pelo backend.
- O backend não entrega conteúdo privado a um cache público. O estado é lido da persistência; snapshots de resposta não são cacheados no Redis.
- Votos da enquete só contam com um `voterId` emitido por `POST /:code/poll/voter` (HMAC com o hash do token da sessão, 60 emissões/min por IP). A plateia é anônima: quem limpa o navegador recebe um novo votante, mas um cliente não cria votantes além da cota, nem pelo socket `presentation:poll_vote`. O cliente pede o `voterId` ao abrir a página e o guarda por sessão.
- A configuração existente de proxy determina o IP observado; clientes atrás do mesmo proxy podem compartilhar limites.

Execute migrations pelo mecanismo oficial `pnpm --filter @meetstack/core db:migrate`. Os testes PostgreSQL usam `MEETSTACK_TEST_DATABASE_URL` apontando para um banco de teste migrado. Não use um banco de produção para essa suíte.
