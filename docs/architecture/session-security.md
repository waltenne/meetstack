# URLs e isolamento de sessões

## Contrato para navegação

`GET /api/sessions/:code` informa o `toolId` canônico. O cliente deve resolver a ferramenta antes de montar a interface. Erro de rede ou `404` em uma ferramenta não significa que a sessão pertence à outra. `/remote/:code` é controle de apresentação; códigos de sorteio não devem abrir esse controle.

URLs compartilháveis não contêm credenciais:

- `/session/:code`: participante/plateia; destino do QR Code.
- `/stage/:code`: telão.
- `/remote/:code`: controle; exige token por entrada explícita ou armazenamento local do organizador. Não transportar tokens por query ou fragmento.

`GET /api/sessions/:code/endpoint` retorna `{code,toolId,mode,url,isPublic,isLan,qrAvailable,message,qrSvg}`. O QR codifica somente a URL de participante. Sem endereço configurado, `url` e `qrSvg` são `null`. Código inválido retorna `400`; sessão inexistente/expirada, `404`; configuração insegura/infra indisponível, `503`; quota excedida, `429`.

A resolução usa `TUNNEL_MODE`, `PUBLIC_URL`, `TUNNEL_URL` e `LAN_URL` através de `PublicUrlResolver`. Não usa cabeçalhos `Host` ou `Forwarded`. Origens públicas devem ser HTTPS sem credenciais, path, query ou fragmento. LAN é uma opção explícita do operador, marcada `isLan`, e não é anunciada como pública. O endpoint tem rate limiting e `Cache-Control: no-store`.

## HTTP e sockets

Apresentações usam `/api/presentations/:code/{public,admin,deck,nav,blackout,timer,links,reactions,end}`. `/api/presentations/sessions` apenas cria uma sessão: recebe `{deckId}` e Bearer do proprietário do deck. A resposta fornece um token distinto, pertencente à sessão. O client TypeScript também aceita `createSession(deck)`, compondo criação de deck e sessão com tokens reais; erros permanecem erros.

O namespace `/presentations` autentica `{code,role,hostToken?}` no handshake. Roles aceitos: `host`, `stage`, `audience`. Campos desconhecidos são rejeitados. O namespace raiz atende sorteios com roles `host`, `screen`, `participant`. Códigos da ferramenta errada são recusados antes de ingressar nas salas. O cliente nunca escolhe uma sala diretamente; eventos `join` e `presentation:join` não concedem acesso.

Salas de apresentação: `presentation:<code>` e sufixos de role. Sorteios: `session:<code>` e `session:<code>:host`. Somente hosts autenticados recebem notas de orador. Mutação administrativa é HTTP autorizada; não há comandos administrativos recebidos por Socket.IO. Repositories verificam o tipo canônico da sessão ao carregar dados, inclusive em memória.

## Verificação e escopo

`apps/api/test/session-security.test.ts` exercita HTTP e Socket.IO reais, o client TypeScript usado pelo frontend, códigos trocados, roles inválidos, tentativa de ingresso em sala de host e projeções públicas sem tokens/notas. Também confere QR contra origem configurada e cabeçalhos forjados. O teste PostgreSQL `session-domain-guards.test.ts` cobre registros legados ligados à ferramenta incorreta.

Os arquivos TSX são mantidos pela track frontend. A auditoria identificou links antigos com `?token=`, roteamento por tentativa de endpoint inexistente e criação simulada de sessão após falha. Essas correções precisam ser verificadas nos testes E2E da integração; os testes de backend não comprovam sua remoção da interface.
