# Live Presentations

**Status:** Available

## What it does

The **Live Presentations** module synchronizes three independent views in real time:

- **Stage (`/stage/:code`)**: fullscreen projector view with local slide pre-caching for offline resilience if Wi-Fi drops.
- **Remote Control (`/remote/:code`)**: presenter control from smartphone or browser with slide navigation, Laser pointer, Spotlight, Blackout, Polls, Live Q&A, Links & Materials, and private speaker notes.
- **Audience (`/session/:code`)**: accessed via QR Code or shared link to follow slides (with fullscreen mode), send reactions, vote in polls, submit questions, and open shared links.

## Prerequisites

- An active session started by the organizer under **Live Presentations**.
- For **PDF/PPTX import**, the `api` service must be running with document conversion enabled.
- For **Google Slides / Canva**, the external link must be public or embeddable.

## How to use

1. **Prepare deck**: Create a native deck, import a **PDF/PPTX** file, or link an external deck (**Google Slides** or **Canva**).
2. **Start live session**: Click **Start Live Session** to generate the 6-character room code and access tokens.
3. **Open Stage**: Open `/stage/:code` on the projector computer.
4. **Control from mobile**: Open `/remote/:code?token=...` on your smartphone to control slides, Laser, Spotlight, Polls, **Live Q&A**, and **Links & Materials**.
5. **Audience interaction**: Participants scan the QR Code to join `/session/:code`.

## Limitations

- **External presentations (Google Slides / Canva)**: slide navigation is controlled inside the embedded player on the stage; the remote control operates Laser, Spotlight, Polls, Q&A, and Links.
- **Offline mode**: works for native decks and pre-cached PDF/PPTX slides on the stage browser; real-time interactions (Q&A, polls, reactions) require API connectivity.

## Troubleshooting

- **Stage not updating**: verify the session code in the URL matches the active session and that the connection indicator is green.
- **Import error**: ensure the file is a valid `.pdf` or `.pptx` within the configured size limit.
