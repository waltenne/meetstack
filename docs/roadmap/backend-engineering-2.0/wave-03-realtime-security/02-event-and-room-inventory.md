# 02 — Event & Room Inventory

| Namespace | Rooms | Auth Middleware | Initial Sync Event | High-Frequency / Critical Events |
| --- | --- | --- | --- | --- |
| `/` (Raffle) | `raffle:<code>`, `raffle:<code>:host` | `RaffleSocketAuthSchema` + host token + `bindSocketIdentity` (`raffle.operate`) + per-IP limiter (300/60s) | `raffle:snapshot` | `raffle:participant_joined`, `raffle:draw_started`, `raffle:draw_revealed` |
| `/presentations` | `pres:<code>`, `pres:<code>:host`, `pres:<code>:runtime` | `PresentationSocketAuthSchema` + host token + `bindSocketIdentity` (`presentations.operate`) | `presentation:state` | `presentation:pointer` (30 Hz, 5s verified-session cache), `presentation:navigate`, `presentation:qa_*` |
| `/quiz` | `quiz:<id>:host`, `quiz:<id>:screen`, `quiz:<id>:participants`, `quiz:<id>:p:<pid>` | Role + host/participant token + `bindSocketIdentity` (`quiz.operate`) | `quiz:session:updated` | `quiz:session:updated`, `quiz:stage:audio` |
| `/wordcloud` | `wc:<id>:host`, `wc:<id>:screen`, `wc:<id>:participants` | Role + host/participant token + `bindSocketIdentity` (`wordcloud.moderate`) | `wordcloud:session:updated` (**added in Wave 3**) | `wordcloud:session:updated` |
