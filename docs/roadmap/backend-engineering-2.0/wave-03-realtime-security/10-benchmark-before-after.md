# 10 — Benchmark Before vs After

| Capability                                    | Before (Wave 2)                      | After (Wave 3)                                                                                                 | Delta                                |
| --------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Word Cloud state sync on connect/reconnect    | Missing (stale until next broadcast) | Immediate `wordcloud:session:updated`                                                                          | **100% state parity**                |
| Transient Socket.IO disconnect recovery       | Full manual client refetch required  | Built-in `connectionStateRecovery` (2 min, auth enforced)                                                      | **Automatic missed-packet recovery** |
| Redis reconnect invalidation (500 exact keys) | 500 full-keyspace `SCAN` loops       | 5 batch `DEL` calls (100 keys/batch)                                                                           | **-99% Redis commands**              |
| Redis outage `dirtyPatterns` memory           | Unbounded                            | Capped at 5,000 exact keys + collapse to safe cache namespaces (`meetstack:session:*`, `meetstack:presence:*`) | **Strictly bounded**                 |
| RBAC `updateCustomRole` concurrency           | TOCTOU lost-update race              | Atomic SQL `WHERE version = $expectedVersion`                                                                  | **Zero lost updates**                |
