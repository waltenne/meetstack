# MeetStack — Container Image Optimization & Build Efficiency

- **Branch:** `perf/docker-image-optimization` (based on `main` post-`v0.3.0`)
- **Assessment Date:** 2026-12-24
- **Final Decision:** **GO** (SemVer impact: `perf(docker):` → **PATCH** / `v0.3.1` upon maintainer merge authorization)

## Executive Summary

| Metric                              |     Before |     After |                Reduction |
| :---------------------------------- | ---------: | --------: | -----------------------: |
| **Web Image (`meetstack-web`)**     |   `133 MB` | `63.3 MB` |  **−52.4%** (`−69.7 MB`) |
| **API Image (`meetstack-api`)**     |  `2.28 GB` | `1.85 GB` |   **−18.9%** (`−430 MB`) |
| **API `/app/node_modules`**         | `444.9 MB` | `83.7 MB` | **−81.2%** (`−361.2 MB`) |
| **Own Images Combined**             |  `2.41 GB` | `1.91 GB` |   **−20.7%** (`−500 MB`) |
| **Web Build Context**               |  `~5.8 MB` | `5.34 MB` |  Clean (`0.1s` transfer) |
| **API Build Context**               |  `~1.2 MB` |  `758 KB` |  Clean (`0.1s` transfer) |
| **Web Cached Build**                |    `~2.5s` |   `1.56s` |               **−37.6%** |
| **Vulnerabilities (CRITICAL/HIGH)** |        `0` |       `0` |                Preserved |

> **Why API is `1.85 GB` (vs. 30–50% target):** `meetstack-api` reduced `/app/node_modules` by **−81.2%** (`444.9 MB → 83.7 MB`), and also **fixed a pre-existing Alpine LibreOffice UNO crash (`exit 134`)** by adding `libreoffice-writer` alongside `libreoffice-impress` and gating the Dockerfile with `HOME=/tmp soffice --headless --version`. LibreOffice + Alpine runtime libraries account for **`~1.08 GB`** and are intentionally preserved for offline PPTX→PDF conversion.

## Deliverables

1. [01-baseline.md](./01-baseline.md) — Phase 0 Discovery & Baseline Measurements
2. [02-image-bloat-audit.md](./02-image-bloat-audit.md) — Phase 1 Layer & Dependency Bloat Audit
3. [03-optimization-strategy.md](./03-optimization-strategy.md) — Phases 2–5 API, Web, BuildKit & Infra Strategy
4. [04-security-assessment.md](./04-security-assessment.md) — Phase 6 Security & Supply Chain Assessment
5. [05-benchmark-before-after.md](./05-benchmark-before-after.md) — Phase 8 Before & After Benchmark
6. [06-regression-and-compatibility.md](./06-regression-and-compatibility.md) — Phase 7 Compatibility & Regression Gates
7. [07-independent-audit.md](./07-independent-audit.md) — Phase 9 Independent Audit & Merge Gate Decision
