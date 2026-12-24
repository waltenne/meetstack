# 05 — Benchmark Before & After

All measurements collected on the same host (`linux/amd64`, Docker BuildKit).

| Metric                                                 |                Before |                        After |                Reduction |
| :----------------------------------------------------- | --------------------: | ---------------------------: | -----------------------: |
| **API Image (`meetstack-api`)**                        |             `2.28 GB` |                    `1.85 GB` |   **−18.9%** (`−430 MB`) |
| **API `/app/node_modules`**                            |            `444.9 MB` |                    `83.7 MB` | **−81.2%** (`−361.2 MB`) |
| **Web Image (`meetstack-web`)**                        |              `133 MB` |                    `63.3 MB` |  **−52.4%** (`−69.7 MB`) |
| **Own Images Combined**                                |             `2.41 GB` |                    `1.91 GB` |   **−20.7%** (`−500 MB`) |
| **Full Local Stack (API + Web + PG + Redis + RustFS)** |             `3.41 GB` |                    `2.91 GB` |   **−14.7%** (`−500 MB`) |
| **Build Context (API / Web)**                          |   `~1.2 MB / ~5.8 MB` |           `758 KB / 5.34 MB` |  Clean (`0.1s` transfer) |
| **Web Cold Build**                                     |                `~90s` |                      `75.9s` |               **−15.7%** |
| **Web Cached Build**                                   |               `~2.5s` |                      `1.56s` |               **−37.6%** |
| **API Cold Build**                                     |               `~430s` |                     `328.3s` |               **−23.7%** |
| **Browser Transfer Size (`/usr/share/nginx/html`)**    | `14.0 MB` (with maps) | `13.4 MB` (`0` `.map` files) |                **−4.3%** |
| **Vulnerabilities (CRITICAL/HIGH)**                    |                   `0` |                          `0` |                Preserved |

## Tested Image Digests & Architecture (`linux/amd64`)

- `meetstack-api:opt` (`1.85 GB`): `sha256:d762046b304e731046d2d8c9f8cbe5a0f6daecc0db908ce9767bfc51ab7cb0c9`
- `meetstack-web:opt` (`63.3 MB`): `sha256:c215c1edff9573c219535b04bb7214340cb6dd3dbd33319942cc917f0f25c193`
- Baseline `meetstack-api:latest` (`2.28 GB`): `sha256:82721ba2208776ac14247e4b815a36628e6f22737ace7efc7692ae1514664df3`
- Baseline `meetstack-web:latest` (`133 MB`): `sha256:a6e0e97db660de0a122350dd10fe3ba2537e288d115335d3d5c24d14fe92dd43`
