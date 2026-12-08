import type { RaceThemeId } from "@meetstack/contracts";

export interface RaceThemeDefinition {
  id: RaceThemeId;
  namePt: string;
  nameEn: string;
  trackBg: string;
  laneStripe: string;
  accent: string;
  badgeText: string;
  spriteGlyph: string;
}

export const RACE_THEMES: Record<RaceThemeId, RaceThemeDefinition> = {
  duck: {
    id: "duck",
    namePt: "Duck Race",
    nameEn: "Duck Race",
    trackBg: "#0f2933",
    laneStripe: "#163d4c",
    accent: "#facc15",
    badgeText: "Patos",
    spriteGlyph: "🦆",
  },
  capybara: {
    id: "capybara",
    namePt: "Capybara Race",
    nameEn: "Capybara Race",
    trackBg: "#1c2b21",
    laneStripe: "#263b2d",
    accent: "#d97706",
    badgeText: "Capivaras",
    spriteGlyph: "🦫",
  },
  penguin: {
    id: "penguin",
    namePt: "Penguin Race",
    nameEn: "Penguin Race",
    trackBg: "#0f1e36",
    laneStripe: "#172d4f",
    accent: "#38bdf8",
    badgeText: "Pinguins",
    spriteGlyph: "🐧",
  },
  robot: {
    id: "robot",
    namePt: "Robot Race",
    nameEn: "Robot Race",
    trackBg: "#18181b",
    laneStripe: "#27272a",
    accent: "#a855f7",
    badgeText: "Robôs",
    spriteGlyph: "🤖",
  },
  space: {
    id: "space",
    namePt: "Space Race",
    nameEn: "Space Race",
    trackBg: "#090d1f",
    laneStripe: "#141b3d",
    accent: "#22d3ee",
    badgeText: "Espaço",
    spriteGlyph: "🚀",
  },
  retro: {
    id: "retro",
    namePt: "Retro Race",
    nameEn: "Retro Race",
    trackBg: "#1a132b",
    laneStripe: "#2a1f45",
    accent: "#f43f5e",
    badgeText: "Retro 8-bit",
    spriteGlyph: "👾",
  },
};
