# 07 — Backend Performance Profiling

- Sliding-window HTTP duration tracking uses a bounded 512-sample ring buffer (`MAX_DURATION_SAMPLES = 512`) to prevent unbounded heap growth.
- Event loop lag is sampled via `monitorEventLoopDelay({ resolution: 20 })`.
- No speculative indexes or extra caches were added without profiling evidence.
