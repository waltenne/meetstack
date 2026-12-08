import { useEffect, useState } from "react";
import type { MascotPaletteId, MascotSpeciesId } from "@meetstack/contracts";
import { MASCOT_CATALOG } from "../engine/mascot-registry.js";
import { getPaletteSwappedSpriteDataUrl } from "../engine/palette-engine.js";

export type MascotAnimationMode = "idle" | "run" | "sprint" | "victory";

const ANIM_META: Record<
  MascotAnimationMode,
  { row: number; frames: number; fps: number }
> = {
  idle: { row: 0, frames: 4, fps: 4 },
  run: { row: 1, frames: 8, fps: 12 },
  sprint: { row: 2, frames: 6, fps: 14 },
  victory: { row: 3, frames: 8, fps: 9 },
};

export interface PixelMascotSpriteProps {
  species: MascotSpeciesId;
  palette: MascotPaletteId;
  animation?: MascotAnimationMode;
  size?: number;
  animate?: boolean;
  className?: string;
  alt?: string;
}

/**
 * Renders an animated 16-bit pixel-art mascot using the exact shared
 * Asset Registry & Palette Engine spritesheet (zero duplicate asset sets).
 */
export function PixelMascotSprite({
  species,
  palette,
  animation = "idle",
  size = 64,
  animate = true,
  className = "",
  alt,
}: PixelMascotSpriteProps) {
  const entry = MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
  const [sheetUrl, setSheetUrl] = useState<string>(entry.spritesheetUrl);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    let mounted = true;
    void getPaletteSwappedSpriteDataUrl(species, palette)
      .then((url) => {
        if (mounted) setSheetUrl(url);
      })
      .catch(() => {
        if (mounted) setSheetUrl(entry.spritesheetUrl);
      });
    return () => {
      mounted = false;
    };
  }, [species, palette, entry.spritesheetUrl]);

  const meta = ANIM_META[animation];

  useEffect(() => {
    setFrame(0);
    if (!animate) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const id = window.setInterval(
      () => {
        setFrame((prev) => (prev + 1) % meta.frames);
      },
      Math.round(1000 / meta.fps),
    );
    return () => window.clearInterval(id);
  }, [animate, meta.frames, meta.fps, animation]);

  const bgPosX = `-${frame * size}px`;
  const bgPosY = `-${meta.row * size}px`;

  return (
    <div
      role="img"
      aria-label={alt ?? entry.namePt}
      className={`inline-block shrink-0 select-none [image-rendering:pixelated] ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundImage: `url("${sheetUrl}")`,
        backgroundRepeat: "no-repeat",
        backgroundSize: `${size * 8}px ${size * 4}px`,
        backgroundPosition: `${bgPosX} ${bgPosY}`,
      }}
    />
  );
}
