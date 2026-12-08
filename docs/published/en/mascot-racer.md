# Mascot Racer

**Status:** Available (`v0.1.0`)

## What it does

The **Mascot Racer** module (`@meetstack/module-mascot-racer`) turns prize draws into an animated 3D/Pixel-Art race powered by **Three.js** while keeping winner selection cryptographically authoritative on the backend:

- **Authoritative winner selection**: winners are determined server-side using CSPRNG (`node:crypto.randomInt`) before the race animation plays out.
- **6 race themes** and **peloton scaling** supporting from 5 to 500 participants.
- **Custom mascots**: organizers can upload custom PNG or WebP mascots (`<= 400 KB`; SVG uploads are rejected for security).
- **Mobile-first join**: participants join via QR Code or 6-character code at `/racer/join`.

## How to use

1. Open **Mascot Racer** from the dashboard and configure the race theme, mascot set, and number of winners.
2. Open the **Race Stage** (`/racer/stage`) on the projector so participants can scan the QR Code and pick their mascot.
3. Confirm the ready check and start the race to watch the animated finish and winner reveal.

## Limitations

- Active API and Socket.IO connectivity is required during registration and race execution.
- Custom mascot uploads are restricted to PNG and WebP images up to 400 KB.
