# Arquivos de sessão

O backend mantém metadados em `storage_files` e conteúdo no adapter S3. Sem PostgreSQL configurado, o repository em memória atende testes e desenvolvimento; não recupera metadados após reinício. As migrations oficiais são executadas por `pnpm --filter @meetstack/core db:migrate`.

## Upload

`POST /api/storage/upload?tool=live-presentations&sessionCode=ABC123&filename=slide.png` recebe o arquivo como corpo binário, com seu `Content-Type` e `Authorization: Bearer <hostToken>`. O token pertence à sessão, não ao deck. Multipart de formulário não é suportado.

Tipos aceitos: PNG, JPEG, GIF, WebP e PDF. O limite é 15 MiB (15.728.640 bytes), verificado durante a leitura, mesmo sem `Content-Length`. O backend confere a assinatura inicial do formato, calcula SHA-256 e usa um arquivo temporário privado para validar antes do envio S3. Não mantém o arquivo inteiro na memória. O temporário é removido em sucesso e falha. A inspeção de assinatura não substitui antivírus nem validação completa do documento. SVG e HTML não são aceitos.

A resposta `201` contém `id`, `url`, `tool`, `sessionCode`, `filename`, `contentType`, `sizeBytes`, `sha256`, `status`, `createdAt` e `updatedAt`. A URL é sempre relativa: `/api/storage/files/:id`. Chaves S3 e hashes de autorização não são expostos. O registro só é publicado após o upload; falha na persistência dispara remoção compensatória do objeto.

## Leitura e autorização

- `GET /api/storage/files/:id`: stream público, acessível a quem possui o UUID. Suporta um intervalo `Range`, resposta `206`, `Content-Range`, `Content-Length`, ETag e `Accept-Ranges`. Intervalos inválidos recebem `416`. Cache exige revalidação para não manter arquivos removidos. PDFs usam download como anexo; respostas têm `nosniff` e CSP sandbox.
- `GET /api/storage/files/:id?metadata=true`: metadados públicos, sem segredos.
- `GET /api/storage/files/:id/presigned`: exige token do proprietário. Retorna `{url,presignedUrl,expiresIn:3600}` quando há endpoint público de assinatura ou AWS padrão. Credenciais temporárias podem expirar antes de uma hora. Com endpoint customizado sem `S3_PUBLIC_ENDPOINT`, retorna `{url:"/api/storage/files/:id",expiresIn:null}`. `S3_PUBLIC_URL` não é usado para substituir uma assinatura.
- `DELETE /api/storage/files/:id`: exige token do proprietário. Marca o registro como excluído antes de remover do S3, bloqueando novas leituras mesmo em falha do provedor. Repetição é segura; sucesso retorna `204`.
- `GET /api/storage/sessions/:code?tool=live-presentations`: exige token da sessão. Retorna `{files,nextCursor}`. Passe `after=<nextCursor>` para a próxima página, limitada a 100 registros. Arquivos excluídos não aparecem, mas contam no cursor.
- `POST /api/storage/reconcile`: exige token da sessão e corpo `{tool,sessionCode,after?}`. Verifica até 100 registros; retorna `{checked,missing,deleted,nextCursor}`. Repete remoções de objetos marcados como excluídos e relata IDs ausentes no S3. Erros de acesso não são classificados como arquivo ausente.

Uploads e ações administrativas usam o rate limiter existente; Redis strict continua fail-closed. Arquivos são recursos de apresentação públicos por UUID, não um cofre de documentos privados. Não envie notas privadas, credenciais ou dados pessoais a esses endpoints. URLs assinadas não devem ser registradas em logs.

## Consistência e limites

PostgreSQL e S3 não compartilham uma transação. O processo pode parar depois do upload e antes da persistência, deixando um objeto órfão. A reconciliação HTTP é limitada à sessão autenticada: não lista nem remove objetos desconhecidos do bucket, não restaura bytes ausentes e não altera metadados de arquivos ausentes. Inventário global e recuperação de backup ficam a cargo da operação. URLs já assinadas podem continuar válidas até expirar caso a exclusão S3 falhe; tombstones bloqueiam o proxy imediatamente.

`imageFileId` é opcional no `SlideContentSchema`, usado tanto no deck quanto em suas entradas de criação. `imageUrl` já existia. `prizeImageUrl` é opcional na criação e no estado público do sorteio, persistido nos dois repositories. A referência de arquivo não transfere propriedade nem autorização.

Testes de integração opcionais usam `MEETSTACK_TEST_DATABASE_URL` e `MEETSTACK_TEST_S3_ENDPOINT`, com as credenciais de teste S3 descritas em `hybrid-backend-adapters.md`. A validação contra contas cloud reais depende de credenciais do operador.
