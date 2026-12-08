# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| v0.1.x  | Yes       |

## Reporting a Vulnerability

Please **do not** open public GitHub issues for security vulnerabilities.
Report security issues privately to the project maintainers with:

- Affected module or endpoint
- Reproduction steps or proof of concept
- Potential impact

## Security Architecture & Boundaries

- **Authoritative Server State**: Quiz scoring, timers, Live Draw selection (`node:crypto.randomInt`), Word Cloud moderation, and Mascot Racer winner selection run exclusively on the backend.
- **No Unsanitized Uploads**: Custom Mascot uploads are restricted to PNG and WebP (`<= 400 KB`); SVG uploads are rejected.
- **Feature Flags & RBAC**: Module availability and workspace isolation are enforced server-side on REST endpoints (`/api/*`) and Socket.IO namespaces (`/`, `/presentations`, `/quiz`, `/wordcloud`).
- **Local-First & Tunnel**: PostgreSQL, Redis, and RustFS administrative ports must never be exposed directly to the public internet.
