# 09 — Load & Scalability

## Capacity Validation

- **Existing Layer 1 Load Test** (`apps/api/test/layer1-hardening-load.test.ts`): Sustained **300 concurrent Mascot Racer participants** within LAN latency budget with zero dropped entrants.
- **Wave 3 Realtime NAT Load Test** (`apps/api/test/wave3-realtime-security.test.ts`): Validated concurrent Socket.IO connections from a single NAT IP (`127.0.0.1`) with per-IP socket quota (`300 / 60s`), verifying immediate initial state delivery and clean socket teardown.
- **NAT-Friendly Quotas**: `300 connections / 60s` per IP allows an entire 200–300 attendee meetup behind a single venue NAT router to connect simultaneously without false-positive rate limiting while still blocking connection-flood abuse.
