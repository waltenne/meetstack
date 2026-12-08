# AI-Assisted Development Guide

MeetStack welcomes contributions created with or without AI coding assistants.

## Principles

1. **Human Accountability**: The human author is responsible for correctness, security, and maintainability of every Pull Request.
2. **Same Quality Gates**: AI-assisted code must pass `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build`, and Playwright E2E.
3. **No Fabricated Evidence**: Never invent test results, benchmarks, or independent reviews.
4. **No Secret Sharing**: Never paste `.env` files, tokens, or private participant data into external prompts.
5. **Respect `AGENTS.md`**: Follow Clean Architecture boundaries and avoid cross-module direct imports.
