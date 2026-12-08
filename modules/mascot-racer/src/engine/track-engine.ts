import type { TrackId } from "@meetstack/contracts";

export interface TrackManifest {
  id: TrackId;
  namePt: string;
  nameEn: string;
  descriptionPt: string;
  descriptionEn: string;
  thumbnailUrl: string;
  skyColor: string;
  grassColor: string;
  trackDirtColor: string;
  trackStripeColor: string;
  laneDividerColor: string;
  fenceColor: string;
  grandstandColor: string;
  accentColor: string;
  propKind: "trees" | "mushrooms" | "banners" | "towers" | "palms" | "ipes";
  ambientIntensity: number;
  sunColor: string;
}

export const TRACK_CATALOG: Record<TrackId, TrackManifest> = {
  countryside: {
    id: "countryside",
    namePt: "Campo Clássico",
    nameEn: "Classic Countryside",
    descriptionPt:
      "Pista de terra batida entre árvores e arquibancada tradicional.",
    descriptionEn:
      "Classic dirt racecourse surrounded by meadow and wooden stands.",
    thumbnailUrl: "/assets/mascot-racer/tracks/countryside.png?v=3.3",
    skyColor: "#87ceeb",
    grassColor: "#4ade80",
    trackDirtColor: "#c28b52",
    trackStripeColor: "#b47d44",
    laneDividerColor: "#fef3c7",
    fenceColor: "#e7e5e4",
    grandstandColor: "#92400e",
    accentColor: "#f59e0b",
    propKind: "trees",
    ambientIntensity: 0.9,
    sunColor: "#fffbeb",
  },
  "enchanted-forest": {
    id: "enchanted-forest",
    namePt: "Floresta Encantada",
    nameEn: "Enchanted Forest",
    descriptionPt:
      "Trilha noturna iluminada com cogumelos mágicos e brilho suave.",
    descriptionEn:
      "Twilight forest trail with glowing mushrooms and soft highlights.",
    thumbnailUrl: "/assets/mascot-racer/tracks/enchanted-forest.png?v=3.3",
    skyColor: "#1e1b4b",
    grassColor: "#15803d",
    trackDirtColor: "#6b4f3a",
    trackStripeColor: "#5c4230",
    laneDividerColor: "#a7f3d0",
    fenceColor: "#78350f",
    grandstandColor: "#312e81",
    accentColor: "#34d399",
    propKind: "mushrooms",
    ambientIntensity: 0.8,
    sunColor: "#c4b5fd",
  },
  "community-festival": {
    id: "community-festival",
    namePt: "Festival da Comunidade",
    nameEn: "Community Festival",
    descriptionPt:
      "Arena festiva com bandeirinhas coloridas e clima de celebração.",
    descriptionEn:
      "Festive arena with colorful pennants and celebratory energy.",
    thumbnailUrl: "/assets/mascot-racer/tracks/community-festival.png?v=3.3",
    skyColor: "#38bdf8",
    grassColor: "#22c55e",
    trackDirtColor: "#d97706",
    trackStripeColor: "#b45309",
    laneDividerColor: "#ffffff",
    fenceColor: "#f8fafc",
    grandstandColor: "#1e293b",
    accentColor: "#ec4899",
    propKind: "banners",
    ambientIntensity: 0.95,
    sunColor: "#ffffff",
  },
  "cyber-city": {
    id: "cyber-city",
    namePt: "Cidade Tecnológica",
    nameEn: "Cyber City",
    descriptionPt:
      "Circuito urbano futurista com torres luminosas e raias ciano.",
    descriptionEn:
      "Futuristic city circuit with glowing towers and cyan lanes.",
    thumbnailUrl: "/assets/mascot-racer/tracks/cyber-city.png?v=3.3",
    skyColor: "#090d1f",
    grassColor: "#1e1b4b",
    trackDirtColor: "#1e293b",
    trackStripeColor: "#0f172a",
    laneDividerColor: "#22d3ee",
    fenceColor: "#a855f7",
    grandstandColor: "#111827",
    accentColor: "#22d3ee",
    propKind: "towers",
    ambientIntensity: 0.85,
    sunColor: "#a5f3fc",
  },
  beach: {
    id: "beach",
    namePt: "Praia Tropical",
    nameEn: "Tropical Beach",
    descriptionPt: "Areia dourada à beira-mar com palmeiras e sol vibrante.",
    descriptionEn: "Golden seaside sand track with palms and bright sunshine.",
    thumbnailUrl: "/assets/mascot-racer/tracks/beach.png?v=3.3",
    skyColor: "#0ea5e9",
    grassColor: "#38bdf8",
    trackDirtColor: "#fde68a",
    trackStripeColor: "#fcd34d",
    laneDividerColor: "#ffffff",
    fenceColor: "#fef3c7",
    grandstandColor: "#0369a1",
    accentColor: "#f97316",
    propKind: "palms",
    ambientIntensity: 1.0,
    sunColor: "#fef9c3",
  },
  cerrado: {
    id: "cerrado",
    namePt: "Aventura no Cerrado",
    nameEn: "Cerrado Adventure",
    descriptionPt: "Terra vermelha sob ipês amarelos ao pôr do sol.",
    descriptionEn: "Red earth raceway lined with golden ipê trees at sunset.",
    thumbnailUrl: "/assets/mascot-racer/tracks/cerrado.png?v=3.3",
    skyColor: "#fb923c",
    grassColor: "#65a30d",
    trackDirtColor: "#b45309",
    trackStripeColor: "#92400e",
    laneDividerColor: "#fef08a",
    fenceColor: "#78350f",
    grandstandColor: "#451a03",
    accentColor: "#facc15",
    propKind: "ipes",
    ambientIntensity: 0.95,
    sunColor: "#fed7aa",
  },
};

export interface TrackLayoutMetrics {
  laneCount: number;
  laneSpacing: number;
  trackHeight: number;
  mascotScale: number;
  baseZoom: number;
  startX: number;
  finishX: number;
  trackLength: number;
}

export function computeTrackLayout(racerCount: number): TrackLayoutMetrics {
  const laneCount = Math.max(1, Math.min(24, racerCount));
  const laneSpacing = laneCount <= 4 ? 1.9 : laneCount <= 10 ? 1.4 : 1.02;
  const trackHeight = Math.max(4.8, laneCount * laneSpacing + 1.4);
  const mascotScale = laneCount <= 4 ? 1.95 : laneCount <= 10 ? 1.6 : 1.28;
  const baseZoom = laneCount <= 4 ? 34 : laneCount <= 10 ? 28 : 23;
  const startX = -15;
  const finishX = 17;
  return {
    laneCount,
    laneSpacing,
    trackHeight,
    mascotScale,
    baseZoom,
    startX,
    finishX,
    trackLength: finishX - startX,
  };
}
