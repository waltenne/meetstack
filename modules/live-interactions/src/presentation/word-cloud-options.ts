import type {
  WordCloudActivity,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";

export const VISUALIZATION_OPTIONS: Array<{
  id: WordCloudVisualizationMode;
  label: string;
}> = [
  { id: "classic", label: "Nuvem clássica" },
  { id: "bubbles", label: "Bolhas" },
  { id: "bars", label: "Barras" },
  { id: "ranking", label: "Ranking" },
  { id: "tag_wall", label: "Tag Wall" },
  { id: "treemap", label: "Treemap" },
];

export const PALETTE_SWATCHES: Array<{
  id: WordCloudActivity["settings"]["palette"];
  label: string;
  colors: string[];
}> = [
  {
    id: "meetstack",
    label: "MeetStack",
    colors: ["#A8C5AE", "#5E9E8D", "#D4A18A"],
  },
  { id: "ocean", label: "Oceano", colors: ["#38BDF8", "#818CF8", "#2DD4BF"] },
  { id: "sunset", label: "Sunset", colors: ["#FB7185", "#FBBF24", "#F97316"] },
  {
    id: "monochrome",
    label: "Mono",
    colors: ["#F1F3EE", "#A1AAA2", "#7C877E"],
  },
];
