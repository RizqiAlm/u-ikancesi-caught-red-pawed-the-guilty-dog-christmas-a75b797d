// "It Was the Cat" — a guilty dog beside a ruined Christmas dinner.
// Code-drawn flat illustration, rendered at 2x and downsampled to 1024x1024.
// Fully deterministic: no randomness, no clock, no external assets.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const S = 2; // supersample factor
const RW = W * S;
const RH = H * S;
const buf = new Uint8ClampedArray(RW * RH * 3);

type RGB = [number, number, number];

function hex(h: string): RGB {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

// Palette: deep green wall, cream cloth, cranberry red, gold, warm dog browns.
const WALL = hex("#17473a");
const WALL_DARK = hex("#123a2f");
const FLOOR = hex("#8a5a33");
const FLOOR_DARK = hex("#744a29");
const NIGHT = hex("#1d2a4a");
const MOON = hex("#f6ead2");
const TREE = hex("#1e6b4a");
const TREE_DARK = hex("#17573c");
const TRUNK = hex("#6b4429");
const CREAM = hex("#f7efdd");
const CLOTH = hex("#fbf6ea");
const CLOTH_SHADE = hex("#e9dcc2");
const RED = hex("#b3232a");
const RED_DARK = hex("#8c1a20");
const CRANBERRY = hex("#a4133c");
const GOLD = hex("#e8a91c");
const GOLD_LIGHT = hex("#f6c453");
const DOG = hex("#c98a4b");
const DOG_DARK = hex("#a96f36");
const DOG_LIGHT = hex("#e5b877");
const MUZZLE = hex("#f2ddba");
const NOSE = hex("#3a2a22");
const INK = hex("#2b211c");
const GRAVY = hex("#e8d9b0");
const BONE = hex("#f3ead6");
const MEAT = hex("#a85b2a");
const PEA = hex("#5da85c");
const GLASS = hex("#bcd8e8");
const WINE = hex("#7a1f2b");
const CAT = hex("#14181f");
const WHITE = hex("#ffffff");

function blend(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= RW || y >= RH) return;
  const i = (y * RW + x) * 3;
  buf[i] = buf[i] * (1 - a) + c[0] * a;
  buf[i + 1] = buf[i + 1] * (1 - a) + c[1] * a;
  buf[i + 2] = buf[i + 2] * (1 - a) + c[2] * a;
}

// Fill every supersampled pixel whose centre satisfies `inside`, within a bbox
// given in final-image coordinates.
function fill(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: RGB,
  a: number,
  inside: (x: number, y: number) => boolean,
): void {
  const sx0 = Math.max(0, Math.floor(x0 * S));
  const sy0 = Math.max(0, Math.floor(y0 * S));
  const sx1 = Math.min(RW - 1, Math.ceil(x1 * S));
  const sy1 = Math.min(RH - 1, Math.ceil(y1 * S));
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      if (inside((x + 0.5) / S, (y + 0.5) / S)) blend(x, y, c, a);
    }
  }
}

function rect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
  fill(x, y, x + w, y + h, c, a, (px, py) => px >= x && px < x + w && py >= y && py < y + h);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  fill(cx - rx, cy - ry, cx + rx, cy + ry, c, a, (px, py) => {
    const dx = (px - cx) / rx;
    const dy = (py - cy) / ry;
    return dx * dx + dy * dy <= 1;
  });
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}

// Ellipse rotated by `deg` degrees around its centre.
function rellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  deg: number,
  c: RGB,
  a = 1,
): void {
  const t = (deg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const R = Math.max(rx, ry);
  fill(cx - R, cy - R, cx + R, cy + R, c, a, (px, py) => {
    const dx = px - cx;
    const dy = py - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  });
}

function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB, a = 1): void {
  fill(x, y, x + w, y + h, c, a, (px, py) => {
    const qx = Math.max(x + r, Math.min(px, x + w - r));
    const qy = Math.max(y + r, Math.min(py, y + h - r));
    const dx = px - qx;
    const dy = py - qy;
    return dx * dx + dy * dy <= r * r;
  });
}

function poly(points: [number, number][], c: RGB, a = 1): void {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [px, py] of points) {
    x0 = Math.min(x0, px);
    y0 = Math.min(y0, py);
    x1 = Math.max(x1, px);
    y1 = Math.max(y1, py);
  }
  fill(x0, y0, x1, y1, c, a, (px, py) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  });
}

// Thick line segment with round caps.
function capsule(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: number,
  c: RGB,
  a = 1,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  fill(
    Math.min(x1, x2) - r,
    Math.min(y1, y2) - r,
    Math.max(x1, x2) + r,
    Math.max(y1, y2) + r,
    c,
    a,
    (px, py) => {
      let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = x1 + t * dx - px;
      const qy = y1 + t * dy - py;
      return qx * qx + qy * qy <= r * r;
    },
  );
}

// Stroke along a quadratic bezier by stamping small circles.
function curve(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  r: number,
  c: RGB,
  a = 1,
): void {
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const px = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const py = u * u * y0 + 2 * u * t * cy + t * t * y1;
    circle(px, py, r, c, a);
  }
}

// Arc stroke (angles in degrees, 0 = east, growing clockwise on screen).
function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fromDeg: number,
  toDeg: number,
  r: number,
  c: RGB,
  a = 1,
): void {
  const steps = Math.max(8, Math.floor(Math.abs(toDeg - fromDeg) / 2));
  for (let i = 0; i <= steps; i++) {
    const t = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    circle(cx + rx * Math.cos(t), cy + ry * Math.sin(t), r, c, a);
  }
}

// Five-point star, one point up.
function star(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const t = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([cx + rad * Math.cos(t), cy + rad * Math.sin(t)]);
  }
  poly(pts, c, a);
}

// Tiny 5x7 bitmap font, only the glyphs this picture needs.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

function textWidth(str: string, scale: number): number {
  return str.length * 6 * scale - scale;
}

function drawText(str: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of str) {
    const glyph = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          // Slightly overdrawn pixels so the lettering reads bold, not dotted.
          rrect(
            cx + col * scale - scale * 0.14,
            y + row * scale - scale * 0.14,
            scale * 1.28,
            scale * 1.28,
            scale * 0.4,
            c,
          );
        }
      }
    }
    cx += 6 * scale;
  }
}

// ---------------------------------------------------------------------------
// Scene. One moment, readable at 400px: the dog sits up very politely at the
// wrecked table, gravy beard on his chin, cranberry paw prints leading
// straight to him, a drumstick hidden behind his back, and one small lie.
// ---------------------------------------------------------------------------

function room(): void {
  rect(0, 0, W, H, WALL);
  // Wall panels, barely darker, for depth.
  for (let x = 40; x < W; x += 170) rect(x, 0, 3, 862, WALL_DARK, 0.55);
  rect(0, 852, W, 12, WALL_DARK);
  // Floor boards.
  rect(0, 864, W, H - 864, FLOOR);
  for (let y = 892; y < H; y += 34) rect(0, y, W, 3, FLOOR_DARK, 0.8);
  for (let x = 90; x < W; x += 230) rect(x, 864, 3, H - 864, FLOOR_DARK, 0.5);
  // Rug under the table.
  rellipse(560, 952, 430, 58, 0, RED_DARK);
  rellipse(560, 952, 392, 46, 0, RED);
  rellipse(560, 952, 330, 34, 0, RED_DARK, 0.65);
}

function windowAndCat(): void {
  const x = 352;
  const y = 84;
  const w = 292;
  const h = 330;
  // Frame and arched night sky.
  rrect(x - 14, y - 14, w + 28, h + 28, 26, hex("#5d3d24"));
  rrect(x, y, w, h, 18, NIGHT);
  // Moon and fixed stars.
  circle(x + 224, y + 74, 34, MOON);
  circle(x + 208, y + 62, 30, NIGHT);
  const stars: [number, number, number][] = [
    [40, 50, 4], [96, 34, 3], [150, 66, 4], [64, 118, 3], [196, 128, 3],
    [256, 150, 4], [36, 196, 3], [120, 168, 3], [238, 214, 3], [84, 246, 4],
  ];
  for (const [sx, sy, sr] of stars) circle(x + sx, y + sy, sr, MOON, 0.9);
  // Snowy hills, clipped back inside the frame with wall-coloured covers.
  ellipse(x + 60, y + h + 26, 190, 74, hex("#dfe9f2"));
  ellipse(x + 240, y + h + 34, 180, 84, hex("#eef4fa"));
  rect(x - 220, y - 20, 206, h + 90, WALL);
  rect(x + w + 14, y - 20, 220, h + 90, WALL);
  rect(x - 220, y + h, w + 440, 150, WALL);
  rrect(x - 14, y - 14, w + 28, h + 28, 26, hex("#5d3d24"), 0);
  rect(x - 14, y - 14, w + 28, 14, hex("#5d3d24"));
  rect(x - 14, y + h, w + 28, 14, hex("#5d3d24"));
  rect(x - 14, y - 14, 14, h + 28, hex("#5d3d24"));
  rect(x + w, y - 14, 14, h + 28, hex("#5d3d24"));
  // Mullions.
  rect(x + w / 2 - 5, y, 10, h, hex("#5d3d24"));
  rect(x, y + 150, w, 10, hex("#5d3d24"));
  // Sill.
  rrect(x - 24, y + h + 12, w + 48, 18, 8, hex("#6e4a2c"));

  // The accused: a black cat on the sill, glaring at the dog.
  const cx = x + 66;
  const cy = y + h - 8;
  ellipse(cx, cy - 26, 34, 30, CAT); // haunches
  ellipse(cx + 4, cy - 74, 27, 25, CAT); // head
  poly([[cx - 22, cy - 88], [cx - 26, cy - 116], [cx - 4, cy - 96]], CAT); // ears
  poly([[cx + 12, cy - 97], [cx + 30, cy - 118], [cx + 30, cy - 88]], CAT);
  curve(cx - 30, cy - 8, cx - 66, cy - 20, cx - 58, cy - 58, 8, CAT); // tail
  // Eyes: two amber slits aimed right, at the liar.
  ellipse(cx + 16, cy - 76, 6, 8, GOLD_LIGHT);
  ellipse(cx + 30, cy - 76, 6, 8, GOLD_LIGHT);
  ellipse(cx + 18, cy - 76, 2, 6, INK);
  ellipse(cx + 32, cy - 76, 2, 6, INK);
}

function tree(): void {
  const cx = 168;
  // Trunk and pot.
  rect(cx - 16, 796, 32, 54, TRUNK);
  poly([[cx - 52, 848], [cx + 52, 848], [cx + 38, 912], [cx - 38, 912]], RED_DARK);
  rect(cx - 56, 838, 112, 18, RED);
  // Layered boughs.
  poly([[cx, 150], [cx - 96, 392], [cx + 96, 392]], TREE);
  poly([[cx, 300], [cx - 128, 580], [cx + 128, 580]], TREE_DARK);
  poly([[cx, 452], [cx - 152, 790], [cx + 152, 790]], TREE);
  // Garland swoops.
  curve(cx - 78, 330, cx, 392, cx + 80, 326, 5, GOLD);
  curve(cx - 108, 512, cx, 584, cx + 110, 506, 5, GOLD);
  curve(cx - 132, 700, cx, 782, cx + 134, 694, 5, GOLD);
  // Baubles, fixed positions.
  const baubles: [number, number, RGB][] = [
    [cx - 40, 300, RED], [cx + 44, 336, GOLD_LIGHT], [cx, 252, CRANBERRY],
    [cx - 74, 470, GOLD_LIGHT], [cx + 66, 452, RED], [cx - 18, 540, GOLD_LIGHT],
    [cx + 92, 560, CRANBERRY], [cx - 104, 640, RED], [cx + 30, 656, GOLD_LIGHT],
    [cx - 52, 730, CRANBERRY], [cx + 108, 716, RED], [cx + 4, 756, GOLD_LIGHT],
  ];
  for (const [bx, by, bc] of baubles) {
    circle(bx, by, 13, bc);
    circle(bx - 4, by - 4, 4, WHITE, 0.75);
  }
  star(cx, 128, 30, GOLD_LIGHT);
  // Two presents at the base.
  rrect(cx - 148, 884, 74, 58, 6, CRANBERRY);
  rect(cx - 116, 884, 10, 58, GOLD_LIGHT);
  rect(cx - 148, 906, 74, 9, GOLD_LIGHT);
  rrect(cx + 84, 898, 62, 46, 6, hex("#2a7f8c"));
  rect(cx + 110, 898, 9, 46, CREAM);
}

function stringLights(): void {
  // Two sagging wires with coloured bulbs across the top.
  const wires: [number, number, number, number, number, number][] = [
    [-10, 26, 256, 104, 522, 30],
    [522, 30, 778, 104, 1034, 22],
  ];
  const bulbCols = [RED, GOLD_LIGHT, PEA, hex("#4fa3c4"), CRANBERRY];
  for (const [x0, y0, cx, cy, x1, y1] of wires) {
    curve(x0, y0, cx, cy, x1, y1, 2.5, INK, 0.8);
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const u = 1 - t;
      const px = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const py = u * u * y0 + 2 * u * t * cy + t * t * y1;
      rect(px - 3, py, 6, 9, INK);
      circle(px, py + 17, 10, bulbCols[i % bulbCols.length]);
      circle(px - 3, py + 13, 3, WHITE, 0.8);
    }
  }
}

function table(): void {
  // Legs and shadow.
  ellipse(600, 928, 400, 30, INK, 0.18);
  rect(268, 820, 26, 108, hex("#5d3d24"));
  rect(906, 820, 26, 108, hex("#5d3d24"));
  // Cloth: top surface and hanging front with a scalloped hem.
  poly([[212, 700], [992, 700], [958, 646], [252, 646]], CLOTH);
  rect(212, 700, 780, 128, CLOTH);
  for (let x = 212; x < 992; x += 65) circle(x + 32, 828, 32, CLOTH);
  rect(212, 700, 780, 10, CLOTH_SHADE);
  // Red runner down the middle.
  poly([[300, 700], [900, 700], [872, 646], [332, 646]], RED);
  poly([[300, 700], [900, 700], [900, 716], [300, 716]], RED_DARK);
}

function ruinedDinner(): void {
  // Gravy splat where the turkey used to be glorious.
  ellipse(448, 682, 128, 26, GRAVY);
  ellipse(368, 692, 52, 14, GRAVY);
  ellipse(540, 690, 44, 12, GRAVY);
  circle(322, 678, 10, GRAVY);
  circle(586, 676, 8, GRAVY);
  // Platter.
  ellipse(448, 676, 142, 30, hex("#cfd8dc"));
  ellipse(448, 670, 128, 25, hex("#eceff1"));
  // The turkey, reduced to evidence: ribcage arcs and a bare spine.
  capsule(366, 658, 518, 648, 10, BONE);
  for (let i = 0; i < 5; i++) {
    const rx = 394 + i * 26;
    arc(rx, 654, 19, 44 - i * 3, 180, 360, 6, BONE);
  }
  // Neck bone sticking up at the far end, picked clean.
  capsule(512, 648, 540, 616, 6, BONE);
  circle(544, 612, 9, BONE);
  // One sad scrap of meat left on the bones.
  rellipse(478, 630, 26, 15, -18, MEAT);
  // Drumstick bone tossed on the cloth, picked clean.
  capsule(300, 664, 348, 648, 6, BONE);
  circle(296, 666, 10, BONE);
  circle(306, 656, 9, BONE);
  // Tipped wine glass and its spill.
  ellipse(606, 696, 54, 11, WINE, 0.85);
  rellipse(584, 680, 29, 15, 24, GLASS, 0.75);
  capsule(608, 670, 642, 658, 4, GLASS, 0.9);
  ellipse(648, 656, 12, 6, GLASS, 0.9);
  // Fallen candle, wax puddle, flame out.
  ellipse(252, 700, 34, 9, CREAM);
  capsule(228, 692, 286, 682, 9, CREAM);
  capsule(288, 681, 300, 676, 2.5, INK);
  // Scattered peas and a lone sprout.
  const peas: [number, number][] = [
    [560, 700], [592, 688], [618, 702], [530, 694], [700, 690],
    [742, 700], [356, 706], [404, 700], [668, 706], [486, 706],
  ];
  for (const [px, py] of peas) circle(px, py, 7, PEA);
  circle(716, 680, 13, hex("#7fae4c"));
  arc(716, 680, 9, 9, 200, 340, 2.5, hex("#5d8a38"));
  // Cranberry paw prints: from the platter, straight to the suspect.
  const prints: [number, number, number][] = [
    [566, 664, -14], [612, 652, 10], [656, 664, -12], [700, 650, 8],
  ];
  for (const [px, py, tilt] of prints) pawPrint(px, py, tilt, CRANBERRY, 0.9);
}

function pawPrint(x: number, y: number, tilt: number, c: RGB, a: number): void {
  rellipse(x, y, 13, 10, tilt, c, a);
  rellipse(x - 14, y - 10, 5, 7, tilt, c, a);
  rellipse(x - 5, y - 14, 5, 7, tilt, c, a);
  rellipse(x + 5, y - 14, 5, 7, tilt, c, a);
  rellipse(x + 14, y - 10, 5, 7, tilt, c, a);
}

function fallenChair(): void {
  // A chair knocked flat on the left: the struggle, in furniture form.
  poly([[196, 880], [300, 880], [286, 820], [210, 820]], hex("#6e4a2c"));
  capsule(214, 824, 196, 756, 9, hex("#5d3d24"));
  capsule(282, 824, 300, 756, 9, hex("#5d3d24"));
  capsule(202, 792, 294, 792, 7, hex("#5d3d24"));
  capsule(224, 880, 214, 928, 8, hex("#5d3d24"));
  capsule(278, 880, 292, 928, 8, hex("#5d3d24"));
}

function dogBody(): void {
  // Chair back behind him: he has taken the host's seat.
  rrect(636, 452, 268, 330, 42, hex("#6e4a2c"));
  rrect(660, 476, 220, 282, 32, hex("#7d5636"));
  circle(668, 452, 20, hex("#5d3d24"));
  circle(872, 452, 20, hex("#5d3d24"));

  // Torso, sitting up very straight. Very innocent. Very still.
  ellipse(764, 688, 158, 152, DOG);
  ellipse(764, 706, 104, 116, DOG_LIGHT);
  // A napkin tucked into his collar, because he is civilised.
  poly([[724, 576], [806, 576], [764, 668]], CLOTH);
  poly([[724, 576], [806, 576], [764, 640]], CLOTH_SHADE);
  // Red collar with a gold tag.
  arc(764, 566, 96, 52, 18, 162, 13, RED);
  circle(764, 622, 15, GOLD_LIGHT);
  circle(764, 622, 9, GOLD);

  // Ears pinned flat back: the universal semaphore for "not me".
  rellipse(624, 452, 44, 108, 24, DOG_DARK);
  rellipse(904, 452, 44, 108, -24, DOG_DARK);
  rellipse(632, 466, 24, 78, 24, hex("#8a5a2e"));
  rellipse(896, 466, 24, 78, -24, hex("#8a5a2e"));

  // Head.
  ellipse(764, 428, 152, 140, DOG);
  ellipse(764, 356, 120, 66, DOG_LIGHT, 0.55); // forehead sheen
  // Cheek patches.
  ellipse(660, 492, 52, 44, DOG_LIGHT, 0.8);
  ellipse(868, 492, 52, 44, DOG_LIGHT, 0.8);

  // Paper cracker crown, tilted by the incident.
  poly(
    [
      [688, 318], [700, 258], [736, 300], [764, 246], [794, 300],
      [828, 260], [840, 322], [764, 344],
    ],
    GOLD,
  );
  poly([[688, 318], [840, 322], [764, 344]], GOLD_LIGHT);

  // Worried brows, raised in the middle.
  curve(656, 392, 690, 368, 724, 388, 8, DOG_DARK);
  curve(804, 388, 838, 368, 872, 392, 8, DOG_DARK);

  // Side-eye: pupils slid hard left, away from the evidence.
  ellipse(692, 428, 34, 38, WHITE);
  ellipse(836, 428, 34, 38, WHITE);
  circle(674, 434, 15, INK);
  circle(818, 434, 15, INK);
  circle(669, 428, 5, WHITE);
  circle(813, 428, 5, WHITE);
  // Heavy guilty eyelids.
  arc(692, 424, 36, 40, 180, 360, 7, DOG_DARK);
  arc(836, 424, 36, 40, 180, 360, 7, DOG_DARK);

  // Muzzle.
  ellipse(764, 516, 84, 58, MUZZLE);
  ellipse(764, 486, 34, 24, NOSE);
  ellipse(752, 478, 12, 8, WHITE, 0.35);
  capsule(764, 508, 764, 530, 4, NOSE);
  // Small flat mouth, pressed shut around the truth.
  curve(724, 546, 764, 536, 804, 546, 5, NOSE);
  // One tooth escaping.
  poly([[786, 544], [800, 544], [793, 562]], WHITE);

  // The gravy beard he has not noticed.
  ellipse(764, 574, 62, 30, GRAVY);
  ellipse(724, 592, 20, 26, GRAVY);
  ellipse(764, 604, 16, 34, GRAVY);
  ellipse(804, 590, 18, 24, GRAVY);
  circle(764, 644, 9, GRAVY);
  // Cranberry smear on one cheek.
  rellipse(858, 516, 26, 14, -24, CRANBERRY, 0.9);
  circle(840, 532, 8, CRANBERRY, 0.9);
}

function dogPaws(): void {
  // Front paws placed neatly on the cloth, like a gentleman.
  capsule(676, 640, 664, 716, 34, DOG);
  capsule(852, 640, 864, 716, 34, DOG);
  ellipse(662, 728, 44, 26, DOG_LIGHT);
  ellipse(866, 728, 44, 26, DOG_LIGHT);
  // Toe lines.
  capsule(646, 714, 644, 736, 3.5, DOG_DARK);
  capsule(668, 714, 668, 738, 3.5, DOG_DARK);
  capsule(850, 714, 850, 736, 3.5, DOG_DARK);
  capsule(872, 714, 874, 736, 3.5, DOG_DARK);
  // The left paw is stained cranberry-red. Red-pawed, in fact.
  ellipse(662, 734, 40, 20, CRANBERRY, 0.55);
  pawPrint(612, 726, -8, CRANBERRY, 0.85);

  // Behind his back, where he thinks nobody can see: the drumstick.
  capsule(918, 700, 946, 640, 30, DOG);
  rellipse(952, 606, 40, 52, 18, MEAT);
  rellipse(940, 592, 24, 34, 18, hex("#bf7434"));
  capsule(946, 648, 934, 692, 8, BONE);
  circle(930, 696, 12, BONE);
  circle(944, 700, 11, BONE);
  ellipse(922, 706, 34, 24, DOG_LIGHT); // paw gripping the bone
}

function speechBubble(): void {
  // Tail first, then the bubble, then the lie.
  poly([[826, 224], [884, 204], [838, 272]], WHITE);
  ellipse(796, 142, 204, 92, WHITE);
  const scale = 8;
  const line1 = "IT WAS";
  const line2 = "THE CAT.";
  drawText(line1, 796 - textWidth(line1, scale) / 2, 84, scale, INK);
  drawText(line2, 796 - textWidth(line2, scale) / 2, 148, scale, RED_DARK);
}

// ---------------------------------------------------------------------------
// Downsample, PNG-encode, write out.
// ---------------------------------------------------------------------------

function downsample(): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < S; dy++) {
        for (let dx = 0; dx < S; dx++) {
          const i = ((y * S + dy) * RW + (x * S + dx)) * 3;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      const n = S * S;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgb: Uint8ClampedArray): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0; // filter: none
    raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), rowStart + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  room();
  windowAndCat();
  tree();
  stringLights();
  fallenChair();
  dogBody();
  table();
  ruinedDinner();
  dogPaws();
  speechBubble();

  const png = encodePng(downsample());
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
