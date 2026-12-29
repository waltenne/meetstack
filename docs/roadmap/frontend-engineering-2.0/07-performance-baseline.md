# 07 — Performance Baseline

> **SHA:** `599fb08a6a337da7cf08bb8bd4d7c1e29fada0f0` · **Ambiente:** Linux `x86_64`, Node `v24.15.0`, pnpm `10.34.9`, Vite `6.4.6`
> **Topologia:** Medições **laboratoriais** (não são RUM / dados reais de produção).

## 1. Build & Bundle Baseline (`@meetstack/web`)

| Métrica                           |                                                      Valor Baseline |
| :-------------------------------- | ------------------------------------------------------------------: |
| `tsc --noEmit` (`typecheck`)      |                                                  **PASS** (0 erros) |
| `vitest run` (`test`)             |      **PASS** — 7 arquivos, 35/35 testes em **611ms** (real 1,158s) |
| `vite build`                      | **28,71s** (total com `prebuild` `docs:index` + `tsc`: **39,156s**) |
| Entry JS (`index-DwSaI95W.js`)    |                            **1.036,67 kB raw** / **305,41 kB gzip** |
| CSS Global (`index-CEx3m8qw.css`) |                                                    **217,9 kB raw** |

### Maiores Chunks Lazy-Loaded

| Chunk                                |         Raw |      Gzip | Origem                     |
| :----------------------------------- | ----------: | --------: | :------------------------- |
| `elk-O5DQBFGD-D4ViFwib.js`           | 1.519,78 kB | 465,95 kB | Mermaid ELK layout         |
| `mermaid.core-BCK2az3t.js`           |   695,09 kB | 172,27 kB | Mermaid core               |
| `cynefin-EF2NZ3EQ-D6NHgW3E.js`       |   657,62 kB | 139,85 kB | Mermaid diagram            |
| `cytoscape.esm-Bw5aGq32.js`          |   451,17 kB | 144,50 kB | Mermaid graph              |
| `three.core-CXVYMSo7.js`             |   389,94 kB | 105,17 kB | Three.js core              |
| `three.module-BE-FByxd.js`           |   369,39 kB |  91,59 kB | Three.js module            |
| `search-pt-BR-pqK_JLHc.js`           |   280,32 kB |  64,98 kB | Índice de busca Docs PT-BR |
| `search-en-CMinVNte.js`              |   267,50 kB |  59,38 kB | Índice de busca Docs EN    |
| `katex-RYEII7GN.js`                  |   261,76 kB |  77,90 kB | KaTeX math                 |
| `MascotRacerThreeCanvas-CwcMjdIJ.js` |   198,15 kB |  62,99 kB | Mascot Racer 3D            |
| `SettingsView-CBZFWq4n.js`           |   191,11 kB |  44,57 kB | Settings/Admin             |
| `DocsView-C42Dh40r.js`               |    56,99 kB |  14,45 kB | Docs Portal                |
| `CinematicPodiumCanvas-DBGA3Zff.js`  |     42,5 kB |         — | Quiz 3D Podium             |

## 2. Métricas Laboratoriais Playwright (`vite preview`, sem API backend)

Fonte completa: [evidence/baseline-metrics.json](evidence/baseline-metrics.json).

| Rota             | Viewport / Tema | `domNodes` | `dcl` (ms) | `loadEvent` (ms) | Requests | JS Heap Usado | Console Errors | Overflow X |
| :--------------- | :-------------- | ---------: | ---------: | ---------------: | -------: | ------------: | -------------: | :--------: |
| `/`              | 1440×900 Light  |        254 |        463 |              471 |       15 |      10,68 MB |              8 |    Não     |
| `/`              | 1440×900 Dark   |        262 |        389 |              391 |       15 |      10,68 MB |              8 |    Não     |
| `/`              | 390×844 Light   |        258 |        287 |              289 |       15 |      10,68 MB |              8 |    Não     |
| `/`              | 1920×1080 Dark  |        262 |        413 |              416 |       15 |      10,68 MB |              8 |    Não     |
| `/docs`          | 1440×900 Light  |        797 |        457 |              460 |       22 |      11,35 MB |              6 |    Não     |
| `/settings`      | 1440×900 Light  |        116 |        360 |              363 |       28 |      12,11 MB |              7 |    Não     |
| `/presentations` | 1440×900 Light  |        254 |        982 |              984 |       15 |      10,68 MB |              8 |    Não     |
| `/quiz`          | 1440×900 Light  |        254 |        539 |              539 |       15 |      10,68 MB |              8 |    Não     |
| `/word-cloud`    | 1440×900 Light  |        198 |        516 |              519 |       37 |      12,11 MB |              8 |    Não     |
| `/raffle`        | 1440×900 Light  |        202 |        348 |              351 |       15 |      10,68 MB |              8 |    Não     |
| `/mascot-racer`  | 1440×900 Light  |        204 |        489 |              492 |       15 |      10,68 MB |              8 |    Não     |

## 3. Perfis de Dispositivos Representativos (Referência Lab vs Real)

| Perfil                             | Risco Principal Identificado                         | Status de Medição                      |
| :--------------------------------- | :--------------------------------------------------- | :------------------------------------- |
| Desktop (1440×900)                 | Entry JS > 1 MB raw, CSS global 217,9 kB             | Lab coletado (`baseline-metrics.json`) |
| Notebook                           | Build/CPU e WebGL em `MascotRacer`/`Podium`          | Lab pendente com API ativa             |
| Tablet                             | Responsividade de controles e touch targets          | Lab pendente                           |
| Smartphone intermediário (390×844) | `content-length` + parse de 305 kB gzip no boot      | Lab coletado (`home-mobile-light`)     |
| Smartphone recursos limitados      | Polling 1s–1,2s + clock 500ms em Mascot Racer        | Não medido em hardware real            |
| Telão Full HD (1920×1080)          | Retenção de texturas GPU no `MascotRacerThreeCanvas` | Lab coletado (`home-stage-1080p-dark`) |
