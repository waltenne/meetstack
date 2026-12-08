# Live Quiz & Word Cloud

**Status:** Available (`v0.1.0`)

## What it does

The **Live Interactions** module (`@meetstack/module-live-interactions`) delivers two real-time audience engagement experiences:

- **Live Quiz**: competitive trivia with authoritative server-side timers, speed or fixed scoring, live leaderboard, and a 3D cinematic podium (`Three.js`) with automatic 2D fallback.
- **Word Cloud**: real-time audience word collection, text normalization, host moderation, and 4 dynamic visualizations (**Classic**, **Bubble**, **Animated Bar**, and **Ranking**).

## How to use

### Live Quiz

1. Create a quiz session under **Live Interactions** and configure questions, answer options, and time limits.
2. Open the **Stage** view on the projector so participants can scan the QR Code and join from their phones.
3. Advance through questions from the host control; answers and scores are validated and computed exclusively on the server.
4. Reveal the final rankings on the animated podium at the end of the session.

### Word Cloud

1. Create a word cloud prompt and open the **Stage** view for the audience.
2. Participants submit words or short phrases from their smartphones.
3. Moderate incoming submissions in real time and switch between the 4 visualization modes on the fly.

## Notes

- Scoring, timers, and moderation are authoritative on the backend (`apps/api`).
- Real-time synchronization requires an active Socket.IO connection (`/quiz` and `/wordcloud` namespaces).
