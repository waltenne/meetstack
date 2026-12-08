# Governance

## Contribution Model

MeetStack follows an open community contribution workflow:

`Fork -> Branch -> Implementation -> Tests & Quality Gates -> Pull Request -> Review -> Merge`

## Maintainers & Roles

- **Maintainers** hold merge rights, release sign-off authority, and responsibility for repository security and Layer 1 scope integrity.
- **Contributors** submit Pull Requests that satisfy `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, and `pnpm build`.

## Decision Making

Architectural changes and new modules require an ADR in `docs/decisions/` and maintainer approval before implementation.
