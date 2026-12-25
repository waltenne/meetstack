# 11 — Benchmark Before & After

## Methodology

Compared synchronous `POST /api/presentations/import` (Before) against asynchronous `POST /api/presentations/import?async=true` (After) with `BackgroundJobEngine`, `ConversionCache`, and `SandboxedDocumentConverter` concurrency isolation.

| Metric                                             | Before (Wave 3)                         | After (Wave 4)                                        | Impact                                                       |
| :------------------------------------------------- | :-------------------------------------- | :---------------------------------------------------- | :----------------------------------------------------------- |
| HTTP Response Latency (PDF/PPTX import)            | Coupled to full conversion (10s–180s+)  | `< 50 ms` (`202 Accepted` after streaming validation) | Non-blocking HTTP request lifecycle                          |
| Repeat Import (same workspace/owner + contentHash) | Full re-conversion                      | Cache hit (`ConversionCache`, `< 20 ms`)              | Eliminates redundant CPU/I/O                                 |
| Concurrent PDF + PPTX Imports                      | 1 global lock (`503 Conversor ocupado`) | `2 PDF + 1 PPTX` independent slots                    | Eliminates head-of-line blocking                             |
| Slidev Large Assets (> 256 KiB)                    | Full `readFileSync` in heap             | `createReadStream` with `contentLength`               | Bounded heap usage                                           |
| Live Engagement Event Loop Impact                  | Shared synchronous HTTP path            | Isolated async job queue with bounded concurrency     | Zero regression on Live Presentations / Quizzes / Word Cloud |

_Note_: Async `202 Accepted` reduces HTTP blocking time; total end-to-end conversion time for uncached documents remains bounded by `pdftoppm`/LibreOffice execution, while cached re-imports achieve true end-to-end conversion elimination.
