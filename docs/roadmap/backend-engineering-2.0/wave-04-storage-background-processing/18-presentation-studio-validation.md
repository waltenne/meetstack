# 18 — Presentation Studio Async Experience Validation (Wave 4B)

## Implemented UI & Client Integration

- **`presentationApi.listJobs`** added to `modules/live-presentations/src/presentation/client.ts` alongside `importFileAsync`, `getJob`, `cancelJob`, and `retryJob`.
- **`AsyncImportJobsPanel`** (`modules/live-presentations/src/presentation/AsyncImportJobsPanel.tsx`) mounted in `PresentationShell.tsx`:
  - Automatically loads active and recent import jobs on mount and after page reload.
  - Displays real measured progress (`0–100%`) when reported by the converter, or an honest indeterminate pulse indicator when `progress === null` (no simulated percentages or fake ETAs).
  - Shows translated `status` and `currentStage` labels in PT-BR, EN, and ES (`apps/web/src/i18n/locales/{pt-BR,en,es}/presentations.json`, validated by `node scripts/validate-i18n.mjs`).
  - Supports Cancel (`QUEUED`/`PROCESSING`), Retry (`FAILED`/`CANCELLED`), and automatic deck availability upon `COMPLETED`.
- **`PresentationCreateModal.tsx`**: PDF/PPTX uploads default to background async import (`202 Accepted`), closing the modal immediately so presenters can continue navigating other views while conversion runs. Synchronous import remains preserved for compatibility.

## Security Hardening (`/jobs`)

- Fixed CodeQL polynomial ReDoS in `apps/api/src/job-routes.ts` by replacing Bearer regex with linear-time parsing.
- `resolveJobScope` derives `workspaceId` exclusively from server-authenticated `request.auth`, ignoring spoofable client headers.
- `/jobs` Socket.IO namespace authenticates sessions server-side via `identityService.authenticateSession(token)` (checking active status and `mustChangePassword`) and never trusts client-supplied `ownerId` or `workspaceId`.
