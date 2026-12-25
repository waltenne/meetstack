# 06 — API & Socket.IO Security

## Socket.IO Security Audit

- **Per-Namespace Authentication & Authorization**: Every namespace (`/`, `/presentations`, `/quiz`, `/wordcloud`) enforces Zod/explicit auth validation, host/participant token checks, `bindSocketIdentity` IAM/RBAC checks, and per-IP connection quotas (`300 / 60s`) supporting large meetup venues behind a single NAT IP.
- **Reconnection Auth Enforcement**: `connectionStateRecovery.skipMiddlewares: false` guarantees revoked or expired sessions cannot resume via recovery tokens.
- **Real-Time Revocation**: `onPermissionsChanged` immediately disconnects active sockets for the affected user across all namespaces.
- **API Hardening**: Preserves Wave 1 Slidev cloud metadata SSRF blocking (`169.254.169.254`, `169.254.170.2`, `metadata.google.internal`, `fd00:ec2::254`), `.max(500)` slide bounds, `maxHttpBufferSize: 16384`, and fail-closed `/metrics` (`modules.manage`).
