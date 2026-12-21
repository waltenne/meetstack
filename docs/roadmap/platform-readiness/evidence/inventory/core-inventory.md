# Inventory snapshot 2026-12-18T17:43:31Z @ 215e9e05a7c938d7543a9b84fd84eb80e9ca17a9

## API route registrations

apps/api/src/auth-routes.ts:195: routes.get("/api/auth/bootstrap/status", async (_request, reply) => {
apps/api/src/auth-routes.ts:201: routes.post("/api/auth/bootstrap", async (request, reply) => {
apps/api/src/auth-routes.ts:236: routes.post("/api/auth/login", async (request, reply) => {
apps/api/src/auth-routes.ts:289: routes.post("/api/auth/logout", async (request, reply) => {
apps/api/src/auth-routes.ts:302: routes.get("/api/auth/me", async (request, reply) => {
apps/api/src/auth-routes.ts:311: routes.post("/api/auth/change-password", async (request, reply) => {
apps/api/src/auth-routes.ts:348: routes.get("/api/auth/sessions", async (request, reply) => {
apps/api/src/auth-routes.ts:355: routes.delete("/api/auth/sessions/:sessionId", async (request, reply) => {
apps/api/src/auth-routes.ts:373: routes.delete("/api/auth/sessions", async (request, reply) => {
apps/api/src/auth-routes.ts:392: routes.patch("/api/auth/profile", async (request, reply) => {
apps/api/src/auth-routes.ts:438: routes.post("/api/auth/forgot-password", async (request, reply) => {
apps/api/src/auth-routes.ts:470: routes.post("/api/auth/reset-password", async (request, reply) => {
apps/api/src/auth-routes.ts:499: routes.post("/api/admin/users", async (request, reply) => {
apps/api/src/auth-routes.ts:512: routes.get("/api/admin/users", async (request, reply) => {
apps/api/src/auth-routes.ts:545: routes.get("/api/admin/users/:id", async (request, reply) => {
apps/api/src/auth-routes.ts:553: routes.patch("/api/admin/users/:id", async (request, reply) => {
apps/api/src/auth-routes.ts:574: routes.post("/api/admin/users/:id/activate", async (request, reply) => {
apps/api/src/auth-routes.ts:586: routes.post("/api/admin/users/:id/disable", async (request, reply) => {
apps/api/src/auth-routes.ts:599: routes.get("/api/admin/users/check-username", async (request, reply) => {
apps/api/src/auth-routes.ts:643: routes.delete("/api/admin/users/:id/sessions", async (request, reply) => {
apps/api/src/crm-routes.ts:112: app.patch("/api/crm/contacts/:id", async (req) => {
apps/api/src/crm-routes.ts:126: app.post("/api/crm/contacts/:id/archive", async (req) => {
apps/api/src/crm-routes.ts:130: app.post("/api/crm/contacts/import-csv", async (req) => {
apps/api/src/crm-routes.ts:140: app.get("/api/crm/contacts/export-csv", async (req, reply) => {
apps/api/src/crm-routes.ts:152: app.get("/api/crm/relationships", async (req) => {
apps/api/src/crm-routes.ts:158: app.post("/api/crm/relationships", async (req, reply) => {
apps/api/src/crm-routes.ts:172: app.get("/api/crm/sponsorships", async (req) => {
apps/api/src/crm-routes.ts:178: app.post("/api/crm/sponsorships", async (req, reply) => {
apps/api/src/crm-routes.ts:194: app.post("/api/crm/sponsorships/:id/stage", async (req) => {
apps/api/src/crm-routes.ts:214: app.get("/api/crm/deliverables", async (req) => {
apps/api/src/crm-routes.ts:221: app.get("/api/crm/activities", async (req) => {
apps/api/src/crm-routes.ts:227: app.post("/api/crm/activities", async (req, reply) => {
apps/api/src/crm-routes.ts:246: app.patch("/api/crm/activities/:id", async (req) => {
apps/api/src/crm-routes.ts:262: app.post("/api/crm/sponsorships/:id/deliverables", async (req, reply) => {
apps/api/src/crm-routes.ts:287: app.post("/api/crm/activities/:id/complete", async (req) => {
apps/api/src/crm-routes.ts:300: app.get("/api/crm/reports", async (req) => {
apps/api/src/crm-routes.ts:41: app.get("/api/crm/events", async (req) => service.listEvents(getWs(req)));
apps/api/src/crm-routes.ts:42: app.post("/api/crm/events", async (req, reply) => {
apps/api/src/crm-routes.ts:51: app.delete("/api/crm/events/:id", async (req, reply) => {
apps/api/src/crm-routes.ts:57: app.get("/api/crm/organizations", async (req) =>
apps/api/src/crm-routes.ts:60: app.post("/api/crm/organizations", async (req, reply) => {
apps/api/src/crm-routes.ts:70: app.patch("/api/crm/organizations/:id", async (req) => {
apps/api/src/crm-routes.ts:81: app.post("/api/crm/organizations/:id/archive", async (req) => {
apps/api/src/crm-routes.ts:86: app.get("/api/crm/contacts", async (req) => {
apps/api/src/crm-routes.ts:90: app.post("/api/crm/contacts/duplicates", async (req) => {
apps/api/src/crm-routes.ts:99: app.post("/api/crm/contacts", async (req, reply) => {
apps/api/src/feature-routes.ts:106: app.get("/api/admin/features", async (request, reply) => {
apps/api/src/feature-routes.ts:218: app.get("/api/admin/features-history", async (request, reply) => {
apps/api/src/feature-routes.ts:61: app.get("/api/me/capabilities", async (request, reply) => {
apps/api/src/feature-routes.ts:68: app.get("/api/admin/modules", async (request, reply) => {
apps/api/src/interaction-routes.ts:100: app.post("/api/interactions/rooms/:code/reveal", async (req) => {
apps/api/src/interaction-routes.ts:105: app.post("/api/interactions/rooms/:code/leaderboard", async (req) => {
apps/api/src/interaction-routes.ts:110: app.post("/api/interactions/rooms/:code/next", async (req) => {
apps/api/src/interaction-routes.ts:40: app.post("/api/interactions/rooms", async (req, reply) => {
apps/api/src/interaction-routes.ts:52: app.get("/api/interactions/rooms/:code/state", async (req) => {
apps/api/src/interaction-routes.ts:60: app.post("/api/interactions/rooms/:code/join", async (req) => {
apps/api/src/interaction-routes.ts:79: app.post("/api/interactions/rooms/:code/open", async (req) => {
apps/api/src/interaction-routes.ts:84: app.post("/api/interactions/rooms/:code/close", async (req) => {
apps/api/src/interaction-routes.ts:89: app.post("/api/interactions/rooms/:code/answer", async (req) => {
apps/api/src/mascot-racer-routes.ts:122: routes.get("/api/mascot-racer/mascots", async (request) => {
apps/api/src/mascot-racer-routes.ts:127: routes.post("/api/mascot-racer/mascots", async (_request, reply) => {
apps/api/src/mascot-racer-routes.ts:68: routes.post("/api/mascot-racer/races", async (request, reply) => {
apps/api/src/module-settings-routes.ts:83: app.get("/api/presentations/sources", async (request) => {
apps/api/src/module-settings-routes.ts:87: settings: service.get("presentations", workspaceId).effective,
apps/api/src/presentation-import-routes.ts:466: const contentType = headRes.headers.get("content-type") || "";
apps/api/src/presentation-routes.ts:110: routes.get("/api/presentations/decks/:id", (request) =>
apps/api/src/presentation-routes.ts:113: routes.put("/api/presentations/decks/:id", async (request, reply) => {
apps/api/src/presentation-routes.ts:130: routes.post("/api/presentations/sessions", async (request, reply) => {
apps/api/src/presentation-routes.ts:159: routes.get("/api/presentations/:code/public", (request) =>
apps/api/src/presentation-routes.ts:162: routes.get("/api/presentations/:code/deck", (request) => {
apps/api/src/presentation-routes.ts:167: routes.get("/api/presentations/:code/stage-deck", (request) =>
apps/api/src/presentation-routes.ts:170: routes.get("/api/presentations/:code/admin", (request) =>
apps/api/src/presentation-routes.ts:173: routes.post("/api/presentations/:code/playback", async (request, reply) => {
apps/api/src/presentation-routes.ts:207: routes.post("/api/presentations/:code/end", async (request) => {
apps/api/src/presentation-routes.ts:267: routes.post("/api/presentations/:code/share", async (request, reply) => {
apps/api/src/presentation-routes.ts:280: routes.post("/api/presentations/:code/shot", async (request, reply) => {
apps/api/src/presentation-routes.ts:289: routes.get("/api/presentations/:code/tela.jpg", async (request, reply) => {
apps/api/src/presentation-routes.ts:305: routes.post("/api/presentations/:code/bot", async (request, reply) => {
apps/api/src/presentation-routes.ts:338: routes.get("/api/presentations/:code/metrics", async (request, reply) => {
apps/api/src/presentation-routes.ts:371: routes.post("/api/presentations/:code/qa/open", async (request, reply) => {
apps/api/src/presentation-routes.ts:488: routes.post("/api/presentations/:code/qa/react", async (request, reply) => {
apps/api/src/presentation-routes.ts:500: routes.post("/api/presentations/:code/qa/close", async (request, reply) => {
apps/api/src/presentation-routes.ts:93: routes.post("/api/presentations/decks", async (request, reply) => {
apps/api/src/quiz-routes.ts:122: app.post("/api/quizzes", async (req, reply) => {
apps/api/src/quiz-routes.ts:140: app.post("/api/quizzes/import", async (req, reply) => {
apps/api/src/quiz-routes.ts:149: app.get("/api/quizzes/:quizId", async (req) => {
apps/api/src/quiz-routes.ts:154: app.patch("/api/quizzes/:quizId", async (req) => {
apps/api/src/quiz-routes.ts:169: app.delete("/api/quizzes/:quizId", async (req) => {
apps/api/src/quiz-routes.ts:174: app.post("/api/quizzes/:quizId/duplicate", async (req, reply) => {
apps/api/src/quiz-routes.ts:180: app.get("/api/quizzes/:quizId/validate", async (req) => {
apps/api/src/quiz-routes.ts:185: app.post("/api/quizzes/:quizId/publish", async (req) => {
apps/api/src/quiz-routes.ts:190: app.post("/api/quizzes/:quizId/archive", async (req) => {
apps/api/src/quiz-routes.ts:195: app.post("/api/quizzes/:quizId/restore", async (req) => {
apps/api/src/quiz-routes.ts:200: app.get("/api/quizzes/:quizId/export", async (req, reply) => {
apps/api/src/quiz-routes.ts:216: app.post("/api/quizzes/:quizId/questions", async (req, reply) => {
apps/api/src/quiz-routes.ts:229: app.patch("/api/quizzes/:quizId/questions/:questionId", async (req) => {
apps/api/src/quiz-routes.ts:242: app.delete("/api/quizzes/:quizId/questions/:questionId", async (req) => {
apps/api/src/quiz-routes.ts:268: app.put("/api/quizzes/:quizId/questions/order", async (req) => {
apps/api/src/quiz-routes.ts:280: app.post("/api/quizzes/:quizId/rounds", async (req, reply) => {
apps/api/src/quiz-routes.ts:293: app.patch("/api/quizzes/:quizId/rounds/:roundId", async (req) => {
apps/api/src/quiz-routes.ts:306: app.delete("/api/quizzes/:quizId/rounds/:roundId", async (req) => {
apps/api/src/quiz-routes.ts:317: app.post("/api/quizzes/:quizId/sessions", async (req, reply) => {
apps/api/src/quiz-routes.ts:326: app.get("/api/quizzes/:quizId/sessions", async (req) => {
apps/api/src/quiz-routes.ts:331: app.get("/api/quiz-sessions", async (req) => {
apps/api/src/quiz-routes.ts:348: app.post("/api/quiz-sessions/:sessionId/recover", async (req) => {
apps/api/src/quiz-routes.ts:360: app.post("/api/quiz-sessions/:sessionId/force-close", async (req) => {
apps/api/src/quiz-routes.ts:377: app.post("/api/quiz-sessions/:sessionId/start-countdown", async (req) => {
apps/api/src/quiz-routes.ts:384: app.get("/api/quiz-sessions/:sessionId", async (req) => {
apps/api/src/quiz-routes.ts:391: app.post("/api/quiz-sessions/:sessionId/start", async (req) => {
apps/api/src/quiz-routes.ts:398: app.post("/api/quiz-sessions/:sessionId/start-question", async (req) => {
apps/api/src/quiz-routes.ts:405: app.post("/api/quiz-sessions/:sessionId/pause", async (req) => {
apps/api/src/quiz-routes.ts:412: app.post("/api/quiz-sessions/:sessionId/resume", async (req) => {
apps/api/src/quiz-routes.ts:419: app.post("/api/quiz-sessions/:sessionId/close-question", async (req) => {
apps/api/src/quiz-routes.ts:426: app.post("/api/quiz-sessions/:sessionId/reveal-answer", async (req) => {
apps/api/src/quiz-routes.ts:433: app.post("/api/quiz-sessions/:sessionId/leaderboard", async (req) => {
apps/api/src/quiz-routes.ts:440: app.post("/api/quiz-sessions/:sessionId/next", async (req) => {
apps/api/src/quiz-routes.ts:447: app.post("/api/quiz-sessions/:sessionId/finish", async (req) => {
apps/api/src/quiz-routes.ts:454: app.post("/api/quiz-sessions/:sessionId/podium/:action", async (req) => {
apps/api/src/quiz-routes.ts:476: app.post("/api/quiz-sessions/:sessionId/cancel", async (req) => {
apps/api/src/quiz-routes.ts:483: app.post("/api/quiz-sessions/:sessionId/lock-join", async (req) => {
apps/api/src/quiz-routes.ts:513: app.get("/api/quiz-sessions/:sessionId/results", async (req) => {
apps/api/src/quiz-routes.ts:522: app.get("/api/quiz-sessions/:sessionId/analytics", async (req) => {
apps/api/src/quiz-routes.ts:531: app.get("/api/quiz-sessions/:sessionId/leaderboard", async (req) => {
apps/api/src/quiz-routes.ts:562: app.get("/api/quiz-sessions/:sessionId/export", async (req, reply) => {
apps/api/src/quiz-routes.ts:599: app.get("/api/public/quiz-sessions/:joinCode", async (req) => {
apps/api/src/quiz-routes.ts:604: app.post("/api/public/quiz-sessions/:joinCode/join", async (req, reply) => {
apps/api/src/quiz-routes.ts:643: app.post("/api/public/quiz-sessions/:sessionId/answers", async (req) => {
apps/api/src/quiz-routes.ts:84: app.get("/api/quizzes/metrics", async (req) => {
apps/api/src/quiz-routes.ts:91: app.get("/api/quizzes", async (req) => {
apps/api/src/raffle-protocol-routes.ts:113: routes.post("/api/raffle/protocol/draw", async (request, reply) => {
apps/api/src/raffle-protocol-routes.ts:136: routes.post("/api/raffle/protocol/registration", async (request) => {
apps/api/src/raffle-protocol-routes.ts:46: routes.post("/api/raffle/protocol/create", async (request, reply) => {
apps/api/src/raffle-protocol-routes.ts:63: routes.post("/api/raffle/protocol/register", async (request, reply) => {
apps/api/src/raffle-protocol-routes.ts:86: routes.post("/api/raffle/protocol/admin", async (request) => {
apps/api/src/raffle-protocol-routes.ts:98: routes.post("/api/raffle/protocol/reveal", async (request) => {
apps/api/src/raffle-routes.ts:103: routes.post("/api/raffle/:code/registration", async (request) => {
apps/api/src/raffle-routes.ts:116: routes.post("/api/raffle/:code/draw", async (request, reply) => {
apps/api/src/raffle-routes.ts:166: routes.post("/api/raffle/:code/reveal", async (request) => {
apps/api/src/raffle-routes.ts:53: routes.post("/api/raffle/sessions", async (request, reply) => {
apps/api/src/raffle-routes.ts:62: routes.get("/api/raffle/:code/public", async (request) =>
apps/api/src/raffle-routes.ts:65: routes.get("/api/raffle/:code/admin", async (request) =>
apps/api/src/raffle-routes.ts:68: routes.get("/api/raffle/:code/history", async (request) => {
apps/api/src/raffle-routes.ts:73: routes.get("/api/raffle/:code/result", async (request) => {
apps/api/src/raffle-routes.ts:83: routes.post("/api/raffle/:code/participants", async (request, reply) => {
apps/api/src/rbac-routes.ts:108: app.post("/api/admin/roles", async (request, reply) => {
apps/api/src/rbac-routes.ts:157: app.get("/api/admin/role-templates", async (_request, reply) => {
apps/api/src/rbac-routes.ts:55: app.get("/api/auth/me/permissions", async (request, reply) => {
apps/api/src/rbac-routes.ts:77: app.get("/api/admin/permissions", async (_request, reply) => {
apps/api/src/rbac-routes.ts:85: app.get("/api/admin/roles", async (_request, reply) => {
apps/api/src/realtime.ts:398: const r = namespace.adapter.rooms.get(`${room(code)}:audience`);
apps/api/src/security/ssrf-guard.ts:362: response.headers.get("location")
apps/api/src/security/ssrf-guard.ts:370: response.headers.get("location")!,
apps/api/src/server.ts:562: app.get("/health/live", { config: { rateLimit: false } }, async () => ({
apps/api/src/server.ts:571: app.get("/health/ready", async (_req, reply) => {
apps/api/src/server.ts:577: app.get("/health", async (_req, reply) => {
apps/api/src/server.ts:583: app.get("/api/tools", async () => {
apps/api/src/server.ts:612: app.post("/api/sessions", async (request, reply) => {
apps/api/src/server.ts:663: app.get("/api/tunnel", async () => {
apps/api/src/settings-routes.ts:114: app.patch("/api/admin/users/:id/preferences", async (request, reply) => {
apps/api/src/settings-routes.ts:141: app.post("/api/admin/users/:id/preferences/reset", async (request, reply) => {
apps/api/src/settings-routes.ts:159: app.get("/api/settings/workspace", async (request) => {
apps/api/src/settings-routes.ts:164: app.patch("/api/settings/workspace", async (request, reply) => {
apps/api/src/settings-routes.ts:349: app.get("/api/settings/audit", async (request, reply) => {
apps/api/src/settings-routes.ts:60: app.get("/api/settings/registry", async (request) => {
apps/api/src/settings-routes.ts:72: app.get("/api/settings/preferences", async (request) => {
apps/api/src/settings-routes.ts:77: app.patch("/api/settings/preferences", async (request, reply) => {
apps/api/src/settings-routes.ts:91: app.post("/api/settings/preferences/reset", async (request) => {
apps/api/src/settings-routes.ts:96: app.get("/api/admin/users/:id/preferences", async (request, reply) => {
apps/api/src/storage-routes.ts:241: routes.get("/api/storage/files/:id", async (request, reply) => {
apps/api/src/storage-routes.ts:286: routes.get("/api/storage/files/:id/presigned", async (request) => {
apps/api/src/storage-routes.ts:297: routes.delete("/api/storage/files/:id", async (request, reply) => {
apps/api/src/storage-routes.ts:305: routes.get("/api/storage/sessions/:code", async (request) => {
apps/api/src/storage-routes.ts:319: routes.post("/api/storage/reconcile", async (request) => {
apps/api/src/word-cloud-routes.ts:115: app.post("/api/word-clouds", async (req, reply) => {
apps/api/src/word-cloud-routes.ts:132: app.get("/api/word-clouds/:activityId", async (req) => {
apps/api/src/word-cloud-routes.ts:139: app.patch("/api/word-clouds/:activityId", async (req) => {
apps/api/src/word-cloud-routes.ts:158: app.delete("/api/word-clouds/:activityId", async (req) => {
apps/api/src/word-cloud-routes.ts:165: app.post("/api/word-clouds/:activityId/duplicate", async (req, reply) => {
apps/api/src/word-cloud-routes.ts:176: app.post("/api/word-clouds/:activityId/publish", async (req) => {
apps/api/src/word-cloud-routes.ts:183: app.post("/api/word-clouds/:activityId/archive", async (req) => {
apps/api/src/word-cloud-routes.ts:190: app.post("/api/word-clouds/:activityId/restore", async (req) => {
apps/api/src/word-cloud-routes.ts:201: app.post("/api/word-clouds/:activityId/sessions", async (req, reply) => {
apps/api/src/word-cloud-routes.ts:212: app.get("/api/word-clouds/:activityId/sessions", async (req) => {
apps/api/src/word-cloud-routes.ts:222: app.get("/api/word-cloud-sessions/:sessionId", async (req) => {
apps/api/src/word-cloud-routes.ts:229: app.post("/api/word-cloud-sessions/:sessionId/open", async (req) => {
apps/api/src/word-cloud-routes.ts:236: app.post("/api/word-cloud-sessions/:sessionId/pause", async (req) => {
apps/api/src/word-cloud-routes.ts:243: app.post("/api/word-cloud-sessions/:sessionId/resume", async (req) => {
apps/api/src/word-cloud-routes.ts:250: app.post("/api/word-cloud-sessions/:sessionId/close", async (req) => {
apps/api/src/word-cloud-routes.ts:257: app.post("/api/word-cloud-sessions/:sessionId/reveal", async (req) => {
apps/api/src/word-cloud-routes.ts:264: app.post("/api/word-cloud-sessions/:sessionId/hide", async (req) => {
apps/api/src/word-cloud-routes.ts:271: app.post("/api/word-cloud-sessions/:sessionId/next", async (req) => {
apps/api/src/word-cloud-routes.ts:278: app.post("/api/word-cloud-sessions/:sessionId/finish", async (req) => {
apps/api/src/word-cloud-routes.ts:306: app.get("/api/word-cloud-sessions/:sessionId/results", async (req) => {
apps/api/src/word-cloud-routes.ts:334: app.post("/api/word-cloud-sessions/:sessionId/terms/merge", async (req) => {
apps/api/src/word-cloud-routes.ts:386: app.get("/api/public/word-cloud-sessions/:joinCode", async (req) => {
apps/api/src/word-cloud-routes.ts:90: app.get("/api/word-clouds/metrics", async (req) => {
apps/api/src/word-cloud-routes.ts:97: app.get("/api/word-clouds", async (req) => {

## Tests

apps/api/test/api.test.ts
apps/api/test/appearance-3.0.test.ts
apps/api/test/backup-scripts.test.ts
apps/api/test/critical-rate-limiter.test.ts
apps/api/test/engagement-access.test.ts
apps/api/test/env-modes.test.ts
apps/api/test/env.test.ts
apps/api/test/error-handler-scope.test.ts
apps/api/test/health-status.test.ts
apps/api/test/hybrid-infrastructure.test.ts
apps/api/test/iam-identity-2.0.test.ts
apps/api/test/json-store-integrity.test.ts
apps/api/test/layer1-hardening-load.test.ts
apps/api/test/module-management.test.ts
apps/api/test/module-settings.test.ts
apps/api/test/phase1b1-security-hardening.test.ts
apps/api/test/phase1b2-identity-auth.test.ts
apps/api/test/phase1b2-postgres-integration.test.ts
apps/api/test/phase1b3-postgres-rbac.test.ts
apps/api/test/phase1b3-rbac-authorization.test.ts
apps/api/test/presentation-import.test.ts
apps/api/test/presentation.test.ts
apps/api/test/quick-settings-security.test.ts
apps/api/test/quiz-v2-routes.test.ts
apps/api/test/raffle-postgres.test.ts
apps/api/test/raffle.test.ts
apps/api/test/realtime-hardening.test.ts
apps/api/test/session-security.test.ts
apps/api/test/settings-experience.test.ts
apps/api/test/socket-client-ip.test.ts
apps/api/test/storage-integration.test.ts
apps/api/test/storage-routes-gaps.test.ts
apps/api/test/storage.test.ts
apps/web/dist/components/docs/**tests**/docs.test.d.ts
apps/web/dist/components/docs/**tests**/docs.test.d.ts.map
apps/web/dist/components/docs/**tests**/docs.test.js
apps/web/dist/components/docs/**tests**/docs.test.js.map
apps/web/src/components/docs/**tests**/docs.test.ts
apps/web/test/accent-tokens.test.ts
apps/web/test/appearance-engine.test.ts
apps/web/test/catalog.test.ts
apps/web/test/i18n-languages.test.ts
apps/web/test/module-domains.test.ts
apps/web/test/settings-pagination.test.ts
e2e/accent-color-experience.spec.ts
e2e/access-control-settings.spec.ts
e2e/appearance-3.0-evidence.spec.ts
e2e/appearance-3.0.spec.ts
e2e/catalog-redesign.spec.ts
e2e/cinematic-podium-2.1-evidence.spec.ts
e2e/docs-experience-2.0.spec.ts
e2e/i18n-and-sidebar.spec.ts
e2e/layer1-integrated-simulation.spec.ts
e2e/live-engagement-2.0-evidence.spec.ts
e2e/live-engagement-v22.spec.ts
e2e/live-presentations-redesign.spec.ts
e2e/live-quiz-2.0-evidence.spec.ts
e2e/live-quiz-v21-responsive.spec.ts
e2e/live-quiz-v2.spec.ts
e2e/mascot-racer-v31-ready-check.spec.ts
e2e/mascot-racer-v321-persistence.spec.ts
e2e/mascot-racer-v32-simplified.spec.ts
e2e/mascot-racer-v34-art-assets.spec.ts
e2e/mascot-racer-v3-renderer.spec.ts
e2e/minimal-header-and-settings.spec.ts
e2e/module-management-v1.spec.ts
e2e/module-manager-3.spec.ts
e2e/navigation.spec.ts
e2e/phase1b1-security.spec.ts
e2e/presentation-beta-imports.spec.ts
e2e/presentation-flow.spec.ts
e2e/r1-infrastructure-smoke.spec.ts
e2e/raffle-flow.spec.ts
e2e/raffle-redesign-screenshots.spec.ts
e2e/real-integration/core-iam.real.spec.ts
e2e/real-integration/live-presentations.real.spec.ts
e2e/real-integration/live-quiz.real.spec.ts
e2e/real-integration/live-raffle.real.spec.ts
e2e/real-integration/mascot-racer.real.spec.ts
e2e/real-integration/word-cloud.real.spec.ts
e2e/settings-admin-3.0.spec.ts
e2e/settings-experience-v2.spec.ts
e2e/settings-iam-closure.spec.ts
e2e/settings-v21-evidence.spec.ts
e2e/universal-presentation.spec.ts
e2e/user-quick-settings.spec.ts
modules/crm/test/crm-client.test.ts
modules/crm/test/crm-csv.test.ts
modules/crm/test/crm-reports.test.ts
modules/crm/test/crm-rules.test.ts
modules/crm/test/crm.test.ts
modules/live-interactions/test/cinematic-podium.test.ts
modules/live-interactions/test/live-interaction.test.ts
modules/live-interactions/test/quiz-v2-engine.test.ts
modules/live-interactions/test/quiz-v2-experience.test.ts
modules/live-interactions/test/quiz-v2-load.test.ts
modules/live-interactions/test/word-cloud-engine.test.ts
modules/live-presentations/test/document-converter.test.ts
modules/live-presentations/test/live-presentation-qa.test.ts
modules/live-presentations/test/live-presentation-service.test.ts
modules/live-presentations/test/presentation.test.ts
modules/live-presentations/test/slidev-integration.test.ts
modules/live-raffle/test/live-raffle-service.test.ts
modules/live-raffle/test/raffle.test.ts
modules/mascot-racer/test/mascot-racer-service.test.ts
modules/mascot-racer/test/race-engine.test.ts
modules/mascot-racer/test/ready-check-v31.test.ts
packages/contracts/test/contracts.test.ts
packages/contracts/test/iam.test.ts
packages/contracts/test/manifest.test.ts
packages/contracts/test/mascot-racer.test.ts
packages/contracts/test/partial-updates.test.ts
packages/contracts/test/presentation.test.ts
packages/contracts/test/raffle.test.ts
packages/contracts/test/session.test.ts
packages/contracts/test/storage.test.ts
packages/core/test/atomic-json-store.test.ts
packages/core/test/cache.test.ts
packages/core/test/database-config.test.ts
packages/core/test/database-modes.test.ts
packages/core/test/feature-access.test.ts
packages/core/test/opencode-orchestration.test.ts
packages/core/test/orchestration.test.ts
packages/core/test/persistence.test.ts
packages/core/test/presentation-persistence.test.ts
packages/core/test/public-url-resolver.test.ts
packages/core/test/redis-config.test.ts
packages/core/test/registry.test.ts
packages/core/test/release-docs.test.ts
packages/core/test/release-lifecycle.test.ts
packages/core/test/release-semver.test.ts
packages/core/test/session-domain-guards.test.ts
packages/core/test/session.test.ts
packages/core/test/settings-rbac-closure.test.ts
packages/core/test/storage-file-repository.test.ts
packages/core/test/storage.test.ts
packages/core/test/tls-integration.test.ts
packages/realtime/test/envelope.test.ts
packages/realtime/test/realtime.test.ts
packages/ui/test/engagement-dialogs.test.ts
packages/ui/test/engagement-shells.test.ts

## DB tables in schema

42:export const sessions = pgTable(
68:export const presentationDecks = pgTable("presentation_decks", {
80:export const storageFiles = pgTable(
121:export const presentations = pgTable(
156:export const raffleSessions = pgTable(
186:export const participants = pgTable(
217:export const drawHistory = pgTable(
253:export const auditLogs = pgTable(
302:export const quizzes = pgTable(
329:export const quizRounds = pgTable(
350:export const quizQuestions = pgTable(
380:export const quizOptions = pgTable(
396:export const quizAcceptedAnswers = pgTable(
412:export const quizSessions = pgTable(
441:export const quizParticipants = pgTable(
462:export const quizSessionQuestions = pgTable(
487:export const quizResponses = pgTable(
520:export const quizScoreEvents = pgTable(
548:export const quizSessionEvents = pgTable(
577:export const wordCloudActivities = pgTable(
607:export const wordCloudQuestions = pgTable(
627:export const wordCloudSessions = pgTable(
655:export const wordCloudResponses = pgTable(
676:export const wordCloudTerms = pgTable(
701:export const wordCloudAliases = pgTable(
715:export const featureConfigurations = pgTable(
761:export const featureAccessTargets = pgTable(
783:export const featureAuditEvents = pgTable(
813:export const moduleSettings = pgTable(
839:export const moduleSettingsAuditEvents = pgTable(
868:export const users = pgTable(
908:export const authSessions = pgTable(
936:export const passwordResetTokens = pgTable(
957:export const iamAuditLogs = pgTable(
985:export const systemBootstrap = pgTable("system_bootstrap", {
999:export const roles = pgTable(
1031:export const permissions = pgTable(
1049:export const rolePermissions = pgTable(
1075:export const userRoles = pgTable(

## Migrations

packages/core/drizzle/0000_bitter_mantis.sql
packages/core/drizzle/0001_tidy_thunderball.sql
packages/core/drizzle/0002_omniscient_crystal.sql
packages/core/drizzle/0003_useful_rumiko_fujikawa.sql
packages/core/drizzle/0004_conscious_black_cat.sql
packages/core/drizzle/0005_live_quiz_v2.sql
packages/core/drizzle/0006_word_cloud.sql
packages/core/drizzle/0007_module_management.sql
packages/core/drizzle/0008_module_settings.sql
packages/core/drizzle/0009_iam_identity.sql
packages/core/drizzle/0010_rbac_permissions.sql
packages/core/drizzle/0011_rbac_role_status_version.sql
packages/core/drizzle/0012_iam_username_and_password_changed.sql
