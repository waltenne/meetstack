# MeetStack Brand Guidelines

## 1. Official Brand Identity

- **Master Asset:** `docs/assets/branding/source/meetstack-logo.png` (`1254 × 1254` RGBA PNG, originating from root `logo.png`).
- **Preservation Rule:** Do not redraw, distort, recolor, or replace the official logo with generic icons. Workspace accent color preferences must **not** automatically recolor the official logo.

## 2. Asset Generation Pipeline

Run the reproducible pipeline whenever the master asset is updated:

```bash
python3 scripts/generate-brand-assets.py
```

This generates:

- `docs/assets/branding/generated/logo-{512,256,128,64,48,32,16}.png`
- `docs/assets/branding/generated/favicon.ico` (multi-resolution: 16, 32, 48)
- `docs/assets/branding/generated/apple-touch-icon.png` (180 × 180)
- `docs/assets/branding/social/social-preview.png` (1280 × 640)
- `docs/assets/branding/social/hero-banner.png` (1280 × 320)
- Synced public web assets in `apps/web/public/favicon.ico` and `apps/web/public/branding/`

## 3. Shared Component (`MeetStackLogo`)

Import `MeetStackLogo` from `@meetstack/ui`:

- `variant`: `"icon"` | `"full"` | `"compact"` | `"horizontal"` | `"centered"`
- `size`: `"sm"` (24px) | `"md"` (32px) | `"lg"` (48px) | `"xl"` (64px)
- `decorative`: Set `true` when adjacent text already announces "MeetStack".

## 4. Typography & UI Pairing

- **Administrative UI:** `Inter` (headings/body) + `JetBrains Mono` (version/metadata) + `Lucide` icons + `shadcn/ui`.
- **Dark & Light Mode:** Always use semantic theme tokens (`text-foreground`, `text-muted-foreground`) alongside the logo.

## 5. Visual Identity Preservation Policy

Incremental UI evolution under Frontend Engineering 2.0 is governed by the [Visual Identity Preservation Policy](visual-identity-preservation-policy.md). It defines the mandatory preserved elements, evolution goals, experience principles (Workspace/Admin Center, Audience, Stage), and restrictions.
