# MeetStack Overview

**MeetStack (`v0.1.0`)** is a _local-first_, self-hosted live event operation and interaction platform. It connects **organizer**, **presenter**, and **participant** in real time, synchronizing the stage **projector screen** with smartphones without requiring app installation.

## Roles and Views

- **Organizer**: prepares presentations, raffles, quizzes, word clouds, and mascot races from the main dashboard, manages modules and settings, and generates session codes.
- **Presenter**: uses the **Remote Control** (`/remote/:code`) on mobile to advance slides, toggle Laser/Spotlight/Blackout, open polls, moderate **Live Q&A**, and share **Links & Materials**.
- **Participant (Audience)**: joins via local QR Code or shared link (`/session/:code`, `/raffle/:code`, `/interactions/session/:code`, or `/racer/join`) to follow slides, react, vote, submit questions, answer quizzes, send words, or join draws.
- **Stage**: displayed on the projector with high contrast, distance-readable typography, and local slide pre-caching.

## Real Event Journey

1. **Preparation**: create a native or Slidev deck, import a **PDF/PPTX** file, link **Google Slides** / **Canva**, or configure a Quiz, Word Cloud, Live Draw, or Mascot Racer session.
2. **Session start**: starting a live session generates a 6-character room code and access tokens.
3. **Sharing**: the stage displays a locally generated QR Code and room code for instant mobile access.
4. **Live delivery**: run synchronized presentations, Q&A, polls, quizzes with 3D podium, moderated word clouds, CSPRNG prize draws, or animated mascot races.
5. **Closing**: close submissions or end the session from the control view.

## Included in `v0.1.0`

| Capability                          | Status                     | Conditions & Notes                                                 | Guide                                            |
| :---------------------------------- | :------------------------- | :----------------------------------------------------------------- | :----------------------------------------------- |
| **Live Presentations**              | Available                  | Native, Slidev, PDF/PPTX, external embeds; offline stage pre-cache | [Live Presentations](?doc=live-presentations)    |
| **Live Q&A, Reactions & Polls**     | Available                  | Manual/auto moderation; real-time Socket.IO sync                   | [Live Presentations](?doc=live-presentations)    |
| **Live Draw (Raffle)**              | Available                  | Server-side CSPRNG Fisher-Yates shuffle; 1 to 10 winners           | [Live Raffle](?doc=live-raffle)                  |
| **Live Quiz & Word Cloud**          | Available                  | Authoritative timers, leaderboard, 3D podium, 4 word cloud views   | [Live Quiz & Word Cloud](?doc=live-interactions) |
| **Mascot Racer**                    | Available                  | Three.js race draws, 6 themes, custom PNG/WebP mascots (5–500)     | [Mascot Racer](?doc=mascot-racer)                |
| **Core (Settings, Modules & i18n)** | Available                  | Settings 2.0, Module Manager, Feature Flags, `pt-BR` & `en`        | [Architecture](?doc=architecture-overview)       |
| **Event CRM**                       | Beta (Disabled by default) | Enable via Module Manager / Feature Flags                          | [Event CRM](?doc=crm-guide)                      |
