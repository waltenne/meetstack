# Live Raffle

**Status:** Available

## What it does

The **Live Raffle** module runs real-time raffles with stage animations:

- Server-side cryptographic **Fisher-Yates** shuffle.
- Audience registration via QR Code or shared link (`/raffle/:code`).
- Quick selection of **1 to 10 winners** per draw.
- Animated countdown and reveal on stage, with instant status update on the participant's device.

## Prerequisites

- A raffle session created by the organizer under **Live Raffle**.
- Active API connection for participant registration and result broadcast.

## How to use

1. **Open Raffle Stage**: Navigate to **Live Raffle** and place the stage on the main projector.
2. **Audience registration**: Participants scan the QR Code on the stage and submit their names.
3. **Configure winners**: Select the number of winners (1 to 10).
4. **Draw**: Click **Draw** to start the countdown and reveal the winners.

## Limitations

- Active server connectivity is required during registration and draw execution.

## Troubleshooting

- **Participant missing from list**: ask them to reload the registration page or verify the room code.
