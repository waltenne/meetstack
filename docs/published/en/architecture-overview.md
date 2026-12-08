# Architecture

MeetStack is a modular monorepo where the React frontend consumes typed contracts and communicates with the Fastify API over REST and Socket.IO.

## System Components

| Component              | Responsibility                                                                 | Repository Path              |
| :--------------------- | :----------------------------------------------------------------------------- | :--------------------------- |
| **Web Interface**      | Dashboard, Stage, Remote Control, Audience, Settings 2.0, Docs, and i18n       | `apps/web`                   |
| **API & Realtime**     | REST routes, session/admin auth, feature guards, and Socket.IO gateway         | `apps/api`                   |
| **Live Presentations** | Slide engine (Native/Slidev/PDF/PPTX), Q&A, polls, reactions, and links        | `modules/live-presentations` |
| **Live Draw (Raffle)** | CSPRNG raffle engine with Fisher-Yates shuffle and deferred reveal             | `modules/live-raffle`        |
| **Live Interactions**  | Live Quiz (authoritative timers, 3D podium) and Word Cloud (4 visualizations)  | `modules/live-interactions`  |
| **Mascot Racer**       | Gamified Three.js mascot race draws with authoritative server winner selection | `modules/mascot-racer`       |
| **Event CRM (Beta)**   | Contacts, organizations, sponsorships, and activities (disabled by default)    | `modules/crm`                |
| **Core**               | Module registry, sessions, Drizzle/Postgres, Redis, S3 storage, Feature Flags  | `packages/core`              |
| **Contracts**          | Shared Zod schemas between frontend and backend                                | `packages/contracts`         |
| **Shared UI**          | Base components, QR Code, engagement shells, and Markdown renderer             | `packages/ui`                |
| **Realtime Client**    | Socket.IO connection and event abstraction                                     | `packages/realtime`          |

## 1. System Components

```mermaid
flowchart LR
  Web["apps/web (React + Vite + Three.js)"] -->|REST /api| API["apps/api (Fastify)"]
  Web <-->|Socket.IO| API
  API --> Pres["modules/live-presentations"]
  API --> Raffle["modules/live-raffle"]
  API --> Inter["modules/live-interactions"]
  API --> Racer["modules/mascot-racer"]
  API --> Core["packages/core"]
  Core --> PG[(PostgreSQL 16)]
  Core --> Redis[(Redis 7)]
  Core --> S3[(RustFS S3)]
```

`apps/web` hosts the organizer, presenter, stage, and audience views, served by Nginx with reverse proxy to `/api` and `/socket.io` on `apps/api`. Domain modules (`live-presentations`, `live-raffle`, `live-interactions`, `mascot-racer`, and beta `crm`) remain horizontally isolated and share typed contracts via `packages/contracts` and platform services via `packages/core`.

## 2. Live Presentation Synchronization

```mermaid
sequenceDiagram
  participant R as Remote Control
  participant A as API / Socket.IO
  participant S as Stage
  participant P as Audience (Mobile)
  R->>A: POST /navigate (slideIndex, hostToken)
  A->>A: Validate token and persist state
  A-->>S: presentation:state (confirmed slideIndex)
  A-->>P: presentation:state (confirmed slideIndex)
  Note over S,P: On reconnect, GET /state recovers current slide
```

The **Remote Control** sends an authenticated command with `hostToken` to the **API**, which validates permission, updates session state, and broadcasts the confirmed index to both **Stage** and **Audience**. On reload or network drop, clients fetch the REST snapshot to recover the exact slide position.

## 3. Live Q&A

```mermaid
sequenceDiagram
  participant P as Audience (Mobile)
  participant A as API / Service
  participant R as Remote Control
  participant S as Stage
  P->>A: POST /qa/questions (text, author, cid)
  A-->>R: qa_updated (private queue + pending)
  R->>A: POST /qa/highlight (questionId, hostToken)
  A-->>S: qa_updated (highlightedQuestion)
  A-->>P: qa_updated (publicQuestions)
  P->>A: POST /qa/react (questionId, emoji)
  A-->>S: qa_reaction (updated counters)
```

Questions submitted by the **Audience** enter as `pending` in moderated mode (visible only in the **Remote Control** private queue) or `approved` in automatic mode. Only published questions and the active highlight are exposed to public views, and reactions are bound to the highlighted `questionId`.

## 4. Live Raffle

```mermaid
sequenceDiagram
  participant P as Audience (Mobile)
  participant A as API / Service
  participant S as Stage
  P->>A: POST /raffle/:code/join (name)
  A-->>S: Updated participant list
  S->>A: POST /raffle/:code/draw (winnersCount, hostToken)
  A->>A: Server-side cryptographic Fisher-Yates
  A-->>S: Countdown + winners
  A-->>P: Individual status (winner or participant)
```

Participants join the raffle via QR Code or link and register their names. When the draw is triggered, the server runs **Fisher-Yates**, confirms the winners, and broadcasts the result to the **Stage** and **Audience** devices.
