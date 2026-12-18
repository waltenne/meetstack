# Adapters de infraestrutura híbrida

Os modos são independentes. Sem configuração, a API mantém PostgreSQL e Redis opcionais e storage desativado. Configurar um serviço externo não autoriza fallback silencioso de estado durável.

## PostgreSQL

`createDatabase` aceita `DatabaseOptions`, que estende `pg.PoolConfig` com `mode: "local" | "external"`. Parâmetros avançados do pool, opções TLS, certificados de cliente, `application_name` e timeouts podem ser fornecidos pelo chamador.

| Variável                         | Padrão  | Uso                                                      |
| -------------------------------- | ------- | -------------------------------------------------------- |
| `DATABASE_MODE`                  | `local` | `external` exige conexão e TLS verificado                |
| `DATABASE_URL`                   | Ausente | Sem URL no modo local, a API usa repositories em memória |
| `DATABASE_SSL_CA`                | Ausente | CA PEM, com quebras reais ou `\n`                        |
| `DATABASE_POOL_MAX`              | `10`    | Máximo de conexões por processo                          |
| `DATABASE_CONNECTION_TIMEOUT_MS` | `3000`  | Tempo máximo para conexão                                |
| `DATABASE_IDLE_TIMEOUT_MS`       | `30000` | Encerramento de conexões ociosas                         |
| `DATABASE_STATEMENT_TIMEOUT_MS`  | `10000` | Limite de execução de statements                         |

No modo externo, certificados são verificados; `ssl: false` e `rejectUnauthorized: false` são rejeitados. `sslmode=require` vindo de uma URL de provedor é substituído por TLS com verificação de identidade. `sslmode=disable`, `allow`, `prefer` e `no-verify` são rejeitados. Certificados configurados por caminho na URL devem ser movidos para as opções SSL explícitas. Isso evita que parâmetros da URL sobrescrevam o objeto SSL, comportamento documentado pelo [node-postgres](https://node-postgres.com/features/ssl).

Neon e Supabase podem fornecer endpoints diretos ou de pooling. RDS pode exigir uma CA fornecida pelo operador. Escolha a URL apropriada ao plano e ao tipo de operação; não se deduz o provedor pelo hostname. Migrations usam a mesma configuração TLS e o comando oficial `pnpm --filter @meetstack/core db:migrate`; quando necessário, execute-o com uma URL direta específica para migrations.

## Redis

`RedisCache` aceita `strictMode`, `tls`, `connectTimeout` e `commandTimeout`. A reconexão mantém backoff limitado e não enfileira operações durante indisponibilidade.

| Variável                   | Padrão               | Uso                                                                         |
| -------------------------- | -------------------- | --------------------------------------------------------------------------- |
| `REDIS_MODE`               | `local`              | `external` exige `rediss://` e ativa strict mode                            |
| `REDIS_URL`                | Ausente              | URL TCP Redis, com usuário/senha quando exigidos                            |
| `REDIS_STRICT_MODE`        | Automático pelo modo | `true` também habilita strict no modo local; `false` é inválido em external |
| `REDIS_TLS_CA`             | Ausente              | CA PEM opcional                                                             |
| `REDIS_CONNECT_TIMEOUT_MS` | `3000`               | Timeout de conexão da API                                                   |
| `REDIS_COMMAND_TIMEOUT_MS` | `1000`               | Timeout de comandos                                                         |

Use a conexão TCP TLS oferecida por Upstash ou Redis Cloud, não a API REST HTTP. O cliente suporta autenticação ACL pela URL, TLS com verificação e SNI para hostnames DNS. Parâmetros query na URL são rejeitados para impedir que sobrescrevam opções de segurança ou reconexão. A configuração segue o [cliente ioredis](https://redis.io/docs/latest/develop/clients/ioredis/connect/).

Sem strict mode, o fallback local existente continua disponível. Com strict mode, todas as operações de cache, presença e rate limiting recusam indisponibilidade com `RedisUnavailableError`, sem leitura/escrita alternativa em memória. `CriticalRateLimiter` propaga esse erro; as rotas críticas retornam `503`, em vez de liberar uma quota local. O modo strict não torna o adapter Socket.IO distribuído: broadcasts entre instâncias ainda exigem um adapter próprio.

## Object storage

`S3StorageAdapter`, exportado somente por `@meetstack/core/server`, usa AWS SDK v3 e aceita endpoints S3-compatible. A API disponibiliza o adapter aos componentes de servidor em `app.storage` e oferece [rotas de arquivos de sessão](storage-api.md) com autorização de host para upload e exclusão.

| Variável                                   | Padrão                               | Uso                                                                                        |
| ------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------ |
| `STORAGE_MODE`                             | `off`                                | `off`, `local` ou `external`                                                               |
| `S3_ENDPOINT`                              | Ausente                              | Obrigatório em local; ausente em external usa endpoint AWS da região                       |
| `S3_PUBLIC_ENDPOINT`                       | Ausente                              | Endpoint acessível ao navegador usado para assinar URLs; não modifica o endpoint de upload |
| `S3_REGION`                                | `us-east-1`                          | Use `auto` para R2 ou a região indicada pelo provedor                                      |
| `S3_BUCKET`                                | Ausente                              | Obrigatório quando storage está ativo                                                      |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Ausentes                             | Fornecidos juntos; sem ambos, usa a cadeia de credenciais do SDK                           |
| `S3_SESSION_TOKEN`                         | Ausente                              | Credencial temporária opcional, junto do par explícito                                     |
| `S3_FORCE_PATH_STYLE`                      | `true` em local, `false` em external | Configurável conforme o endpoint                                                           |
| `S3_PUBLIC_URL`                            | Ausente                              | Base completa de objetos já públicos; inclui o bucket/prefixo quando necessário            |

Endpoints externos exigem HTTPS. Endpoints e bases públicas não podem carregar credenciais, query ou fragmentos. `S3_PUBLIC_ENDPOINT` gera a assinatura para o host público correto; substituir o hostname depois de assinar invalida SigV4. `S3_PUBLIC_URL` é diferente: retorna uma URL sem assinatura e não altera a política de acesso do bucket. Configure-a somente se os objetos já forem públicos. URLs assinadas são credenciais temporárias de acesso ao objeto e não devem entrar em logs.

Métodos:

- `upload(key, body, {contentType?, contentLength?})`: aceita string, bytes ou stream Node; usa multipart com partes de 5 MiB, duas partes em paralelo e cleanup de upload incompleto em falha. Não carrega arquivos inteiros na memória.
- `download(key, {range?})`: retorna stream e metadados, incluindo `contentRange`; o chamador deve consumir ou destruir o stream.
- `delete(key)`: remove o objeto.
- `exists(key)`: verifica o objeto via HEAD; somente `404` significa ausente, erros de permissão continuam sendo falhas.
- `getSignedDownloadUrl(key, expiresIn = 3600)`: assinatura pelo endpoint público configurado ou AWS padrão; retorna `undefined` para endpoint customizado sem endpoint público, permitindo uso do proxy da API.
- `getPublicOrSignedUrl(key, expiresIn = 900)`: URL pública configurada ou assinatura com validade entre 1 e 604800 segundos. Credenciais temporárias podem expirar antes desse prazo.
- `ensureBucket({createIfMissing?})`: verifica acesso; cria somente quando explicitamente solicitado e o HEAD retorna `404`. Não tenta criar após `403`.
- `close()`: encerra os clientes de transporte e assinatura.

A API cria o bucket ausente apenas em `STORAGE_MODE=local`. Em external, o operador provisiona previamente o bucket e as permissões. RustFS usa endpoint local e path-style; AWS pode usar credenciais de workload; R2 usa endpoint da conta e região `auto`; B2 usa endpoint e região fornecidos pela conta. As referências dos provedores são [Cloudflare R2](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-javascript-v3/) e [Backblaze S3-compatible API](https://www.backblaze.com/docs/cloud-storage-s3-compatible-api).

Checksums automáticos são limitados a operações que os exigem (`WHEN_REQUIRED`), para interoperabilidade S3-compatible. Esse é um modo suportado pelo [AWS SDK](https://docs.aws.amazon.com/sdkref/latest/guide/feature-dataintegrity.html); não substitui verificação de integridade adicional quando a aplicação a exigir.

## Readiness, testes e limites

O startup recusa PostgreSQL configurado indisponível, Redis strict indisponível ou storage configurado inacessível. `/health` inclui `database`, `redis` e `storage`, sem URLs ou credenciais. Preserva o HTTP 200 existente e sinaliza falhas por `status: "degraded"`; probes devem interpretar esse campo. O fechamento encerra pool, Redis e storage.

Testes unitários cobrem parsing de envs, TLS obrigatório, diagnósticos sem valores secretos, quotas fail-closed, streaming/ranges, assinatura e criação de bucket. Integrações opcionais usam:

- `MEETSTACK_TEST_DATABASE_URL` e `MEETSTACK_TEST_REDIS_URL` para PostgreSQL/Redis de teste;
- `MEETSTACK_TEST_S3_ENDPOINT`, `MEETSTACK_TEST_S3_ACCESS_KEY_ID` e `MEETSTACK_TEST_S3_SECRET_ACCESS_KEY` para um servidor S3 de teste;
- `MEETSTACK_TEST_TLS_CA`, `MEETSTACK_TEST_TLS_DATABASE_URL` e `MEETSTACK_TEST_TLS_REDIS_URL` para verificar confiança TLS contra serviços de teste.

O CI roda as integrações de PostgreSQL e S3 contra PostgreSQL 16 e RustFS 1.0.7 em service containers, depois de aplicar as migrações com `pnpm --filter @meetstack/core db:migrate`.

RustFS 1.0.6 foi validado localmente com multipart, range, download assinado e remoção. PostgreSQL e Redis foram testados com certificados confiáveis e não confiáveis em containers isolados. Validação em contas reais AWS/R2/B2/Neon/Supabase/RDS/Upstash/Redis Cloud permanece pendente de credenciais e configuração do operador.
