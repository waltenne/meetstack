import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
  buildRedesignedSpeciesGrid32,
  REDESIGNED_SPECIES_IDS,
} from "./mascot-redesign-6.mjs";

// Pure-Node RGBA PNG encoder (no external dependencies)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function hexToRgba(hex, alpha = 255) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
    alpha,
  ];
}

// Non-swappable accent & detail colors (preserved across all palettes)
const STATIC_COLORS = {
  ".": [0, 0, 0, 0],
  O: hexToRgba("#1b141a"), // Crisp dark outline
  E: hexToRgba("#111111"), // Eye pupil
  W: hexToRgba("#fffbeb"), // Eye shine / white belly / teeth
  B: hexToRgba("#f59e0b"), // Orange beak / feet / accent
  P: hexToRgba("#fb7185"), // Pink nose / inner ear / cheek blush
  G: hexToRgba("#22d3ee"), // Glowing cyan visor / spark
  R: hexToRgba("#dc2626"), // Woodpecker red crest (preserved across palettes)
  K: hexToRgba("#1e293b"), // Dark stripes / nose / wing markings
  C: hexToRgba("#fef3c7"), // Cream muzzle / belly / inner ear
  Y: hexToRgba("#facc15"), // Parakeet yellow head / gold accent
  S: hexToRgba("#14532d"), // Deep green scales / tail feather
  T: hexToRgba("#fbbf24"), // Trophy gold
  t: hexToRgba("#fef08a"), // Trophy highlight
  D: hexToRgba("#b45309"), // Trophy shadow
};

const SPECIES_SPECS = [
  {
    id: "capybara",
    namePt: "Capivara",
    nameEn: "Capybara",
    primary: "#b47b48",
    secondary: "#d69e66",
    shadow: "#7c4e29",
  },
  {
    id: "duck",
    namePt: "Pato",
    nameEn: "Duck",
    primary: "#f8fafc",
    secondary: "#e2e8f0",
    shadow: "#cbd5e1",
  },
  {
    id: "frog",
    namePt: "Sapo",
    nameEn: "Frog",
    primary: "#22c55e",
    secondary: "#86efac",
    shadow: "#15803d",
  },
  {
    id: "cat",
    namePt: "Gato",
    nameEn: "Cat",
    primary: "#1e293b",
    secondary: "#f8fafc",
    shadow: "#0f172a",
  },
  {
    id: "pig",
    namePt: "Porquinho",
    nameEn: "Pig",
    primary: "#f472b6",
    secondary: "#fbcfe8",
    shadow: "#db2777",
  },
  {
    id: "hamster",
    namePt: "Hamster",
    nameEn: "Hamster",
    primary: "#eab308",
    secondary: "#fef9c3",
    shadow: "#a16207",
  },
  {
    id: "penguin",
    namePt: "Pinguim",
    nameEn: "Penguin",
    primary: "#334155",
    secondary: "#cbd5e1",
    shadow: "#0f172a",
  },
  {
    id: "rabbit",
    namePt: "Coelho",
    nameEn: "Rabbit",
    primary: "#e2e8f0",
    secondary: "#ffffff",
    shadow: "#94a3b8",
  },
  {
    id: "ghost",
    namePt: "Fantasma",
    nameEn: "Ghost",
    primary: "#c4b5fd",
    secondary: "#ede9fe",
    shadow: "#7c3aed",
  },
  {
    id: "hedgehog",
    namePt: "Ouriço",
    nameEn: "Hedgehog",
    primary: "#92400e",
    secondary: "#fde68a",
    shadow: "#451a03",
  },
  {
    id: "mouse",
    namePt: "Ratinho",
    nameEn: "Mouse",
    primary: "#94a3b8",
    secondary: "#e2e8f0",
    shadow: "#475569",
  },
  {
    id: "robot",
    namePt: "Robô",
    nameEn: "Robot",
    primary: "#38bdf8",
    secondary: "#bae6fd",
    shadow: "#0369a1",
  },
  {
    id: "jacare",
    namePt: "Jacaré",
    nameEn: "Alligator",
    primary: "#22c55e",
    secondary: "#4ade80",
    shadow: "#15803d",
  },
  {
    id: "picapau",
    namePt: "Pica-pau",
    nameEn: "Woodpecker",
    primary: "#334155",
    secondary: "#64748b",
    shadow: "#0f172a",
  },
  {
    id: "periquito",
    namePt: "Periquito",
    nameEn: "Parakeet",
    primary: "#22c55e",
    secondary: "#86efac",
    shadow: "#15803d",
  },
  {
    id: "cachorro-caramelo",
    namePt: "Cachorro Caramelo",
    nameEn: "Caramel Dog",
    primary: "#d97706",
    secondary: "#f59e0b",
    shadow: "#92400e",
  },
  {
    id: "urso",
    namePt: "Urso",
    nameEn: "Bear",
    primary: "#92400e",
    secondary: "#b45309",
    shadow: "#451a03",
  },
  {
    id: "tigre",
    namePt: "Tigre",
    nameEn: "Tiger",
    primary: "#f97316",
    secondary: "#fb923c",
    shadow: "#c2410c",
  },
];

// 32x32 pixel canvas builder (scaled 2x -> 64x64) for crisp, unmistakable 16-bit anatomy
function createGrid32() {
  return Array.from({ length: 32 }, () => Array(32).fill("."));
}

function paintRect(g, x, y, w, h, ch) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (py >= 0 && py < 32 && px >= 0 && px < 32) g[py][px] = ch;
    }
  }
}

function paintEllipse(g, cx, cy, rx, ry, ch) {
  for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py++) {
    for (let px = Math.floor(cx - rx); px <= Math.ceil(cx + rx); px++) {
      const dx = (px - cx) / rx;
      const dy = (py - cy) / ry;
      if (
        dx * dx + dy * dy <= 1.0 &&
        py >= 0 &&
        py < 32 &&
        px >= 0 &&
        px < 32
      ) {
        g[py][px] = ch;
      }
    }
  }
}

function addOutline(g) {
  const copy = g.map((r) => [...r]);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (copy[y][x] !== ".") continue;
      const neighbors = [
        [y - 1, x],
        [y + 1, x],
        [y, x - 1],
        [y, x + 1],
      ];
      for (const [ny, nx] of neighbors) {
        if (ny >= 0 && ny < 32 && nx >= 0 && nx < 32 && copy[ny][nx] !== ".") {
          g[y][x] = "O";
          break;
        }
      }
    }
  }
}

function buildSpeciesGrid32(id, frameType, colIdx) {
  if (REDESIGNED_SPECIES_IDS.has(id)) {
    const mode =
      frameType === "runA" || frameType === "runB" ? "run" : frameType;
    return buildRedesignedSpeciesGrid32(id, mode, colIdx);
  }
  const g = createGrid32();
  const stride = frameType === "runA" ? 2 : frameType === "runB" ? -2 : 0;
  const bob =
    frameType === "victory"
      ? colIdx % 2 === 0
        ? -2
        : 0
      : frameType === "idle"
        ? colIdx % 2 === 0
          ? 0
          : 1
        : 0;

  if (id === "capybara") {
    // Chunky barrel body + iconic flat-topped boxy snout + chill half-lidded eye
    paintEllipse(g, 13, 20 + bob, 8, 5.5, "1");
    paintEllipse(g, 13, 18 + bob, 7, 3.5, "2");
    paintRect(g, 7, 23 + bob, 12, 2, "3");
    // Boxy capybara head
    paintRect(g, 17, 10 + bob, 9, 8, "1");
    paintRect(g, 18, 10 + bob, 7, 2, "2");
    paintRect(g, 24, 13 + bob, 3, 4, "3"); // dark nose
    g[8 + bob][18] = "O";
    g[9 + bob][18] = "3";
    g[9 + bob][19] = "1"; // small ear
    g[12 + bob][21] = "E";
    g[12 + bob][22] = "E"; // chill eyes
    // 4 short legs
    paintRect(g, 7 + stride, 25, 3, 4, "3");
    paintRect(g, 17 - stride, 25, 3, 4, "3");
  } else if (id === "duck") {
    // Plump white duck + orange flat bill + flapping wing + webbed orange feet
    paintEllipse(g, 14, 20 + bob, 7, 5, "1");
    paintEllipse(g, 14, 18 + bob, 5, 3, "2");
    paintEllipse(g, 19, 12 + bob, 4.5, 4.5, "1");
    paintEllipse(g, 18, 10 + bob, 3, 2.5, "2");
    paintRect(g, 23, 12 + bob, 5, 2, "B"); // iconic orange bill
    paintRect(g, 23, 14 + bob, 3, 1, "B");
    g[11 + bob][20] = "E";
    g[10 + bob][20] = "W";
    // Animated wing
    const wingY = frameType === "victory" || frameType === "runA" ? 16 : 19;
    paintEllipse(g, 13, wingY + bob, 4, 2.5, "3");
    // Orange legs & webbed feet
    paintRect(g, 12 + stride, 25, 2, 3, "B");
    paintRect(g, 11 + stride, 28, 4, 1, "B");
    paintRect(g, 16 - stride, 25, 2, 3, "B");
    paintRect(g, 15 - stride, 28, 4, 1, "B");
  } else if (id === "frog") {
    // Wide crouched amphibian + raised eyes on top + leaping hind legs
    const jumpY = frameType === "runA" ? -3 : frameType === "victory" ? -4 : 0;
    paintEllipse(g, 15, 21 + bob + jumpY, 8, 5, "1");
    paintEllipse(g, 16, 23 + bob + jumpY, 6, 2.5, "2"); // light belly
    // Raised frog eyes
    paintEllipse(g, 15, 14 + bob + jumpY, 2.5, 2.5, "1");
    paintEllipse(g, 20, 14 + bob + jumpY, 2.5, 2.5, "1");
    g[14 + bob + jumpY][15] = "W";
    g[14 + bob + jumpY][16] = "E";
    g[14 + bob + jumpY][20] = "W";
    g[14 + bob + jumpY][21] = "E";
    paintRect(g, 17, 19 + bob + jumpY, 5, 1, "3"); // wide smile
    // Hind leaping legs
    paintRect(g, 7 + stride, 23 + jumpY, 4, 4, "3");
    paintRect(g, 6 + stride, 27 + jumpY, 5, 2, "1");
    paintRect(g, 19 - stride, 24 + jumpY, 3, 4, "1");
  } else if (id === "cat") {
    // Sleek frajola cat: pointed ears, whiskers/pink nose, upright swaying tail
    paintEllipse(g, 14, 20 + bob, 6.5, 4.5, "1");
    paintEllipse(g, 15, 21 + bob, 4, 2.5, "2"); // white chest/belly patch
    paintEllipse(g, 20, 13 + bob, 4.5, 4, "1");
    paintRect(g, 19, 14 + bob, 5, 3, "2"); // white muzzle
    // Pointy cat ears
    g[8 + bob][17] = "1";
    g[9 + bob][17] = "1";
    g[9 + bob][18] = "P";
    g[8 + bob][22] = "1";
    g[9 + bob][22] = "1";
    g[9 + bob][21] = "P";
    g[12 + bob][21] = "E";
    g[12 + bob][22] = "W";
    g[14 + bob][24] = "P"; // pink nose
    // Curled upright tail (sways with frame)
    const tailX = colIdx % 2 === 0 ? 7 : 6;
    paintRect(g, tailX, 12 + bob, 2, 7, "1");
    paintRect(g, tailX - 1, 11 + bob, 2, 2, "2"); // white tail tip!
    paintRect(g, 10 + stride, 24, 2, 5, "2");
    paintRect(g, 17 - stride, 24, 2, 5, "2");
  } else if (id === "pig") {
    // Plump pink pig + flat snout + floppy ears + curly tail
    paintEllipse(g, 14, 20 + bob, 7.5, 5.5, "1");
    paintEllipse(g, 14, 18 + bob, 5, 3, "2");
    paintEllipse(g, 20, 15 + bob, 4.5, 4, "1");
    paintRect(g, 24, 15 + bob, 3, 3, "2"); // flat snout
    g[16 + bob][26] = "3"; // nostril
    g[11 + bob][18] = "3";
    g[12 + bob][18] = "3"; // ear
    g[13 + bob][21] = "E";
    paintRect(g, 5, 17 + bob, 2, 2, "3"); // curly tail
    paintRect(g, 10 + stride, 25, 2, 4, "3");
    paintRect(g, 17 - stride, 25, 2, 4, "3");
  } else if (id === "hamster") {
    // Round chubby cheeks + compact body
    paintEllipse(g, 15, 19 + bob, 7, 6.5, "1");
    paintEllipse(g, 16, 21 + bob, 4.5, 4, "2");
    paintEllipse(g, 20, 17 + bob, 3, 2.5, "P"); // rosy chubby cheek
    g[12 + bob][13] = "3";
    g[12 + bob][18] = "3"; // tiny round ears
    g[15 + bob][19] = "E";
    g[15 + bob][22] = "E";
    g[17 + bob][21] = "P";
    paintRect(g, 11 + stride, 25, 2, 3, "P");
    paintRect(g, 17 - stride, 25, 2, 3, "P");
  } else if (id === "penguin") {
    // Upright tuxedo penguin + white belly + orange beak + flippers
    paintEllipse(g, 15, 18 + bob, 6, 8, "1");
    paintEllipse(g, 16, 19 + bob, 4, 6, "W"); // crisp white tuxedo belly
    paintEllipse(g, 16, 11 + bob, 4.5, 4, "1");
    paintRect(g, 20, 11 + bob, 4, 2, "B"); // orange beak
    g[10 + bob][18] = "E";
    g[10 + bob][17] = "W";
    const flipY = frameType === "victory" ? 13 : 17;
    paintRect(g, 11, flipY + bob, 3, 5, "3");
    paintRect(g, 12 + stride, 26, 3, 2, "B");
    paintRect(g, 16 - stride, 26, 3, 2, "B");
  } else if (id === "rabbit") {
    // Tall upright ears + fluffy cotton tail + hopping legs
    const hopY = frameType === "runA" ? -3 : 0;
    paintEllipse(g, 14, 21 + bob + hopY, 6, 4.5, "1");
    paintEllipse(g, 19, 15 + bob + hopY, 4, 3.8, "1");
    // Tall rabbit ears
    paintRect(g, 16, 5 + bob + hopY, 2, 7, "1");
    paintRect(g, 17, 6 + bob + hopY, 1, 5, "P");
    paintRect(g, 19, 5 + bob + hopY, 2, 7, "1");
    paintRect(g, 20, 6 + bob + hopY, 1, 5, "P");
    g[14 + bob + hopY][21] = "E";
    g[15 + bob + hopY][23] = "P";
    paintEllipse(g, 7, 20 + bob + hopY, 2, 2, "W"); // cotton tail
    paintRect(g, 10 + stride, 25 + hopY, 3, 3, "2");
    paintRect(g, 16 - stride, 25 + hopY, 3, 3, "2");
  } else if (id === "ghost") {
    // Floating ghost with expressive eyes & wavy bottom hem
    const floatY = Math.round(Math.sin(colIdx * 0.9) * 2);
    paintEllipse(g, 15, 16 + floatY, 7, 8, "1");
    paintEllipse(g, 15, 14 + floatY, 5, 5, "2");
    paintRect(g, 8, 17 + floatY, 14, 7, "1");
    // Wavy hem
    for (let x = 8; x <= 21; x += 3) {
      const wave = (x + colIdx) % 2 === 0 ? 1 : 0;
      paintRect(g, x, 24 + floatY + wave, 2, 2, "3");
    }
    paintRect(g, 14, 14 + floatY, 2, 3, "E");
    paintRect(g, 18, 14 + floatY, 2, 3, "E");
    g[18 + floatY][16] = "P";
    g[18 + floatY][17] = "P";
  } else if (id === "hedgehog") {
    // Spiky dorsal quills + cute pointed snout
    paintEllipse(g, 14, 20 + bob, 7.5, 5.5, "3");
    // Quills
    for (let q = 0; q < 4; q++) {
      g[13 + bob + q * 2][7 + q] = "3";
      g[12 + bob + q * 2][8 + q] = "1";
    }
    paintEllipse(g, 18, 19 + bob, 5, 4, "2"); // cream face
    g[18 + bob][21] = "E";
    g[19 + bob][24] = "O"; // cute dark nose
    paintRect(g, 11 + stride, 25, 2, 3, "3");
    paintRect(g, 17 - stride, 25, 2, 3, "3");
  } else if (id === "mouse") {
    // Huge round ears + pointed snout + long thin curving tail
    paintEllipse(g, 15, 21 + bob, 6, 4.5, "1");
    paintEllipse(g, 20, 17 + bob, 4.5, 3.5, "1");
    paintEllipse(g, 16, 11 + bob, 3, 3, "1"); // huge round ear
    paintEllipse(g, 16, 11 + bob, 1.5, 1.5, "P");
    paintEllipse(g, 20, 11 + bob, 3, 3, "1");
    paintEllipse(g, 20, 11 + bob, 1.5, 1.5, "P");
    g[16 + bob][22] = "E";
    g[17 + bob][25] = "P"; // pink nose
    // Long pink tail
    paintRect(g, 4, 21 + bob, 5, 1, "P");
    paintRect(g, 3, 19 + bob, 2, 2, "P");
    paintRect(g, 11 + stride, 25, 2, 3, "P");
    paintRect(g, 17 - stride, 25, 2, 3, "P");
  } else if (id === "robot") {
    // Boxy metallic chassis + antenna + glowing cyan visor + mechanical legs
    paintRect(g, 10, 16 + bob, 11, 9, "1");
    paintRect(g, 11, 17 + bob, 9, 2, "2");
    paintRect(g, 11, 23 + bob, 9, 2, "3");
    // Head & glowing visor
    paintRect(g, 12, 8 + bob, 9, 7, "1");
    paintRect(g, 15, 10 + bob, 6, 2, "G"); // glowing cyan visor!
    // Antenna
    paintRect(g, 15, 4 + bob, 1, 4, "3");
    paintRect(g, 14, 3 + bob, 3, 2, colIdx % 2 === 0 ? "B" : "G");
    paintRect(g, 11 + stride, 25, 3, 4, "3");
    paintRect(g, 17 - stride, 25, 3, 4, "3");
  } else if (id === "jacare") {
    // Long snout + scaly body + short legs + long tail
    paintRect(g, 6, 21 + bob, 4, 4, "1"); // tail
    paintRect(g, 7, 20 + bob, 3, 1, "3"); // tail ridge
    paintEllipse(g, 14, 21 + bob, 8, 5, "1"); // body
    paintRect(g, 20, 19 + bob, 9, 4, "1"); // long snout
    paintRect(g, 24, 19 + bob, 5, 1, "3"); // snout ridge
    g[20 + bob][26] = "E"; // eye
    g[21 + bob][27] = "3"; // nostril
    g[16 + bob][21] = "E";
    g[16 + bob][22] = "E";
    paintRect(g, 10 + stride, 25, 2, 4, "3");
    paintRect(g, 17 - stride, 25, 2, 4, "3");
  } else if (id === "picapau") {
    // Woodpecker: red crest, beak, upright stance
    paintEllipse(g, 15, 20 + bob, 7, 5, "1");
    paintEllipse(g, 16, 21 + bob, 4, 3, "2"); // belly
    paintEllipse(g, 21, 12 + bob, 3.5, 3.5, "1"); // head
    paintRect(g, 24, 13 + bob, 3, 1, "3"); // beak
    g[10 + bob][21] = "1";
    g[10 + bob][22] = "1"; // crest base
    g[11 + bob][20] = "3";
    g[12 + bob][20] = "P"; // crest tip
    g[14 + bob][19] = "E";
    g[14 + bob][20] = "W";
    paintRect(g, 11 + stride, 25, 2, 3, "3");
    paintRect(g, 17 - stride, 25, 2, 3, "3");
  } else if (id === "periquito") {
    // Parakeet: small colorful bird + long tail feathers + beak
    paintEllipse(g, 14, 19 + bob, 6, 4.5, "1");
    paintEllipse(g, 15, 20 + bob, 3.5, 3, "2"); // belly
    paintEllipse(g, 20, 13 + bob, 3.5, 3, "1"); // head
    paintRect(g, 23, 13 + bob, 2, 1, "3"); // beak
    paintRect(g, 7, 20 + bob, 3, 5, "3"); // long tail
    g[11 + bob][14] = "E";
    g[11 + bob][15] = "W";
    paintRect(g, 10 + stride, 25, 2, 3, "3");
    paintRect(g, 17 - stride, 25, 2, 3, "3");
  } else if (id === "cachorro caramelo") {
    // Caramel dog: floppy ears, curled tail, happy snout
    paintEllipse(g, 14, 21 + bob, 7, 5.5, "1");
    paintEllipse(g, 15, 22 + bob, 4, 3.5, "2"); // chest
    paintEllipse(g, 21, 14 + bob, 4, 3.5, "1"); // head
    paintRect(g, 24, 16 + bob, 2, 1, "3"); // nose
    g[12 + bob][17] = "E";
    g[12 + bob][18] = "E"; // floppy ears
    g[11 + bob][16] = "P";
    g[15 + bob][16] = "P"; // ear tips
    paintEllipse(g, 21, 18 + bob, 1.5, 1, "P"); // tongue
    g[6 + bob][21] = "P";
    g[6 + bob][22] = "P";
    g[6 + bob][23] = "P"; // tail
    paintRect(g, 10 + stride, 25, 2, 3, "3");
    paintRect(g, 17 - stride, 25, 2, 3, "3");
  } else if (id === "urso") {
    // Bear: round body, round ears, small snout, big paws
    paintEllipse(g, 15, 21 + bob, 7, 6, "1");
    paintEllipse(g, 15, 22 + bob, 4.5, 4, "2"); // belly
    g[10 + bob][13] = "1";
    g[11 + bob][12] = "1";
    g[12 + bob][13] = "1"; // left ear
    g[19 + bob][13] = "1";
    g[19 + bob][14] = "1";
    g[20 + bob][13] = "1"; // right ear
    g[14 + bob][21] = "E";
    g[14 + bob][22] = "E"; // eyes
    g[15 + bob][24] = "P"; // nose
    paintRect(g, 10 + stride, 25, 3, 3, "3"); // left paw
    paintRect(g, 16 - stride, 25, 3, 3, "3"); // right paw
  } else if (id === "tigre") {
    // Tiger: striped body, pointed ears, long tail
    paintEllipse(g, 15, 21 + bob, 7, 5, "1");
    paintEllipse(g, 16, 22 + bob, 4, 3, "2"); // belly
    g[10 + bob][17] = "1";
    g[11 + bob][16] = "1"; // left ear
    g[19 + bob][17] = "1";
    g[20 + bob][16] = "1"; // right ear
    g[14 + bob][21] = "E";
    g[14 + bob][22] = "E"; // eyes
    g[15 + bob][24] = "3"; // nose
    paintRect(g, 25, 20 + bob, 4, 1, "3"); // tail stripe
    paintRect(g, 10 + stride, 25, 2, 3, "3");
    paintRect(g, 17 - stride, 25, 2, 3, "3");
  }

  addOutline(g);
  return g;
}

function drawGrid32ToSheet(
  sheetRgba,
  sheetW,
  frameCol,
  frameRow,
  grid,
  speciesColors,
) {
  const frameSize = 64;
  const scale = 2; // 32x32 * 2 = 64x64
  const ox = frameCol * frameSize;
  const oy = frameRow * frameSize;

  const paletteLookup = {
    ...STATIC_COLORS,
    1: speciesColors.primary,
    2: speciesColors.secondary,
    3: speciesColors.shadow,
  };

  for (let py = 0; py < 32; py++) {
    for (let px = 0; px < 32; px++) {
      const ch = grid[py][px];
      const color = paletteLookup[ch] ?? STATIC_COLORS["."];
      if (color[3] === 0) continue;

      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const tx = ox + px * scale + sx;
          const ty = oy + py * scale + sy;
          const idx = (ty * sheetW + tx) * 4;
          sheetRgba[idx] = color[0];
          sheetRgba[idx + 1] = color[1];
          sheetRgba[idx + 2] = color[2];
          sheetRgba[idx + 3] = color[3];
        }
      }
    }
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outRoot = path.resolve(
  __dirname,
  "..",
  "apps",
  "web",
  "public",
  "assets",
  "mascot-racer",
);

fs.mkdirSync(path.join(outRoot, "licenses"), { recursive: true });
fs.mkdirSync(path.join(outRoot, "tracks"), { recursive: true });
fs.mkdirSync(path.join(outRoot, "environments"), { recursive: true });

for (const spec of SPECIES_SPECS) {
  const dir = path.join(outRoot, "mascots", spec.id);
  fs.mkdirSync(dir, { recursive: true });

  const speciesColors = {
    primary: hexToRgba(spec.primary),
    secondary: hexToRgba(spec.secondary),
    shadow: hexToRgba(spec.shadow),
  };

  const cols = 8;
  const rows = 4;
  const frameSize = 64;
  const sheetW = cols * frameSize;
  const sheetH = rows * frameSize;
  const sheet = Buffer.alloc(sheetW * sheetH * 4);

  // Row 0: Idle (4 frames)
  for (let c = 0; c < 4; c++) {
    drawGrid32ToSheet(
      sheet,
      sheetW,
      c,
      0,
      buildSpeciesGrid32(spec.id, "idle", c),
      speciesColors,
    );
  }
  // Row 1: Run (8 frames)
  for (let c = 0; c < 8; c++) {
    drawGrid32ToSheet(
      sheet,
      sheetW,
      c,
      1,
      buildSpeciesGrid32(spec.id, c % 2 === 0 ? "runA" : "runB", c),
      speciesColors,
    );
  }
  // Row 2: Sprint (6 frames)
  for (let c = 0; c < 6; c++) {
    drawGrid32ToSheet(
      sheet,
      sheetW,
      c,
      2,
      buildSpeciesGrid32(
        spec.id,
        REDESIGNED_SPECIES_IDS.has(spec.id)
          ? "sprint"
          : c % 2 === 0
            ? "runA"
            : "runB",
        c,
      ),
      speciesColors,
    );
  }
  // Row 3: Victory (8 frames)
  for (let c = 0; c < 8; c++) {
    drawGrid32ToSheet(
      sheet,
      sheetW,
      c,
      3,
      buildSpeciesGrid32(spec.id, "victory", c),
      speciesColors,
    );
  }

  fs.writeFileSync(
    path.join(dir, "spritesheet.png"),
    encodePng(sheetW, sheetH, sheet),
  );

  const preview = Buffer.alloc(frameSize * frameSize * 4);
  drawGrid32ToSheet(
    preview,
    frameSize,
    0,
    0,
    buildSpeciesGrid32(spec.id, "idle", 0),
    speciesColors,
  );
  fs.writeFileSync(
    path.join(dir, "preview.png"),
    encodePng(frameSize, frameSize, preview),
  );

  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify(
      {
        id: spec.id,
        name: { "pt-BR": spec.namePt, en: spec.nameEn },
        species: spec.id,
        frameWidth: 64,
        frameHeight: 64,
        columns: 8,
        rows: 4,
        anchor: [0.5, 0],
        scale: 1,
        defaultColors: {
          primary: spec.primary,
          secondary: spec.secondary,
          shadow: spec.shadow,
        },
        version: "3.3.0",
        license: "MIT",
        author: "MeetStack Pixel Art Pipeline",
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, "animations.json"),
    JSON.stringify(
      {
        idle: { row: 0, frames: 4, fps: 4, loop: true },
        ready: { row: 0, frames: 4, fps: 6, loop: true },
        run: { row: 1, frames: 8, fps: 12, loop: true },
        sprint: { row: 2, frames: 6, fps: 16, loop: true },
        victory: { row: 3, frames: 8, fps: 10, loop: true },
      },
      null,
      2,
    ),
  );
}

// Generate 64x64 Pixel-Art Environment Billboards (replacing primitive cones/cylinders!)
function generatePropPng(filename, drawFn) {
  const g = createGrid32();
  drawFn(g);
  addOutline(g);
  const colors = {
    ...STATIC_COLORS,
    T: hexToRgba("#78350f"), // Trunk brown
    t: hexToRgba("#92400e"), // Light trunk
    L: hexToRgba("#15803d"), // Dark leaf green
    l: hexToRgba("#22c55e"), // Mid leaf green
    H: hexToRgba("#4ade80"), // Highlight leaf green
    Y: hexToRgba("#eab308"), // Ipê gold
    y: hexToRgba("#fef08a"), // Ipê bright yellow
    M: hexToRgba("#ec4899"), // Enchanted mushroom cap
    m: hexToRgba("#fbcfe8"), // Mushroom spots
    C: hexToRgba("#334155"), // Cyber tower slate
    c: hexToRgba("#1e293b"), // Cyber dark
    R: hexToRgba("#ef4444"), // Festival tent red
  };
  const buf = Buffer.alloc(64 * 64 * 4);
  for (let py = 0; py < 32; py++) {
    for (let px = 0; px < 32; px++) {
      const col = colors[g[py][px]];
      if (!col || col[3] === 0) continue;
      for (let sy = 0; sy < 2; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const idx = ((py * 2 + sy) * 64 + (px * 2 + sx)) * 4;
          buf[idx] = col[0];
          buf[idx + 1] = col[1];
          buf[idx + 2] = col[2];
          buf[idx + 3] = 255;
        }
      }
    }
  }
  fs.writeFileSync(
    path.join(outRoot, "environments", filename),
    encodePng(64, 64, buf),
  );
}

generatePropPng("tree-oak.png", (g) => {
  paintRect(g, 14, 20, 4, 10, "T");
  paintRect(g, 15, 20, 1, 9, "t");
  paintEllipse(g, 16, 13, 9, 8, "L");
  paintEllipse(g, 15, 11, 7, 6, "l");
  paintEllipse(g, 14, 9, 4, 3, "H");
});

generatePropPng("tree-ipe.png", (g) => {
  paintRect(g, 14, 20, 4, 10, "T");
  paintEllipse(g, 16, 13, 9, 7, "Y");
  paintEllipse(g, 15, 11, 7, 5, "y");
  paintEllipse(g, 19, 14, 4, 3, "B");
});

generatePropPng("tree-palm.png", (g) => {
  for (let i = 0; i < 14; i++) {
    paintRect(g, 15 - Math.floor(i / 4), 16 + i, 3, 2, i % 2 === 0 ? "T" : "t");
  }
  paintEllipse(g, 10, 13, 6, 2, "l");
  paintEllipse(g, 20, 13, 6, 2, "l");
  paintEllipse(g, 15, 10, 5, 3, "H");
  paintEllipse(g, 12, 15, 4, 2, "L");
  paintEllipse(g, 19, 15, 4, 2, "L");
});

generatePropPng("mushroom-glow.png", (g) => {
  paintRect(g, 13, 18, 6, 11, "W");
  paintEllipse(g, 16, 14, 9, 6, "M");
  paintEllipse(g, 14, 12, 2, 2, "m");
  paintEllipse(g, 20, 13, 2, 1.5, "m");
  paintEllipse(g, 16, 10, 1.5, 1.5, "m");
});

generatePropPng("tower-cyber.png", (g) => {
  paintRect(g, 10, 8, 12, 22, "c");
  paintRect(g, 11, 9, 10, 20, "C");
  for (let y = 11; y < 27; y += 3) {
    paintRect(g, 13, y, 2, 1, "G");
    paintRect(g, 17, y, 2, 1, "M");
  }
  paintRect(g, 15, 3, 2, 5, "G");
});

generatePropPng("stall-festival.png", (g) => {
  paintRect(g, 7, 16, 18, 13, "W");
  paintRect(g, 6, 10, 20, 6, "R");
  for (let x = 8; x < 24; x += 4) {
    paintRect(g, x, 10, 2, 6, "W");
  }
  paintRect(g, 9, 20, 14, 9, "T");
});

// Contact Sheet (18 species x 6 palettes)
const PALETTE_SWAPS = [
  { id: "original", primary: null, secondary: null, shadow: null },
  { id: "mint", primary: "#34d399", secondary: "#a7f3d0", shadow: "#059669" },
  { id: "blue", primary: "#38bdf8", secondary: "#bae6fd", shadow: "#0369a1" },
  { id: "pink", primary: "#f472b6", secondary: "#fbcfe8", shadow: "#be185d" },
  { id: "purple", primary: "#a78bfa", secondary: "#ddd6fe", shadow: "#6d28d9" },
  { id: "gold", primary: "#facc15", secondary: "#fef08a", shadow: "#b45309" },
];

{
  const cell = 64;
  const csW = PALETTE_SWAPS.length * cell;
  const csH = SPECIES_SPECS.length * cell;
  const csBuf = Buffer.alloc(csW * csH * 4);
  const bg = hexToRgba("#0f172a");
  for (let i = 0; i < csW * csH; i++) {
    csBuf[i * 4] = bg[0];
    csBuf[i * 4 + 1] = bg[1];
    csBuf[i * 4 + 2] = bg[2];
    csBuf[i * 4 + 3] = 255;
  }
  SPECIES_SPECS.forEach((spec, r) => {
    PALETTE_SWAPS.forEach((pal, c) => {
      const colors = {
        primary: hexToRgba(pal.primary ?? spec.primary),
        secondary: hexToRgba(pal.secondary ?? spec.secondary),
        shadow: hexToRgba(pal.shadow ?? spec.shadow),
      };
      drawGrid32ToSheet(
        csBuf,
        csW,
        c,
        r,
        buildSpeciesGrid32(spec.id, "idle", 0),
        colors,
      );
    });
  });
  fs.writeFileSync(
    path.join(outRoot, "contact-sheet.png"),
    encodePng(csW, csH, csBuf),
  );
}

// Rich 160x96 Scenario Thumbnails matching the Living Pixel World stage
const TRACK_THUMBS = [
  {
    id: "countryside",
    sky: "#87ceeb",
    grass: "#4ade80",
    dirt: "#c28b52",
    stripe: "#b47d44",
    fence: "#e7e5e4",
    accent: "#f59e0b",
    stand: "#92400e",
    prop: "#16a34a",
  },
  {
    id: "enchanted-forest",
    sky: "#1e1b4b",
    grass: "#15803d",
    dirt: "#6b4f3a",
    stripe: "#5c4230",
    fence: "#78350f",
    accent: "#34d399",
    stand: "#312e81",
    prop: "#ec4899",
  },
  {
    id: "community-festival",
    sky: "#38bdf8",
    grass: "#22c55e",
    dirt: "#d97706",
    stripe: "#b45309",
    fence: "#f8fafc",
    accent: "#ec4899",
    stand: "#1e293b",
    prop: "#ef4444",
  },
  {
    id: "cyber-city",
    sky: "#090d1f",
    grass: "#1e1b4b",
    dirt: "#1e293b",
    stripe: "#0f172a",
    fence: "#a855f7",
    accent: "#22d3ee",
    stand: "#111827",
    prop: "#22d3ee",
  },
  {
    id: "beach",
    sky: "#0ea5e9",
    grass: "#38bdf8",
    dirt: "#fde68a",
    stripe: "#fcd34d",
    fence: "#fef3c7",
    accent: "#f97316",
    stand: "#0369a1",
    prop: "#16a34a",
  },
  {
    id: "cerrado",
    sky: "#fb923c",
    grass: "#65a30d",
    dirt: "#b45309",
    stripe: "#92400e",
    fence: "#78350f",
    accent: "#facc15",
    stand: "#451a03",
    prop: "#facc15",
  },
];

for (const tr of TRACK_THUMBS) {
  const tw = 160;
  const th = 96;
  const buf = Buffer.alloc(tw * th * 4);
  const fillRect = (rx, ry, rw, rh, hex) => {
    const rgba = hexToRgba(hex);
    for (let y = ry; y < Math.min(th, ry + rh); y++) {
      for (let x = rx; x < Math.min(tw, rx + rw); x++) {
        const idx = (y * tw + x) * 4;
        buf[idx] = rgba[0];
        buf[idx + 1] = rgba[1];
        buf[idx + 2] = rgba[2];
        buf[idx + 3] = 255;
      }
    }
  };
  fillRect(0, 0, tw, 24, tr.sky);
  fillRect(0, 24, tw, 16, tr.grass);
  fillRect(0, 40, tw, 44, tr.dirt);
  fillRect(0, 54, tw, 14, tr.stripe);
  fillRect(0, 84, tw, 12, tr.grass);
  // Grandstand + spectator dots
  fillRect(48, 16, 68, 16, tr.stand);
  fillRect(48, 13, 68, 4, tr.accent);
  const specColors = ["#f43f5e", "#38bdf8", "#facc15", "#a78bfa", "#34d399"];
  for (let i = 0; i < 10; i++) {
    fillRect(
      52 + i * 6,
      20 + (i % 2) * 4,
      3,
      3,
      specColors[i % specColors.length],
    );
  }
  // Pixel-art trees/props on left & right of grandstand
  for (const px of [12, 28, 128, 144]) {
    fillRect(px + 3, 22, 2, 8, "#78350f");
    fillRect(px, 14, 8, 9, tr.prop);
  }
  // Fences & lanes
  fillRect(0, 38, tw, 3, tr.fence);
  fillRect(0, 82, tw, 3, tr.fence);
  fillRect(16, 42, 2, 38, "#ffffff");
  for (let y = 42; y < 82; y += 4) {
    fillRect(136, y, 4, 2, "#ffffff");
    fillRect(140, y + 2, 4, 2, "#0f172a");
  }
  fillRect(132, 30, 14, 8, tr.accent);
  fs.writeFileSync(
    path.join(outRoot, "tracks", `${tr.id}.png`),
    encodePng(tw, th, buf),
  );
}

fs.writeFileSync(
  path.join(outRoot, "licenses", "ASSETS_LICENSE.md"),
  "# Mascot Racer 3.2 Living Pixel World Assets\n\nAll 18 mascot spritesheets (`capybara`, `duck`, `frog`, `cat`, `pig`, `hamster`, `penguin`, `rabbit`, `ghost`, `hedgehog`, `mouse`, `robot`, `jacare`, `picapau`, `periquito`, `cachorro caramelo`, `urso`, `tigre`), 6 environment billboards (`tree-oak`, `tree-ipe`, `tree-palm`, `mushroom-glow`, `tower-cyber`, `stall-festival`), `contact-sheet.png`, and 6 track thumbnails were procedurally generated originally for MeetStack under the MIT License.\n",
);

console.log(
  `Generated ${SPECIES_SPECS.length} 32x32->64x64 mascot spritesheets, 6 environment billboards, contact-sheet.png, and ${TRACK_THUMBS.length} track thumbnails at ${outRoot}`,
);
