import * as THREE from "three";
import type { MascotPaletteId, MascotSpeciesId } from "@meetstack/contracts";
import { MASCOT_CATALOG, PALETTE_PRESETS } from "./mascot-registry.js";

const textureCache = new Map<string, THREE.CanvasTexture>();
const spriteDataUrlCache = new Map<string, string>();
const previewDataUrlCache = new Map<string, string>();
const imagePromiseCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imagePromiseCache.get(url);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
  imagePromiseCache.set(url, promise);
  return promise;
}

function approxMatch(
  r: number,
  g: number,
  b: number,
  target: [number, number, number],
): boolean {
  return (
    Math.abs(r - target[0]) < 12 &&
    Math.abs(g - target[1]) < 12 &&
    Math.abs(b - target[2]) < 12
  );
}

function renderPaletteSwappedCanvas(
  img: HTMLImageElement,
  species: MascotSpeciesId,
  paletteId: MascotPaletteId,
): HTMLCanvasElement {
  const entry = MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
  const canvas = document.createElement("canvas");
  canvas.width = img.width || 512;
  canvas.height = img.height || 256;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const targetPalette = PALETTE_PRESETS[paletteId];

    // Spritesheets are baked with each species' natural original colors.
    // For "original", keep pixels untouched. For alternate palettes, selectively
    // replace ONLY the species' primary/secondary/shadow colors while preserving
    // outlines, eyes, beak/nose highlights, and alpha transparency.
    if (paletteId !== "original" && targetPalette) {
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] ?? 0;
        if (a === 0) continue;
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;

        if (approxMatch(r, g, b, entry.defaultColors.primary)) {
          data[i] = targetPalette.primary[0];
          data[i + 1] = targetPalette.primary[1];
          data[i + 2] = targetPalette.primary[2];
        } else if (approxMatch(r, g, b, entry.defaultColors.secondary)) {
          data[i] = targetPalette.secondary[0];
          data[i + 1] = targetPalette.secondary[1];
          data[i + 2] = targetPalette.secondary[2];
        } else if (approxMatch(r, g, b, entry.defaultColors.shadow)) {
          data[i] = targetPalette.shadow[0];
          data[i + 1] = targetPalette.shadow[1];
          data[i + 2] = targetPalette.shadow[2];
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

/**
 * Loads a mascot spritesheet, applies pixel-exact palette swapping preserving
 * outlines/eyes/alpha, and configures NearestFilter + no mipmaps for 16-bit crispness.
 */
export async function getPaletteSwappedSpriteTexture(
  species: MascotSpeciesId,
  paletteId: MascotPaletteId,
): Promise<THREE.CanvasTexture> {
  const cacheKey = `${species}::${paletteId}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const entry = MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
  const img = await loadImage(entry.spritesheetUrl);
  const canvas = renderPaletteSwappedCanvas(img, species, paletteId);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1 / 8, 1 / 4);
  texture.needsUpdate = true;

  textureCache.set(cacheKey, texture);
  return texture;
}

/**
 * Returns a cached PNG Data URL of the full 512x256 spritesheet with the
 * selected palette applied, for use in 2D UI views (Selector, Waiting Room, Control Room).
 */
export async function getPaletteSwappedSpriteDataUrl(
  species: MascotSpeciesId,
  paletteId: MascotPaletteId,
): Promise<string> {
  const cacheKey = `${species}::${paletteId}`;
  const cached = spriteDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const entry = MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
  const img = await loadImage(entry.spritesheetUrl);
  const canvas = renderPaletteSwappedCanvas(img, species, paletteId);
  const dataUrl = canvas.toDataURL("image/png");
  spriteDataUrlCache.set(cacheKey, dataUrl);
  return dataUrl;
}

/**
 * Returns a cached 64x64 single-frame PNG Data URL with the selected palette applied.
 */
export async function getPaletteSwappedPreviewDataUrl(
  species: MascotSpeciesId,
  paletteId: MascotPaletteId,
  row = 0,
  col = 0,
): Promise<string> {
  const cacheKey = `${species}::${paletteId}::${row}::${col}`;
  const cached = previewDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const entry = MASCOT_CATALOG[species] ?? MASCOT_CATALOG.capybara;
  const img = await loadImage(entry.spritesheetUrl);
  const fullCanvas = renderPaletteSwappedCanvas(img, species, paletteId);

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = 64;
  frameCanvas.height = 64;
  const fctx = frameCanvas.getContext("2d");
  if (fctx) {
    fctx.imageSmoothingEnabled = false;
    fctx.drawImage(fullCanvas, col * 64, row * 64, 64, 64, 0, 0, 64, 64);
  }
  const dataUrl = frameCanvas.toDataURL("image/png");
  previewDataUrlCache.set(cacheKey, dataUrl);
  return dataUrl;
}
