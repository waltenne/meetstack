# 05 — Redis Cache Engineering 2.0

## Enhancements in `packages/core/src/cache/redis.ts`

1. **Stampede Protection (`getOrSet`)**:
   - Added single-flight in-flight promise deduplication (`this.inFlight` Map). Concurrent cache misses for the same key share a single factory execution, preventing thundering-herd DB load.
2. **Payload Size Guard (`maxPayloadBytes`)**:
   - Enforces a configurable maximum serialized payload size (default `1_048_576` bytes = 1 MiB) before storing in local memory or Redis.
3. **O(1) Incremental Expired-Key Cleanup & LRU/FIFO Refresh**:
   - On `localSet()`, checks up to 8 entries from the head of the Map (strictly O(1) bounded) to evict expired keys that are never accessed again, without reintroducing O(N) full-Map scans.
   - Refreshes key insertion order on updates and tracks all evictions (`evictions` counter).
4. **Expanded Telemetry (`getStats()`)**:
   - Exposes `hits`, `localHits`, `remoteHits`, `misses`, `errors`, `evictions`, `memoryEntries`, `maxMemoryEntries`, `avgRemoteLatencyMs`, and `remoteStatus`.
