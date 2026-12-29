import * as THREE from "three";
import type { TrackManifest } from "../../engine/track-engine.js";

export const pixelTexCache = new Map<string, THREE.CanvasTexture>();
export const envTexCache = new Map<string, THREE.Texture>();

export function createTapeGroup(
  finishX: number,
  startX: number,
  trackHeight: number,
): {
  group: THREE.Group;
  ribbons: THREE.Mesh[];
} {
  const halfH = trackHeight / 2;
  const group = new THREE.Group();

  // Tape base rectangle at finish line
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry((finishX - startX) * 0.3, 0.1),
    new THREE.MeshBasicMaterial({
      color: "#ff0000",
      opacity: 0.9,
      transparent: true,
    }),
  );
  base.position.set(finishX, 0.02, -halfH);
  base.rotation.x = -Math.PI / 2;
  group.add(base);

  // Tape ribbons that will break apart
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const ribbon = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.08),
      new THREE.MeshBasicMaterial({
        color: "#ff0000",
        opacity: 0.9,
        transparent: true,
      }),
    );
    const startXPos = finishX + Math.cos(angle) * 0.5;
    const startYPos = 0.02 + Math.sin(angle) * 0.5;
    ribbon.position.set(startXPos, startYPos, -halfH + 0.02 + i * 0.03);
    ribbon.rotation.z = angle;
    group.add(ribbon);
    ribbons.push(ribbon);
  }

  return { group, ribbons };
}

export function getEnvironmentPropUrl(
  propKind: TrackManifest["propKind"],
): string {
  switch (propKind) {
    case "mushrooms":
      return "/assets/mascot-racer/environments/mushroom-glow.png?v=3.3";
    case "banners":
      return "/assets/mascot-racer/environments/stall-festival.png?v=3.3";
    case "towers":
      return "/assets/mascot-racer/environments/tower-cyber.png?v=3.3";
    case "palms":
      return "/assets/mascot-racer/environments/tree-palm.png?v=3.3";
    case "ipes":
      return "/assets/mascot-racer/environments/tree-ipe.png?v=3.3";
    default:
      return "/assets/mascot-racer/environments/tree-oak.png?v=3.3";
  }
}

export function createOrganicTerrainTexture(
  baseHex: string,
  speckHex: string,
  repeatX: number,
  repeatY: number,
  kind: "grass" | "dirt",
): THREE.CanvasTexture {
  const key = `${kind}:${baseHex}:${speckHex}:${repeatX}:${repeatY}`;
  const cached = pixelTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 64, 64);

    // Deterministic organic 16-bit tufts/pebbles (no harsh checkerboard!)
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const h =
          Math.abs((x * 73856093) ^ (y * 19349663) ^ (x * y * 83492791)) % 97;
        if (kind === "grass") {
          if (h < 14) {
            ctx.fillStyle = speckHex;
            ctx.fillRect(x, y, 2, 3); // grass blade tuft
          } else if (h === 41) {
            ctx.fillStyle = "#fef08a"; // tiny yellow wildflower
            ctx.fillRect(x, y, 2, 2);
          } else if (h === 73) {
            ctx.fillStyle = "#fbcfe8"; // tiny pink wildflower
            ctx.fillRect(x, y, 2, 2);
          }
        } else {
          if (h < 16) {
            ctx.fillStyle = speckHex;
            ctx.fillRect(x, y, h % 2 === 0 ? 3 : 2, 2); // organic pebbles/grain
          }
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  pixelTexCache.set(key, tex);
  return tex;
}
