## Summary

<!--
PR title MUST follow Conventional Commits. CI validates the title and also
classifies every original PR commit via the GitHub API. Contributors do not
choose or edit the next version manually.

Official impact priority: MAJOR > MINOR > PATCH > NONE
  feat!: / fix!: / any valid type with ! or BREAKING CHANGE: footer -> MAJOR (also in 0.x)
  feat(scope): ...                                                   -> MINOR
  fix(scope): ... / perf(scope): ...                                 -> PATCH
  docs / ci / chore / test / style / build / refactor / revert      -> NONE unless breaking

Release Preview in CI shows the estimated version; the version is recalculated
from the merged PR commits on main. Docs/test-only PRs do not create a release.
See CONTRIBUTING.md and docs/engineering/ci-cd/03-release-versioning-policy.md.
-->

Describe what changed, why, and the expected outcome.

## Modules Affected

- [ ] Core / Settings / IAM
- [ ] Live Presentations
- [ ] Live Quiz
- [ ] Live Draw
- [ ] Word Cloud
- [ ] Mascot Racer
- [ ] Event CRM (Beta)
- [ ] Shared packages
- [ ] Infrastructure / Docker / CI
- [ ] Documentation only
- [ ] Tests only

## User Impact

<!-- Describe the user-visible impact and affected flows. Write "Internal only" if none. -->

## Optional Release Note Context

<!--
Optional. Release notes, CHANGELOG entries, versioned docs, README version blocks,
manifests, and portal indexes are generated automatically after the PR is merged.
Do not edit package.json versions, create tags, or prepare docs/releases/vX.Y.Z
directories manually.

Use the fields below only when you want to clarify user-facing wording, breaking
changes, migrations, configuration changes, deprecations, or known limitations.
Never omit or hide breaking or security changes.
-->

### Breaking Changes

None.

### Migrations

None.

### Configuration Changes

None.

### Deprecations

None.

### Known Limitations

None.

## Documentation Updated

- [ ] Published docs updated in PT-BR and EN (`docs/published/`) when behavior/user guidance changed
- [ ] ADR added/updated when architecture changed (`docs/decisions/`)
- [ ] Documentation checks pass (`pnpm docs:index`, validators)

## Quality Gates

- [ ] `pnpm format:check` passes
- [ ] `pnpm lint` passes
- [ ] `pnpm typecheck` passes
- [ ] `pnpm test` passes
- [ ] `pnpm build` passes
- [ ] Relevant regression tests added or updated
- [ ] i18n parity (`pt-BR`, `en`, and additional catalogs such as `es`) verified when applicable
- [ ] Database migrations / Docker / Local-First / realtime validated when applicable

## Security

- [ ] No secrets, credentials, backups, or private evidence committed
- [ ] No new high or critical vulnerabilities introduced
- [ ] Authentication and authorization behavior preserved

## Compatibility and Rollback

<!-- Breaking changes, migration rollback steps, risks, or "Not applicable". -->

## Additional Notes

<!-- Decisions, limitations, related issues, or visual evidence for UI changes. -->
