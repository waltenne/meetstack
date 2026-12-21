# 01 — Análise do Slidev upstream

## Referências verificadas

- [Código-fonte v53.2.0](https://github.com/slidevjs/slidev/tree/v53.2.0), commit `3de6c46befe3f003828e378408c48f21db16ea45` (tag anotada `412d6e8f8ae751856c0ee07c5ef299c87704bf90`).
- [Código-fonte v53.5.1](https://github.com/slidevjs/slidev/tree/v53.5.1), commit `5bbb54da59e6729da04a6e79632f45840879ee9b`. O comando `npm view @slidev/cli dist-tags --json` retornou `latest: 53.5.1` em 2026-12-18. A comparação usa o diff dos dois tags, sem assumir compatibilidade de execução.
- [Animações](https://sli.dev/guide/animations), [configurações](https://sli.dev/custom/) e [build/hosting](https://sli.dev/guide/hosting).

## Navigation engine

O arquivo `packages/client/composables/useNav.ts` define `SlidevContextNav`, `useNavBase`, `useNavState` e `useNav`. `packages/client/index.ts` exporta `useNav` e `useDarkMode` pelo entrypoint público. O cliente retorna a navegação compartilhada da aplicação, ou navegação local injetada quando executado dentro do contexto de um slide. O addon global deve usar a navegação efetiva do player.

- `next()` incrementa `queryClicks` até `clicksTotal`, então chama `advanceSlide()`; o debounce nativo pode suprimir um avanço rápido.
- `prev()` decrementa até `clicksStart`, então chama `prevSlide(true)`. O sentinel `CLICKS_MAX` seleciona o último click da página anterior e é reconciliado pelo contexto da página.
- `nextSlide()` e `prevSlide()` aceitam um booleano `lastClicks`. O padrão é `false`, que entra no início da página. `go(no, clicks)` limita clicks aos limites conhecidos da página e chama `router.push`. `goFirst` e `goLast` usam `go`.
- `hasNext` considera página e clicks. `hasPrev` usa número da página ou click maior que zero; a execução de `prev` considera também `clicksStart`.
- `clicksDirection` é atualizado nas operações direcionais. `navDirection` observa diferenças entre páginas e participa da transição.
- `packages/client/logic/route.ts` e `packages/client/setup/main.ts` definem query reativa e roteamento Vue Router em modo hash, history ou memory. O click zero é omitido por `navigate`. O estado pode aparecer como `/2?clicks=1` ou `#/2?clicks=1`, conforme a configuração.

Em `v53.5.1`, o diff de `useNav.ts` introduz navegação em grid com `goLeft`, `goRight`, `goUp`, `goDown` e corrige o range inicial de export em hash. As operações lineares e a semântica de clicks examinadas permanecem disponíveis. `useClicks.ts` não mudou entre os tags. `v-click.ts` mudou; sua fidelidade em 53.5.1 ainda requer testes de runtime.

## Animation engine

Em `packages/client/composables/useClicks.ts`, `createClicksContextBase` mantém mapas de contribuição relativa e máximos por elemento. `calculateSince`, `calculateRange` e `normalizeSingleAtValue` processam números absolutos, offsets relativos e intervalos. O `total` resulta do override de frontmatter ou do máximo efetivo de registros, tornando-se disponível após montagem. `register`/`unregister` e a reatividade dos mapas atualizam o estado. `clicksStart` é aplicado ao getter de posição e à navegação.

`packages/client/modules/v-click.ts` instala as diretivas e observa a atividade do click para alterar classes; `v-after` usa offset `+0`. Os componentes `builtin/VClick.ts`, `VClicks.ts` e `VAfter.ts` usam as diretivas e `modules/v-click-mount.ts` para montagem condicional. A contagem estática de ocorrências no Markdown não fornece o estado real, pois pode haver elementos simultâneos, ranges, overrides e componentes Vue.

`packages/client/modules/v-motion.ts`, `packages/client/builtin/ShikiMagicMove.vue`, `packages/slidev/node/syntax/codeblock/magic-move.ts`, `packages/client/logic/transition.ts` e `packages/client/styles/transitions.css` conectam animações e transições ao runtime original. A bridge deve observar a navegação após a montagem do contexto e confirmar a posição efetiva, sem reconstruir iframe ou reproduzir as animações no React.

## Runtime e preparação

`packages/slidev/node/cli.ts` fornece o comando oficial `build` e opções `--base`, `--out`, `--without-notes` e `--router-mode`. Em `packages/slidev/node/commands/build.ts` o build produz a SPA. `packages/slidev/node/vite/index.ts` compõe plugins de Markdown, Vue, UnoCSS, componentes, layouts, assets, configuração e extensões Vite. `node/vite/loaders.ts` suprime notas nos módulos gerados com `withoutNotes`; JavaScript de componentes arbitrários ainda pode conter informações privadas.

`packages/client/state/syncState.ts` implementa sincronização upstream por BroadcastChannel e storage em builds estáticos, enquanto `packages/client/state/shared.ts` e `drawings.ts` consomem esse mecanismo. Uma origem opaca de iframe impõe restrições de storage, cuja compatibilidade precisa ser demonstrada em runtime real. O controle MeetStack usa a sessão autorizada e não pode confiar na sincronização nativa entre documentos como autoridade distribuída.

## Matriz de compatibilidade inicial

| Funcionalidade                        | Upstream                         | MeetStack atual                                         | Classificação       | Prioridade e aceite                                           |
| ------------------------------------- | -------------------------------- | ------------------------------------------------------- | ------------------- | ------------------------------------------------------------- |
| SPA oficial                           | Build estático, Vite/Vue         | Pack usa CLI e iframe                                   | PARTIALLY SUPPORTED | P0: build real e navegação sem reload                         |
| Next/Previous                         | `next`/`prev`                    | Bridge chama funções, frontend não registra runtime 1.1 | PARTIALLY SUPPORTED | P0: quatro clicks, transição e reverso                        |
| Pular página                          | `nextSlide`/`prevSlide`          | Bridge passa `true`                                     | PARTIALLY SUPPORTED | P0: início correto da página                                  |
| Clicks dinâmicos                      | Contexto reativo, início e total | Snapshot carece de início e limites                     | PARTIALLY SUPPORTED | P0: fixture simultânea/relativa/absoluta                      |
| Sync distribuído                      | Estado compartilhado, presenter  | Backend com lease e ACK, cliente incompleto             | NOT SUPPORTED       | P0: host/stage/remote, refresh/reconexão                      |
| `v-clicks`, `v-after`, hide, ranges   | Diretivas e componentes          | Runtime embutido, sem teste real                        | NOT VERIFIED        | P1: comparar estado de cada etapa                             |
| Motion, Magic Move, transições CSS    | Vue e plugins de build           | Preservação esperada por SPA                            | NOT VERIFIED        | P1: comparação visual                                         |
| Tema, addons, UnoCSS, layout e assets | Vite plugins                     | Empacotamento existente                                 | NOT VERIFIED        | P1: fixture avançada e real                                   |
| ZIP prebuilt                          | SPA                              | Upload `dist/`, validação parcial                       | PARTIALLY SUPPORTED | P0: manifesto, checksums, raiz e assets                       |
| ZIP fonte                             | CLI com dependências             | Detecção e geração local                                | PARTIALLY SUPPORTED | P1: preparação confiável, sem execução arbitrária no servidor |
| Notas privadas                        | `--without-notes`                | Pack usa opção; import genérico desconhecido            | PARTIALLY SUPPORTED | P0: teste negativo de acesso público                          |
| Grid v53.5.1                          | Navegação 2D                     | Contrato linear                                         | OUT OF SCOPE        | P2: não anunciar controle 2D                                  |
| Runtime 53.5.1                        | APIs lineares mantidas no código | Sem homologação                                         | NOT VERIFIED        | P1: repetir fixtures na versão estável                        |

A classificação é uma baseline de código. Toda promoção a SUPPORTED exige evidência da funcionalidade executada em runtime. A prova de Chromium descrita no [relatório de baseline](00-discovery-and-baseline.md) confirmou a sequência dos quatro clicks no runtime oficial fora do iframe. Com o sandbox atual do MeetStack, o runtime 53.2.0 falhou na leitura de `localStorage` antes de emitir READY. Essa evidência confirma incompatibilidade operacional no ambiente embutido.
