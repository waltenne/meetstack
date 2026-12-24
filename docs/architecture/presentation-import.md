# Importação de apresentações

`POST /api/presentations/import?title=Minha%20apresentacao` recebe um corpo binário PDF (`application/pdf`) ou PPTX (`application/vnd.openxmlformats-officedocument.presentationml.presentation`). O limite é 15 MiB, com até 50 páginas e três tentativas por IP por minuto. Não aceita URLs remotas nem multipart.

A resposta `201` segue a criação de decks: `{ id, deck, hostToken }`. O token autoriza a leitura administrativa, edição e criação de sessão pelos endpoints existentes. O documento temporário é removido; não há download do original nem extração automática de notas, animações ou fragmentos. Cada página vira um PNG de até 1920 pixels no maior eixo. Os metadados do deck e URLs dos slides usam a persistência existente: PostgreSQL quando configurado, memória no desenvolvimento isolado. Não há alteração de schema ou migration.

Os PNGs são enviados ao adapter S3 configurado, inclusive RustFS. As URLs públicas usam `/api/presentations/decks/:id/slides/:slideId/image`, nunca o endpoint interno ou credenciais S3. O proxy verifica a presença do slide no deck persistido, serve apenas PNG e não retorna notas ou token administrativo. Remover um slide do deck também remove sua autorização no proxy; sessões anteriores que referenciem esse slide precisam ser recriadas. Os objetos ainda não são coletados automaticamente após edição.

O deck só é publicado após todos os uploads. Falhas anteriores à persistência tentam remover os objetos enviados. Não existe transação distribuída entre PostgreSQL e S3: encerramento abrupto ou falha de compensação pode deixar objetos órfãos sob `presentations/`. A reconciliação de `storage_files` não cobre esse prefixo.

## Conversão isolada

O servidor precisa de `bwrap`, `prlimit`, `pdfinfo`, `pdftoppm`, `libreoffice` e `unzip` no PATH padrão `/usr/bin:/bin`. Bubblewrap precisa criar namespaces de usuário, rede e processos. Ausência de ferramentas ou indisponibilidade do isolamento retorna `503`; não há execução sem sandbox como fallback.

O sandbox limpa o ambiente, não monta a aplicação nem seu diretório pessoal e desabilita rede. Monta somente executáveis/bibliotecas, configuração de fontes/LibreOffice e o diretório temporário da importação. Cada subprocesso tem timeout de 90 segundos, CPU de 60 segundos, espaço de endereçamento de 2 GiB e tamanho por arquivo de 64 MiB. Há um conversor ativo por instância. O loop de páginas interrompe novas conversões após cinco minutos; uploads também dependem dos timeouts do adapter S3. Não é um limite global de CPU ou disco do host: produção deve aplicar limites adicionais ao contêiner.

PPTX passa por inspeção do ZIP (limite declarado de 100 MiB descompactado, rejeição de macros e caminhos relativos ascendentes), LibreOffice headless para PDF e Poppler para PNG. Esses controles não substituem atualizações dos parsers. A conversão rasterizada não preserva conteúdo editável.

Referências: [isolamento Bubblewrap](https://github.com/containers/bubblewrap/blob/main/README.md) e [parâmetros LibreOffice](https://help.libreoffice.org/latest/lt/text/shared/guide/start_parameters.html).

## Pacotes Slidev

Ao abrir o modal de nova apresentação, o estúdio consulta `GET /api/presentations/sources`. A opção Slidev acompanha a fonte efetiva habilitada na configuração do módulo, independentemente da preferência pessoal de importações beta. A API também verifica essa configuração ao receber o ZIP.

`POST /api/presentations/import/slidev` recebe o ZIP gerado por `scripts/meetstack-slidev-pack.mjs` (`--base ./`, `routerMode: hash`, `--without-notes`). Todo arquivo de `dist/` precisa ter uma extensão estática conhecida (`html`, `js`, `mjs`, `css`, `json`, `map`, `txt`, `svg`, `png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `ico`, `woff`, `woff2`, `ttf`, `otf`, `wasm`, `mp4`, `webm`, `mp3`, `wav`, `ogg`); qualquer outro arquivo rejeita o pacote com `400 SLIDEV_FILE_TYPE_NOT_ALLOWED` antes de qualquer upload.

O runtime é servido por `GET /api/presentations/decks/:id/runtime/<capability>/*`. A rota é pública no middleware, mas exige a capability: um HMAC-SHA256 do id do deck com o hash do token administrativo do deck como chave (segredo que nunca sai do backend). Não há variável de ambiente nova; a capability sobrevive a reinícios e funciona entre instâncias. Ela é gravada na URL do slide quando o deck é criado, então cópias do deck feitas pelo estúdio ao iniciar uma sessão continuam funcionando. Requisições sem capability, com capability inválida ou de outro deck retornam `403`/`404`. A capability fica no caminho (e no `<base href>` injetado) para que carregamentos relativos do SPA a carreguem.

A plateia nunca recebe a URL do runtime: o estado público e `GET /api/presentations/:code/deck` sem token removem `externalEmbedUrl` de slides Slidev, pois o bundle contém todos os slides. Apenas respostas autorizadas (criação/leitura do deck com token, `stage-deck`, estado do host) a contêm. Decks Slidev importados antes dessa mudança têm URL sem capability e precisam ser reimportados. A capability não expira; revogue apagando e reimportando o deck. Ela aparece em logs de acesso HTTP, que devem ser tratados como sensíveis.

Toda resposta do runtime usa CSP com `sandbox` (origem opaca, sem `allow-same-origin`); apenas HTML recebe `allow-scripts`. Um SVG com `<script>` aberto diretamente não executa nem lê a origem do MeetStack; como imagem, continua funcionando. Como o documento sandboxed tem origem `null` e scripts de módulo são requisições CORS, as respostas do runtime enviam `Access-Control-Allow-Origin: *` (o acesso é controlado pela capability, sem cookies). Assets usam `Cache-Control: private` para não ficarem em caches compartilhados.

## Validação

Os testes HTTP usam um conversor injetado e verificam autenticação do deck, proxy público, limites e compensação. A conversão real é opt-in, pois exige ferramentas locais:

```sh
MEETSTACK_TEST_CONVERTER=1 pnpm --filter @meetstack/module-live-presentations exec vitest run test/document-converter.test.ts
pnpm --filter @meetstack/api exec vitest run test/presentation-import.test.ts
```

Não habilite contêiner privilegiado ou monte `docker.sock` para contornar falhas de isolamento. Valide o sandbox no ambiente de implantação antes de anunciar suporte à importação.
