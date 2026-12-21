# 09 — Evidência técnica da baseline

A suíte e os resultados completos estão no [relatório 00](00-discovery-and-baseline.md). Este documento descreve a prova isolada da incompatibilidade de runtime que orienta os próximos incrementos.

## Fixture sintética

Criar um diretório temporário com um `package.json` que declare `@slidev/cli` 53.2.0 e `@slidev/theme-default`, usando as dependências locais previamente instaladas no projeto confiável. Não copiar o conteúdo da apresentação real para o repositório. O arquivo `slides.md` usado na prova foi:

```md
---
theme: default
---

# First

---

# Four clicks

<div v-click>One</div>
<div v-click>Two</div>
<div v-click>Three</div>
<div v-click>Four</div>

---

# Last
```

Na raiz do MeetStack, com `FIXTURE_DIR` apontando para esse diretório:

```bash
pnpm slidev:pack --project "$FIXTURE_DIR" --output /tmp/meetstack-slidev-baseline/fixture.meetstack.zip
```

O build produziu a SPA e um ZIP de 337.922 bytes na execução de 2026-12-18. Esse tamanho depende da versão das dependências. O CLI efetivamente instalado era 53.2.0. A fixture não contém informação privada.

## Comparação de runtime em Chromium

A prova utilizou um servidor HTTP local temporário em `127.0.0.1`, extração do ZIP e duas rotas para o mesmo `dist/`. Um caminho serviu os arquivos diretamente. Outro aplicou CSP e CORS conforme `runtimeCsp()` e `SlidevRenderer.tsx` da baseline. Nenhum login, API administrativa ou banco de dados foi usado.

1. Abrir a rota direta `index.html#/2` com Playwright e viewport 1280×720.
2. Aguardar o heading `Four clicks`; registrar `location.hash` e pressionar `ArrowRight` cinco vezes, com 400 ms de intervalo para não depender de debounce.
3. Abrir uma página-pai contendo um iframe `sandbox="allow-scripts"` com `src="/runtime/index.html?ms_channel=baseline&ms_nonce=fixture"`, e registrar os eventos `message` e erros do browser.
4. Servir os assets com tipos MIME adequados e `Access-Control-Allow-Origin: *`. Para a rota sandbox, aplicar o valor de CSP abaixo (somente HTML permite scripts; arquivos restantes recebem `sandbox` sem `allow-scripts`).
5. Aguardar montagem e enviar `GO_TO_SLIDE`, versão 1.0.0, canal e nonce correspondentes ao iframe. Registrar ACK e estado recebido.

```text
sandbox allow-scripts; default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self';
```

### Saída observada

```text
direct routes ["#/2","#/2?clicks=1","#/2?clicks=2","#/2?clicks=3","#/2?clicks=4","#/3"]
sandbox events []
sandbox errors ["Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag."]
after command []
```

Essa execução reproduz especificamente a política de isolamento do renderer e do runtime HTTP; não é um teste de importação/restauração da sessão MeetStack. O resultado esperado após uma futura correção é READY com estado válido, ACK de cada click e de navegação reversa, sem erro de storage, mantendo o domínio administrativo isolado. A prova original foi executada com a bridge 1.0.0 existente. A versão 53.5.1 foi pesquisada no upstream, sem execução em Chromium nesta etapa.

## Retomada da certificação — 2026-12-18

A bridge 1.1.0 passa a usar os campos reais `clicksStart` e `hasPrev` do Slidev 53.2.0. Os parâmetros do canal e nonce são recuperados da URL da navegação inicial para sobreviver à normalização da rota pelo Slidev. A navegação dentro de um slide aguarda o método nativo `go` antes de confirmar o click. O iframe mantém `sandbox="allow-scripts"` e `allow="fullscreen"`.

O HTML servido pelo runtime instala armazenamento em memória por documento quando o navegador rejeita acesso a `localStorage` ou `sessionStorage`. O armazenamento não comunica com o host e os dados são descartados a cada carregamento. A configuração de wake lock do Slidev fica desabilitada nessa modalidade. A proteção por CSP e a origem opaca continuam aplicadas. O host filtra a janela remetente, a origem opaca e o envelope 1.1.0, e a bridge rejeita comandos de outra janela, versão, canal ou nonce.

Para gerar a fixture sintética com as dependências confiáveis mencionadas acima e executar os probes:

```bash
mkdir -p artifacts/slidev-qa/fixture
pnpm slidev:pack --project "$FIXTURE_DIR" --output "$PWD/artifacts/slidev-qa/fixture/fixture.meetstack.zip"
unzip -oq artifacts/slidev-qa/fixture/fixture.meetstack.zip -d artifacts/slidev-qa/fixture
E2E_EXTERNAL_SERVERS=1 PW_WORKERS=1 PW_RETRIES=0 pnpm exec playwright test e2e/live-presentations/iframe-security.spec.ts
E2E_EXTERNAL_SERVERS=1 PW_WORKERS=2 PW_RETRIES=0 pnpm exec playwright test e2e/live-presentations/iframe-security.spec.ts
```

A fixture é ignorada pelo Git. Os probes são condicionados à sua presença, portanto verificar a existência do ZIP e do `dist/index.html` antes da campanha. O teste marcado `@real-integration` exige API e Web de validação R1, storage real e a fonte Slidev habilitada. Os quatro probes locais verificam o runtime empacotado com o mesmo preparador de HTML usado pela API; o quinto testa a importação e a resposta HTTP reais.

### Resultados da retomada

- Slidev 53.2.0, bridge 1.1.0, fixture sintética de três slides e quatro clicks. Os probes validaram a sequência completa, o retorno de slide/click, o novo handshake após recarregar e a rejeição de mensagens de outra janela, canal, nonce e versão.
- Campanha A, `PW_WORKERS=1 PW_RETRIES=0`: 5 testes passaram (3,8 s).
- Campanha B, `PW_WORKERS=2 PW_RETRIES=0`: 5 testes passaram (2,6 s).
- Ambas as campanhas incluíram a importação ZIP real, armazenamento no RustFS de R1, carregamento do runtime via HTTP com CSP e o probe de isolamento no iframe importado. Web e API foram executados localmente a partir dos builds no ambiente isolado de certificação, com estado de configuração separado e repositório de identidade em memória. Esta evidência ainda não representa a reconstrução das imagens Docker ou homologação com PostgreSQL.
- O importador ignora exclusivamente `dist/_redirects`, o arquivo de configuração de hospedagem estática emitido pelo CLI. A lista permitida de tipos servidos pelo runtime não foi ampliada.
