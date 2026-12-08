// Hand-crafted 32x32 -> 64x64 16-bit Pixel Art redesign for the 6 Mascot Racer species:
// jacare, picapau, periquito, cachorro-caramelo, urso, tigre.
// Uses ASCII sprite stamps + per-frame limb/wing/tail/trophy animation layers
// so every species has unmistakable anatomy, proportions, and victory trophy animation.

export const REDESIGNED_SPECIES_IDS = new Set([
  "jacare",
  "picapau",
  "periquito",
  "cachorro-caramelo",
  "urso",
  "tigre",
]);

function createGrid() {
  return Array.from({ length: 32 }, () => Array(32).fill("."));
}

function stampRows(g, ox, oy, rows) {
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === "." || ch === " ") continue;
      const py = oy + r;
      const px = ox + c;
      if (py >= 0 && py < 32 && px >= 0 && px < 32) {
        g[py][px] = ch;
      }
    }
  }
}

function setPx(g, x, y, ch) {
  if (x >= 0 && x < 32 && y >= 0 && y < 32) {
    g[y][x] = ch;
  }
}

function addCrispOutline(g) {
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

// Golden trophy cup (6x6) + sparkle accents
const TROPHY_CUP = [
  "tTTTTt",
  ".tTTD.",
  "..TD..",
  "..DD..",
  ".DDDD.",
];

function drawTrophy(g, x, y, sparkle = false) {
  stampRows(g, x, y, TROPHY_CUP);
  // Handles
  setPx(g, x - 1, y + 1, "T");
  setPx(g, x + 6, y + 1, "D");
  if (sparkle) {
    setPx(g, x - 2, y - 1, "t");
    setPx(g, x + 7, y - 1, "t");
    setPx(g, x + 2, y - 2, "W");
  }
}

function buildJacare(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const bob =
    frameType === "idle"
      ? colIdx % 2 === 1
        ? 1
        : 0
      : isRun
        ? colIdx % 2 === 0
          ? 0
          : -1
        : isVictory
          ? colIdx === 1 || colIdx === 5 || colIdx === 7
            ? -1
            : 0
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Tail (sways up/down during run & victory)
  const tailLift = isRun ? (colIdx % 4 < 2 ? -1 : 0) : isVictory && colIdx % 2 === 1 ? -1 : 0;
  stampRows(g, 2 + lean, 19 + bob + tailLift, [
    "...S.S..",
    "..1111..",
    "3311121.",
    ".331111.",
  ]);

  // Body & raised eyes + long rounded snout with nostrils & teeth
  stampRows(g, 8 + lean, 12 + bob, [
    "........W.W.........", // raised eye ridges
    "........E.E.........",
    ".......22222........", // head top
    "....S.11111111111K..", // dorsal scale + long rounded snout + nostril
    "..S1111111111111111.",
    ".11122111111W1W111..", // cute visible teeth
    "11111111111111111...",
    ".31CCCCCCCCCCCC3....", // light cream belly
    "..33CCCCCCCCCC33....",
  ]);
  if (blink) {
    setPx(g, 16 + lean, 13 + bob, "2");
    setPx(g, 18 + lean, 13 + bob, "2");
  }

  // 4 short legs with alternating crawl cycle
  const legPhase = isRun ? colIdx % 4 : 0;
  const fOffset = legPhase === 0 ? 1 : legPhase === 2 ? -1 : 0;
  const bOffset = legPhase === 1 ? 1 : legPhase === 3 ? -1 : 0;

  if (isVictory && colIdx >= 2) {
    // Raised front paws holding & lifting the trophy!
    const liftY = colIdx >= 4 ? -3 : -1;
    stampRows(g, 10, 21 + bob, ["33....33", "33....33", "11....11"]);
    // Front arms raised toward trophy
    setPx(g, 22, 18 + bob + liftY, "1");
    setPx(g, 23, 17 + bob + liftY, "2");
    drawTrophy(g, 22, 11 + bob + liftY, colIdx >= 5);
  } else {
    // Back leg + front leg
    stampRows(g, 10 + lean + bOffset, 21 + bob, ["33", "33", "11"]);
    stampRows(g, 19 + lean + fOffset, 21 + bob, ["33", "33", "11"]);
  }

  addCrispOutline(g);
  return g;
}

function buildPicapau(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const hop =
    isRun
      ? colIdx % 2 === 1
        ? -2
        : 0
      : isVictory
        ? colIdx % 2 === 1
          ? -2
          : 0
        : frameType === "idle" && colIdx % 2 === 1
          ? 1
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Iconic bright red crest + sleek black/slate head + white cheek + long orange beak
  stampRows(g, 12 + lean, 6 + hop, [
    ".RRR....", // spiky red crest
    "RRRRR...",
    ".R1111..",
    ".11W11BBBBB", // white cheek + elongated beak
    ".11E11BBB..",
    "..1WW11....", // white throat/chest
  ]);
  if (blink) {
    setPx(g, 15 + lean, 10 + hop, "1");
  }

  // Compact body + white chest + characteristic forked tail
  stampRows(g, 7 + lean, 12 + hop, [
    ".....111WW11.",
    "....1111WWW11",
    "..311111WWW1.",
    "333111111WW..",
    ".33.311111...",
    ".....3333....",
  ]);

  // Animated wing (flaps during run, sprint & victory)
  const wingUp = (isRun || isVictory) && colIdx % 2 === 1;
  if (wingUp) {
    stampRows(g, 11 + lean, 11 + hop, ["2222.", "1221."]);
  } else {
    stampRows(g, 11 + lean, 14 + hop, ["2221.", "3221."]);
  }

  // Small agile feet
  const stride = isRun ? (colIdx % 4 < 2 ? 1 : -1) : 0;
  stampRows(g, 13 + lean + stride, 18 + hop, ["B.", "BB"]);
  stampRows(g, 16 + lean - stride, 18 + hop, ["B.", "BB"]);

  if (isVictory && colIdx >= 2) {
    const liftY = colIdx >= 4 ? -3 : -1;
    // Wing raised holding trophy
    setPx(g, 20, 14 + hop + liftY, "2");
    setPx(g, 21, 13 + hop + liftY, "1");
    drawTrophy(g, 21, 7 + hop + liftY, colIdx >= 5);
  }

  addCrispOutline(g);
  return g;
}

function buildPeriquito(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const hop =
    isRun
      ? colIdx % 2 === 1
        ? -2
        : 0
      : isVictory
        ? colIdx % 2 === 1
          ? -2
          : 0
        : frameType === "idle" && colIdx % 2 === 1
          ? 1
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Yellow budgie head + cute curved beak + cheek blush
  stampRows(g, 14 + lean, 8 + hop, [
    ".YYYY..",
    "YYYYYY.",
    "YYYEWYB", // eye + small curved beak
    "YYPYYBB", // pink cheek spot
    ".YYYY..",
  ]);
  if (blink) {
    setPx(g, 17 + lean, 10 + hop, "Y");
  }

  // Vibrant natural green body + scalloped dark wing markings + long tail
  const tailBob = isRun && colIdx % 2 === 1 ? -1 : 0;
  stampRows(g, 5 + lean, 13 + hop, [
    "........111222.",
    ".......11112222",
    "....1111K11222.", // wing markings
    "..SS111K1K1122.",
    "SS33..311111...",
    ".......3333....",
  ]);
  if (tailBob !== 0) {
    setPx(g, 4 + lean, 16 + hop + tailBob, "S");
    setPx(g, 5 + lean, 16 + hop + tailBob, "S");
  }

  // Flapping wing during run/victory
  if ((isRun || isVictory) && colIdx % 2 === 1) {
    stampRows(g, 11 + lean, 12 + hop, ["2K21", "1K1."]);
  }

  // Little feet
  const stride = isRun ? (colIdx % 4 < 2 ? 1 : -1) : 0;
  stampRows(g, 13 + lean + stride, 19 + hop, ["B.", "BB"]);
  stampRows(g, 16 + lean - stride, 19 + hop, ["B.", "BB"]);

  if (isVictory && colIdx >= 2) {
    const liftY = colIdx >= 4 ? -3 : -1;
    setPx(g, 20, 14 + hop + liftY, "2");
    drawTrophy(g, 21, 8 + hop + liftY, colIdx >= 5);
  }

  addCrispOutline(g);
  return g;
}

function buildCachorroCaramelo(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const bob =
    isRun
      ? colIdx % 2 === 1
        ? -1
        : 0
      : isVictory
        ? colIdx % 2 === 1
          ? -1
          : 0
        : frameType === "idle" && colIdx % 2 === 1
          ? 1
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Big perky corgi ears (bounce slightly on run/victory)
  const earDip = isRun && colIdx % 2 === 1 ? 1 : 0;
  stampRows(g, 15 + lean, 6 + bob + earDip, [
    "11..11",
    "1P..1P",
    "11..11",
  ]);

  // Expressive corgi head + white blaze + defined muzzle + dark nose + happy pink tongue
  stampRows(g, 14 + lean, 9 + bob, [
    "11122111..",
    "112W2211..",
    "111E1W211.",
    "11111WWWWK", // white muzzle + dark nose
    ".1111WWWP.", // happy pink tongue
  ]);
  if (blink) {
    setPx(g, 17 + lean, 11 + bob, "1");
  }

  // Elongated caramel corgi body + fluffy white chest ruff + wagging tail
  const wag = colIdx % 2 === 0 ? -1 : 0;
  stampRows(g, 6 + lean, 14 + bob, [
    "........11111WW..",
    ".2W....112221WWW.", // wagging tail tip + caramel back + white chest
    "111...1111111WWW.",
    ".311111111111WW..",
    "...33111111113...",
    "....33CCCCCC33...",
  ]);
  if (wag < 0) {
    setPx(g, 6 + lean, 14 + bob, "W");
    setPx(g, 7 + lean, 14 + bob, "2");
  }

  // 4 short corgi legs with white paws (alternating gallop)
  const legPhase = isRun ? colIdx % 4 : 0;
  const fX = legPhase === 0 ? 1 : legPhase === 2 ? -1 : 0;
  const bX = legPhase === 1 ? 1 : legPhase === 3 ? -1 : 0;

  if (isVictory && colIdx >= 2) {
    // Sitting/rearing corgi lifting the trophy!
    const liftY = colIdx >= 4 ? -3 : -1;
    stampRows(g, 9, 20 + bob, ["33", "11", "WW"]);
    stampRows(g, 17, 20 + bob, ["33", "11", "WW"]);
    setPx(g, 21, 16 + bob + liftY, "1");
    setPx(g, 22, 15 + bob + liftY, "W");
    drawTrophy(g, 22, 9 + bob + liftY, colIdx >= 5);
  } else {
    stampRows(g, 9 + lean + bX, 20 + bob, ["33", "11", "WW"]);
    stampRows(g, 17 + lean + fX, 20 + bob, ["33", "11", "WW"]);
  }

  addCrispOutline(g);
  return g;
}

function buildUrso(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const bob =
    isRun
      ? colIdx % 2 === 1
        ? -1
        : 0
      : isVictory
        ? colIdx % 2 === 1
          ? -1
          : 0
        : frameType === "idle" && colIdx % 2 === 1
          ? 1
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Round bear ears + sturdy round head + cream muzzle + dark nose
  stampRows(g, 12 + lean, 7 + bob, [
    ".11....11.",
    "1C111111C1",
    ".11222211.",
    ".111E11E1.",
    ".111CCCK1.", // light cream muzzle + dark nose
    "..11CCC11.",
  ]);
  if (blink) {
    setPx(g, 16 + lean, 10 + bob, "1");
    setPx(g, 19 + lean, 10 + bob, "1");
  }

  // Stocky rounded bear-cub body + light chest/belly patch + little round tail
  stampRows(g, 9 + lean, 13 + bob, [
    "...111111111..",
    "..11222CCC111.",
    "311111CCCCC111", // little round tail + bear torso
    "331111CCCCC11.",
    "..31111CCC111.",
    "...3311111133.",
  ]);

  // Wide sturdy bear paws
  const stride = isRun ? (colIdx % 4 < 2 ? 1 : -1) : 0;
  if (isVictory && colIdx >= 2) {
    const liftY = colIdx >= 4 ? -3 : -1;
    stampRows(g, 11, 19 + bob, ["333", "111", "333"]);
    stampRows(g, 17, 19 + bob, ["333", "111", "333"]);
    setPx(g, 22, 16 + bob + liftY, "1");
    setPx(g, 23, 15 + bob + liftY, "2");
    drawTrophy(g, 22, 9 + bob + liftY, colIdx >= 5);
  } else {
    stampRows(g, 11 + lean + stride, 19 + bob, ["333", "111", "333"]);
    stampRows(g, 17 + lean - stride, 19 + bob, ["333", "111", "333"]);
  }

  addCrispOutline(g);
  return g;
}

function buildTigre(frameType, colIdx) {
  const g = createGrid();
  const isRun = frameType === "run" || frameType === "sprint";
  const isVictory = frameType === "victory";
  const bob =
    isRun
      ? colIdx % 2 === 1
        ? -1
        : 0
      : isVictory
        ? colIdx % 2 === 1
          ? -1
          : 0
        : frameType === "idle" && colIdx % 2 === 1
          ? 1
          : 0;
  const lean = frameType === "sprint" ? 1 : 0;
  const blink = frameType === "idle" && colIdx === 3;

  // Rounded tiger ears + striped head + white cheek tufts + cream muzzle
  stampRows(g, 14 + lean, 7 + bob, [
    ".11...11.",
    "1P1K1K1P1", // forehead stripes!
    ".111K111.",
    ".11E11E1.",
    ".W11CCCK1", // white cheek tufts + cream muzzle + nose
    "..WWCCPW.",
  ]);
  if (blink) {
    setPx(g, 17 + lean, 10 + bob, "1");
    setPx(g, 20 + lean, 10 + bob, "1");
  }

  // Agile feline body with bold black stripes (K) + white/cream belly + striped S-tail
  const tailWhip = isRun || isVictory ? (colIdx % 2 === 0 ? -1 : 0) : 0;
  stampRows(g, 5 + lean, 13 + bob, [
    "........1K11K111..",
    ".1K....11K11K1111.", // tail + striped back
    "1K1...11111111WWW.",
    ".311111K11K11WWWW.",
    "...3311111111WW...",
    "....33WWWWWW33....",
  ]);
  if (tailWhip < 0) {
    setPx(g, 5 + lean, 13 + bob, "K");
    setPx(g, 6 + lean, 13 + bob, "1");
  }

  // Feline legs extending & contracting during run/sprint
  const legPhase = isRun ? colIdx % 4 : 0;
  const fX = legPhase === 0 ? 2 : legPhase === 2 ? -1 : 0;
  const bX = legPhase === 1 ? 2 : legPhase === 3 ? -1 : 0;

  if (isVictory && colIdx >= 2) {
    const liftY = colIdx >= 4 ? -3 : -1;
    stampRows(g, 9, 19 + bob, ["3K", "11", "WW"]);
    stampRows(g, 17, 19 + bob, ["3K", "11", "WW"]);
    setPx(g, 22, 15 + bob + liftY, "1");
    setPx(g, 23, 14 + bob + liftY, "W");
    drawTrophy(g, 22, 8 + bob + liftY, colIdx >= 5);
  } else {
    stampRows(g, 9 + lean + bX, 19 + bob, ["3K", "11", "WW"]);
    stampRows(g, 17 + lean + fX, 19 + bob, ["3K", "11", "WW"]);
  }

  addCrispOutline(g);
  return g;
}

export function buildRedesignedSpeciesGrid32(id, frameType, colIdx) {
  switch (id) {
    case "jacare":
      return buildJacare(frameType, colIdx);
    case "picapau":
      return buildPicapau(frameType, colIdx);
    case "periquito":
      return buildPeriquito(frameType, colIdx);
    case "cachorro-caramelo":
      return buildCachorroCaramelo(frameType, colIdx);
    case "urso":
      return buildUrso(frameType, colIdx);
    case "tigre":
      return buildTigre(frameType, colIdx);
    default:
      return null;
  }
}
