# 02 — Image Bloat Audit

## `meetstack-api` Bloat Findings (`/app/node_modules`: `444.9 MB`)

Because workspace modules (`@meetstack/module-*`) share a package with both server and presentation code, `pnpm --filter=@meetstack/api --prod --legacy deploy` copied **~340 MB of browser-only and build-only packages** into the production API image:

| Package / Path                                        |      Size | Classification                                 | Action                                      |
| :---------------------------------------------------- | --------: | :--------------------------------------------- | :------------------------------------------ |
| `mermaid@12.4.1` + `@mermaid-js/parser`               |  `142 MB` | Browser-only (Web UI)                          | **Removed safely**                          |
| `lucide-react@1.94.0`                                 |   `50 MB` | Browser-only (React icons)                     | **Removed safely**                          |
| `typescript@6.0.3` + `@types/*`                       |   `27 MB` | Build-time only                                | **Removed safely**                          |
| `three@0.187.0` + `@react-three/fiber`                |   `27 MB` | Browser-only (3D WebGL)                        | **Removed safely**                          |
| `es-toolkit` + `lodash-es`                            |   `22 MB` | Browser-only (Mermaid/UI)                      | **Removed safely**                          |
| `cytoscape` + `cytoscape-fcose` + `elkjs`             |   `24 MB` | Browser-only (Mermaid layout)                  | **Removed safely**                          |
| `framer-motion` + `motion-dom`                        |   `17 MB` | Browser-only (React animations)                | **Removed safely**                          |
| `react` + `react-dom`                                 |    `9 MB` | Browser-only                                   | **Removed safely**                          |
| `katex@0.18.10`                                       |    `5 MB` | Browser-only (Math rendering)                  | **Removed safely**                          |
| `/app/src`, `/app/test`, `*.map`, `*.d.ts`            |  `~18 MB` | Build/dev-only                                 | **Removed safely**                          |
| `libreoffice-impress` + `poppler-utils`               | `1.06 GB` | **Essential in runtime** (PPTX/PDF conversion) | **Preserved** (UNO directories kept intact) |
| `/usr/share/doc`, `/usr/share/man`, `/usr/share/info` |  `~10 MB` | Dev/docs-only                                  | **Removed safely**                          |

## `meetstack-web` Bloat Findings (`133 MB`)

| Component                                                                            |        Size | Classification               | Action                                                  |
| :----------------------------------------------------------------------------------- | ----------: | :--------------------------- | :------------------------------------------------------ |
| `nginx-module-njs`, `geoip`, `xslt`, `image-filter` (in `nginx-unprivileged:alpine`) | `~44–65 MB` | Unused dynamic Nginx modules | **Replaced base with `nginx-unprivileged:alpine-slim`** |
| Production `*.js.map` / `*.css.map`                                                  |    Optional | Debug-only                   | **Default `STRIP_SOURCEMAPS=true`**                     |
| `/usr/share/nginx/html` (`assets/`, `docs/`, `branding/`)                            |   `13.4 MB` | **Essential in runtime**     | **Preserved**                                           |
