# Secret hygiene scan (paths only; values intentionally suppressed) @ 215e9e05a7c938d7543a9b84fd84eb80e9ca17a9

## Tracked files matching sensitive names

(none)

## High-signal credential patterns in tracked non-example files (path:line only)

(none)

## Sensitive-looking key assignments in tracked code/config (path:line only, patterns summarized)

e2e/helpers/real-integration.ts:29

## Tracked .env-like files

.env.example
infra/.env.example

## .gitignore env rules

28:.env
29:.env.*
30:!.env.example
45:demo-pipeline/.venv/
61:# Python cache and local virtualenvs
64:.venv/
65:/scripts/benchmark/venv/

## High-signal credential patterns (path:line only)

(none)

## Potential hardcoded secrets in source/config (path:line only, non-test files)

apps/api/test/env-modes.test.ts:116
apps/api/test/env.test.ts:29
e2e/helpers/real-integration.ts:29
