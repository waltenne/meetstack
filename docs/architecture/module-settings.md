# Module Settings

Module Settings extends the Module Manager with versioned, module-owned settings. Availability and lifecycle controls remain in the existing feature-access service; functional settings are resolved separately and cannot override a disabled module or kill switch.

## Presentations v1

The registered sources are derived from the existing presentation contract and adapters:

| Source        | Category | Compatibility | Runtime characteristics                                         |
| ------------- | -------- | ------------- | --------------------------------------------------------------- |
| Native        | Creation | Supported     | Offline, editable, remote control and speaker notes             |
| PDF           | File     | Supported     | Page navigation; original animations are not retained           |
| PPTX          | File     | Supported     | Converted to static pages; original animations are not retained |
| Markdown      | File     | Supported     | Offline rendered slides                                         |
| Google Slides | Link     | Experimental  | Network/iframe limitations; public links only                   |
| Canva         | Link     | Experimental  | Network/iframe limitations; public links only                   |
| Slidev        | ZIP file | Experimental  | Click navigation, transitions and offline bundle runtime        |

PPT, ODP, HTML, Reveal.js, image-only imports, PowerPoint Online, hosted Slidev/Reveal and arbitrary URLs are not registered because no complete operational adapter exists.

Em uma instalação nova, somente PDF e PPTX são habilitados por padrão. Native, Markdown, Google Slides, Canva e Slidev permanecem registrados, porém desabilitados até ativação administrativa explícita.

## Resolution and safety

The effective decision order is: technical catalog, emergency kill switch, global module availability, global security rules, global source setting, restrictive workspace setting, user permission, then operation policy. A workspace may restrict a globally enabled source but cannot re-enable a globally disabled source.

Disabling a source blocks new deck creation/import and content replacement. Existing records and artifacts are never deleted. `preserve_existing` permits sessions from existing decks; `block_execution` rejects new sessions for disabled sources. Active sessions continue to follow the Module Manager graceful/immediate policy.

The administrative API requires the shared admin authorization guard, validates payloads with Zod, requires an audit reason, and uses an expected version to reject concurrent stale writes. The local-first service currently uses atomic file replacement. Migration `0008_module_settings.sql` defines the PostgreSQL configuration and audit tables, but wiring the runtime repository to those tables remains required before production database-backed homologation.

## Endpoints

- `GET /api/admin/modules/:moduleKey/settings`
- `PUT /api/admin/modules/:moduleKey/settings`
- `GET /api/presentations/sources`

Operational presentation endpoints enforce the effective source setting server-side and return stable codes `PRESENTATION_SOURCE_DISABLED` or `PRESENTATION_SOURCE_EXECUTION_BLOCKED`.
