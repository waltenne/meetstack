# 06 — Experience Consistency

- Upgraded \`modules/live-interactions/src/presentation/EngagementAccess.tsx\` to use \`@meetstack/ui\` primitives:
  - \`LoadingState\` for session/permission loading (\`role="status"\`, \`aria-busy="true"\`).
  - \`ErrorState\` for \`denied\` and \`unavailable\` states (\`role="alert"\`).
  - \`Input\` (with \`error={failed}\` / \`aria-invalid\`) and \`Button\` for login and password-change forms.
- Preserved all existing IAM/RBAC checks, \`name\`/\`type\`/\`autoComplete\`/\`required\` attributes, public Audience/Stage routes, and tool-specific i18n keys.
