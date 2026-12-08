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

## Validação

Os testes HTTP usam um conversor injetado e verificam autenticação do deck, proxy público, limites e compensação. A conversão real é opt-in, pois exige ferramentas locais:

```sh
MEETSTACK_TEST_CONVERTER=1 pnpm --filter @meetstack/module-live-presentations exec vitest run test/document-converter.test.ts
pnpm --filter @meetstack/api exec vitest run test/presentation-import.test.ts
```

Não habilite contêiner privilegiado ou monte `docker.sock` para contornar falhas de isolamento. Valide o sandbox no ambiente de implantação antes de anunciar suporte à importação.
