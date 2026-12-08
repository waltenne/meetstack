import type {
  MascotPaletteId,
  MascotSelectionMode,
  MascotSpeciesId,
  RaceThemeId,
} from "@meetstack/contracts";

export interface MascotCatalogEntry {
  id: MascotSpeciesId;
  namePt: string;
  nameEn: string;
  defaultColors: {
    primary: [number, number, number];
    secondary: [number, number, number];
    shadow: [number, number, number];
  };
  spritesheetUrl: string;
  previewUrl: string;
}

export interface PalettePreset {
  id: MascotPaletteId;
  namePt: string;
  nameEn: string;
  primary: [number, number, number];
  secondary: [number, number, number];
  shadow: [number, number, number];
  swatchHex: string;
}

export const PALETTE_PRESETS: Record<MascotPaletteId, PalettePreset> = {
  original: {
    id: "original",
    namePt: "Original",
    nameEn: "Original",
    primary: [180, 123, 72],
    secondary: [214, 158, 102],
    shadow: [124, 78, 41],
    swatchHex: "#b47b48",
  },
  mint: {
    id: "mint",
    namePt: "Verde Menta",
    nameEn: "Mint Green",
    primary: [52, 211, 153],
    secondary: [167, 243, 208],
    shadow: [5, 150, 105],
    swatchHex: "#34d399",
  },
  blue: {
    id: "blue",
    namePt: "Azul",
    nameEn: "Sky Blue",
    primary: [56, 189, 248],
    secondary: [186, 230, 253],
    shadow: [3, 105, 161],
    swatchHex: "#38bdf8",
  },
  pink: {
    id: "pink",
    namePt: "Rosa",
    nameEn: "Sakura Pink",
    primary: [244, 114, 182],
    secondary: [251, 207, 232],
    shadow: [190, 24, 93],
    swatchHex: "#f472b6",
  },
  purple: {
    id: "purple",
    namePt: "Roxo",
    nameEn: "Royal Purple",
    primary: [167, 139, 250],
    secondary: [221, 214, 254],
    shadow: [109, 40, 217],
    swatchHex: "#a78bfa",
  },
  gold: {
    id: "gold",
    namePt: "Dourado",
    nameEn: "Champion Gold",
    primary: [250, 204, 21],
    secondary: [254, 240, 138],
    shadow: [180, 83, 9],
    swatchHex: "#facc15",
  },
};

export const MASCOT_CATALOG: Record<MascotSpeciesId, MascotCatalogEntry> = {
  capybara: {
    id: "capybara",
    namePt: "Capivara",
    nameEn: "Capybara",
    defaultColors: {
      primary: [180, 123, 72],
      secondary: [214, 158, 102],
      shadow: [124, 78, 41],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/capybara/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/capybara/preview.png?v=3.3",
  },
  duck: {
    id: "duck",
    namePt: "Pato",
    nameEn: "Duck",
    defaultColors: {
      primary: [248, 250, 252],
      secondary: [226, 232, 240],
      shadow: [203, 213, 225],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/duck/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/duck/preview.png?v=3.3",
  },
  frog: {
    id: "frog",
    namePt: "Sapo",
    nameEn: "Frog",
    defaultColors: {
      primary: [34, 197, 94],
      secondary: [134, 239, 172],
      shadow: [21, 128, 61],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/frog/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/frog/preview.png?v=3.3",
  },
  cat: {
    id: "cat",
    namePt: "Gato",
    nameEn: "Cat",
    defaultColors: {
      primary: [30, 41, 59],
      secondary: [248, 250, 252],
      shadow: [15, 23, 42],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/cat/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/cat/preview.png?v=3.3",
  },
  pig: {
    id: "pig",
    namePt: "Porquinho",
    nameEn: "Pig",
    defaultColors: {
      primary: [244, 114, 182],
      secondary: [251, 207, 232],
      shadow: [219, 39, 119],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/pig/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/pig/preview.png?v=3.3",
  },
  hamster: {
    id: "hamster",
    namePt: "Hamster",
    nameEn: "Hamster",
    defaultColors: {
      primary: [234, 179, 8],
      secondary: [254, 249, 195],
      shadow: [161, 98, 7],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/hamster/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/hamster/preview.png?v=3.3",
  },
  penguin: {
    id: "penguin",
    namePt: "Pinguim",
    nameEn: "Penguin",
    defaultColors: {
      primary: [51, 65, 85],
      secondary: [203, 213, 225],
      shadow: [15, 23, 42],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/penguin/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/penguin/preview.png?v=3.3",
  },
  rabbit: {
    id: "rabbit",
    namePt: "Coelho",
    nameEn: "Rabbit",
    defaultColors: {
      primary: [226, 232, 240],
      secondary: [255, 255, 255],
      shadow: [148, 163, 184],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/rabbit/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/rabbit/preview.png?v=3.3",
  },
  ghost: {
    id: "ghost",
    namePt: "Fantasma",
    nameEn: "Ghost",
    defaultColors: {
      primary: [196, 181, 253],
      secondary: [237, 233, 254],
      shadow: [124, 58, 237],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/ghost/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/ghost/preview.png?v=3.3",
  },
  hedgehog: {
    id: "hedgehog",
    namePt: "Ouriço",
    nameEn: "Hedgehog",
    defaultColors: {
      primary: [146, 64, 14],
      secondary: [253, 230, 138],
      shadow: [69, 26, 3],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/hedgehog/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/hedgehog/preview.png?v=3.3",
  },
  mouse: {
    id: "mouse",
    namePt: "Ratinho",
    nameEn: "Mouse",
    defaultColors: {
      primary: [148, 163, 184],
      secondary: [226, 232, 240],
      shadow: [71, 85, 105],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/mouse/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/mouse/preview.png?v=3.3",
  },
  robot: {
    id: "robot",
    namePt: "Robô",
    nameEn: "Robot",
    defaultColors: {
      primary: [56, 189, 248],
      secondary: [186, 230, 253],
      shadow: [3, 105, 161],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/robot/spritesheet.png?v=3.3",
    previewUrl: "/assets/mascot-racer/mascots/robot/preview.png?v=3.3",
  },
  jacare: {
    id: "jacare",
    namePt: "Jacaré",
    nameEn: "Alligator",
    defaultColors: {
      primary: [34, 197, 94],
      secondary: [74, 222, 128],
      shadow: [21, 128, 61],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/jacare/spritesheet.png?v=3.4",
    previewUrl: "/assets/mascot-racer/mascots/jacare/preview.png?v=3.4",
  },
  picapau: {
    id: "picapau",
    namePt: "Pica-pau",
    nameEn: "Woodpecker",
    defaultColors: {
      primary: [51, 65, 85],
      secondary: [100, 116, 139],
      shadow: [15, 23, 42],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/picapau/spritesheet.png?v=3.4",
    previewUrl: "/assets/mascot-racer/mascots/picapau/preview.png?v=3.4",
  },
  periquito: {
    id: "periquito",
    namePt: "Periquito",
    nameEn: "Parakeet",
    defaultColors: {
      primary: [34, 197, 94],
      secondary: [134, 239, 172],
      shadow: [21, 128, 61],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/periquito/spritesheet.png?v=3.4",
    previewUrl: "/assets/mascot-racer/mascots/periquito/preview.png?v=3.4",
  },
  "cachorro-caramelo": {
    id: "cachorro-caramelo",
    namePt: "Cachorro Caramelo",
    nameEn: "Caramel Dog",
    defaultColors: {
      primary: [217, 119, 6],
      secondary: [245, 158, 11],
      shadow: [146, 64, 14],
    },
    spritesheetUrl:
      "/assets/mascot-racer/mascots/cachorro-caramelo/spritesheet.png?v=3.4",
    previewUrl:
      "/assets/mascot-racer/mascots/cachorro-caramelo/preview.png?v=3.4",
  },
  urso: {
    id: "urso",
    namePt: "Urso",
    nameEn: "Bear",
    defaultColors: {
      primary: [146, 64, 14],
      secondary: [180, 83, 9],
      shadow: [69, 26, 3],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/urso/spritesheet.png?v=3.4",
    previewUrl: "/assets/mascot-racer/mascots/urso/preview.png?v=3.4",
  },
  tigre: {
    id: "tigre",
    namePt: "Tigre",
    nameEn: "Tiger",
    defaultColors: {
      primary: [249, 115, 22],
      secondary: [251, 146, 60],
      shadow: [194, 65, 12],
    },
    spritesheetUrl: "/assets/mascot-racer/mascots/tigre/spritesheet.png?v=3.4",
    previewUrl: "/assets/mascot-racer/mascots/tigre/preview.png?v=3.4",
  },
};

const SPECIES_LIST = Object.keys(MASCOT_CATALOG) as MascotSpeciesId[];
const PALETTE_LIST = Object.keys(PALETTE_PRESETS) as MascotPaletteId[];

export function speciesFromLegacyTheme(themeId: RaceThemeId): MascotSpeciesId {
  switch (themeId) {
    case "capybara":
      return "capybara";
    case "penguin":
      return "penguin";
    case "robot":
      return "robot";
    case "space":
      return "ghost";
    case "retro":
      return "frog";
    default:
      return "duck";
  }
}

export function assignMascotForLane(
  laneIdx: number,
  mode: MascotSelectionMode,
  defaultSpecies: MascotSpeciesId,
  defaultPalette: MascotPaletteId,
): { species: MascotSpeciesId; palette: MascotPaletteId } {
  if (mode === "single") {
    return {
      species: defaultSpecies,
      palette: PALETTE_LIST[laneIdx % PALETTE_LIST.length] ?? defaultPalette,
    };
  }
  return {
    species: SPECIES_LIST[laneIdx % SPECIES_LIST.length] ?? defaultSpecies,
    palette: PALETTE_LIST[laneIdx % PALETTE_LIST.length] ?? defaultPalette,
  };
}
