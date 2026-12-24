import { minutesLabel, SUBJECT_COLORS } from "./study";
import type { Poster, PosterDay } from "./poster";

export type PosterFormat = "poster" | "wallpaper";
// `scale` turns the drawing units into the saved image's pixels.
export const POSTER_SIZES = {
  poster: { width: 1080, height: 1350, scale: 2 },
  wallpaper: { width: 1290, height: 2796, scale: 1 },
} as const;
export const POSTER_FONT = "Winkle Poster";
const TEXT_FONT =
  '"Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", Meiryo, sans-serif';

// Sky from top to horizon, and the tint the navy hills take on.
const MONTHS = [
  { sky: ["#26345c", "#8d6f8c", "#eeb08f"], tint: "#5a5480" },
  { sky: ["#3a3862", "#8a6c92", "#e3a9b6"], tint: "#6a4d78" },
  { sky: ["#4a5a88", "#a690ae", "#f2c6c2"], tint: "#6b5f8a" },
  { sky: ["#6480b4", "#b6a9ca", "#f7d0d4"], tint: "#5f6a94" },
  { sky: ["#3c7787", "#8bb3a2", "#e6e3b0"], tint: "#2f6a6c" },
  { sky: ["#43597a", "#7793a5", "#b9ccc9"], tint: "#3a6278" },
  { sky: ["#28558e", "#7f9fb8", "#f3d29d"], tint: "#2c5b86" },
  { sky: ["#1e6698", "#7eb0b4", "#f9cd8c"], tint: "#22647e" },
  { sky: ["#474176", "#a8748c", "#f3b688"], tint: "#5c4a7c" },
  { sky: ["#5e3b5e", "#b7685f", "#f3a768"], tint: "#74485e" },
  { sky: ["#4c3850", "#a16c63", "#e6ab78"], tint: "#6c4a52" },
  { sky: ["#18203f", "#40507f", "#93a4cb"], tint: "#3c4c80" },
] as const;

const CREAM = "#fbeed8";
const INK = "#1d2232";

function rgb(color: string) {
  const n = parseInt(color.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
// Both colors are #rrggbb. Subjects outside the fixed palette are hsl(), and
// are shaded with an overlay instead.
function mix(a: string, b: string, t: number) {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(" ")})`;
}
function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

// Every subject keeps one petal shape, so a flower can be told by its form too.
const SHAPES = 6;
function shapeOf(subject: string) {
  const known = Object.keys(SUBJECT_COLORS).indexOf(subject);
  if (known >= 0) return known % SHAPES;
  let hash = 0;
  for (const c of subject) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash % SHAPES;
}
// A petal of length `l` and half width `w`, growing up from the origin.
function petalPath(ctx: Ctx, shape: number, l: number, w: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  if (shape === 0) {
    // Round
    ctx.bezierCurveTo(-w * 1.5, -l * 0.35, -w * 1.25, -l, 0, -l);
    ctx.bezierCurveTo(w * 1.25, -l, w * 1.5, -l * 0.35, 0, 0);
  } else if (shape === 1) {
    // Pointed
    ctx.bezierCurveTo(-w * 1.6, -l * 0.4, -w * 0.9, -l * 0.78, 0, -l * 1.06);
    ctx.bezierCurveTo(w * 0.9, -l * 0.78, w * 1.6, -l * 0.4, 0, 0);
  } else if (shape === 2) {
    // Notched, like a cherry blossom
    ctx.bezierCurveTo(-w * 1.5, -l * 0.4, -w * 1.2, -l * 0.95, -w * 0.4, -l);
    ctx.lineTo(0, -l * 0.84);
    ctx.lineTo(w * 0.4, -l);
    ctx.bezierCurveTo(w * 1.2, -l * 0.95, w * 1.5, -l * 0.4, 0, 0);
  } else if (shape === 3) {
    // Narrow, like a daisy
    ctx.bezierCurveTo(-w * 0.5, -l * 0.4, -w * 1.1, -l, 0, -l * 1.02);
    ctx.bezierCurveTo(w * 1.1, -l, w * 0.5, -l * 0.4, 0, 0);
  } else if (shape === 4) {
    // Flat tip, like a cosmos
    ctx.bezierCurveTo(-w * 0.8, -l * 0.35, -w * 1.1, -l * 0.7, -w, -l * 0.92);
    ctx.quadraticCurveTo(-w * 0.5, -l * 1.06, -w * 0.33, -l * 0.94);
    ctx.quadraticCurveTo(0, -l * 1.1, w * 0.33, -l * 0.94);
    ctx.quadraticCurveTo(w * 0.5, -l * 1.06, w, -l * 0.92);
    ctx.bezierCurveTo(w * 1.1, -l * 0.7, w * 0.8, -l * 0.35, 0, 0);
  } else {
    // Drop
    ctx.bezierCurveTo(-w * 0.4, -l * 0.3, -w * 1.6, -l * 0.75, 0, -l);
    ctx.bezierCurveTo(w * 1.6, -l * 0.75, w * 0.4, -l * 0.3, 0, 0);
  }
  ctx.closePath();
}

function petal(
  ctx: Ctx,
  shape: number,
  color: string,
  l: number,
  w: number,
  shade: number,
) {
  petalPath(ctx, shape, l, w);
  ctx.fillStyle = color;
  ctx.fill();
  const depth = ctx.createLinearGradient(0, 0, 0, -l);
  depth.addColorStop(0, `rgb(38 28 58 / ${0.5 + shade})`);
  depth.addColorStop(0.55, `rgb(38 28 58 / ${0.06 + shade})`);
  depth.addColorStop(1, `rgb(38 28 58 / ${shade})`);
  ctx.fillStyle = depth;
  ctx.fill();
  ctx.strokeStyle = "rgb(38 28 58 / .3)";
  ctx.lineWidth = Math.max(0.6, l * 0.016);
  ctx.stroke();
}

// Spreads each subject's petals evenly around the flower.
function petalOrder(subjects: { color: string; petals: number }[]) {
  return subjects
    .flatMap((s, k) =>
      Array.from({ length: s.petals }, (_, i) => ({
        color: s.color,
        at: (i + 0.5) / s.petals + k * 1e-6,
      })),
    )
    .sort((a, b) => a.at - b.at)
    .map((p) => p.color);
}
// Petals per ring, from the outside in.
export function petalRings(count: number) {
  if (count <= 10) return [count];
  if (count <= 24) {
    const outer = Math.ceil(count * 0.6);
    return [outer, count - outer];
  }
  const outer = Math.ceil(count * 0.45);
  const middle = Math.ceil((count - outer) * 0.6);
  return [outer, middle, count - outer - middle];
}

function flowerHead(
  ctx: Ctx,
  subjects: { name: string; color: string; petals: number }[],
  radius: number,
  turn: number,
  open: number,
) {
  const colors = petalOrder(subjects);
  const count = colors.length;
  if (!count || open <= 0) return;
  const shape = shapeOf(subjects[0].name);
  if (count < 5) {
    // Under an hour and a quarter: still a bud, its petals fanned upward.
    const spread = 0.42 * open;
    const l = radius * 1.35 * (0.4 + 0.6 * open);
    const order = colors
      .map((color, i) => ({ color, a: (i - (count - 1) / 2) * spread }))
      .sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
    for (const p of order) {
      ctx.save();
      ctx.rotate(p.a);
      petal(ctx, shape, p.color, l, l * 0.27, Math.abs(p.a) * 0.15);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, l * 0.2, l * 0.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#6f9a86";
    ctx.fill();
    return;
  }
  let used = 0;
  petalRings(count).forEach((size, ring, rings) => {
    const l = radius * (1 - ring * (rings.length > 2 ? 0.26 : 0.34)) * open;
    const w = Math.min(
      l * 0.36,
      ((Math.PI * l * 0.68) / size) * (shape === 3 ? 0.95 : 1.12),
    );
    for (let i = 0; i < size; i++) {
      ctx.save();
      ctx.rotate(turn + ((i + ring * 0.5) / size) * Math.PI * 2);
      petal(
        ctx,
        shape,
        colors[used + i],
        l,
        w,
        (rings.length - 1 - ring) * 0.1,
      );
      ctx.restore();
    }
    used += size;
  });
  const c = radius * (count > 10 ? 0.15 : 0.2) * open;
  ctx.beginPath();
  ctx.arc(0, 0, c, 0, Math.PI * 2);
  ctx.fillStyle = "#f6d9a0";
  ctx.fill();
  ctx.fillStyle = "#b9774f";
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI * 2;
    const d = i === 6 ? 0 : c * 0.6;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, c * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

let grain: HTMLCanvasElement | null = null;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  const ctx = grain.getContext("2d")!;
  const image = ctx.createImageData(256, 256);
  const next = random("grain");
  for (let i = 0; i < image.data.length; i += 4) {
    const light = next() > 0.5;
    image.data.fill(light ? 255 : 0, i, i + 3);
    image.data[i + 3] = next() * 13;
  }
  ctx.putImageData(image, 0, 0);
  return grain;
}

// Draws the whole picture at `progress` 0 (bare hills) to 1 (in full bloom).
// The canvas may have any size with the format's aspect ratio.
export function drawPoster(
  canvas: HTMLCanvasElement,
  poster: Poster,
  format: PosterFormat,
  progress = 1,
) {
  const { width: W, height: H } = POSTER_SIZES[format];
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const isPoster = format === "poster";
  const theme = MONTHS[Number(poster.month.slice(5)) - 1];
  const rows = poster.weeks.length;
  const first = isPoster ? 530 : 1190;
  const last = isPoster ? 1120 : 2490;
  const gap = (last - first) / (rows - 1);
  const margin = W * 0.05;
  const column = (W - margin * 2) / 7;

  const sky = ctx.createLinearGradient(0, 0, 0, first + gap * 0.3);
  theme.sky.forEach((color, i) => sky.addColorStop(i / 2, color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // The sun grows with the month's total.
  const sunRadius =
    W * Math.min(0.2, 0.05 + 0.013 * Math.sqrt(poster.total / 60));
  const sunX = W * 0.76;
  const sunY = first - (isPoster ? 190 : 330);
  const glow = ctx.createRadialGradient(
    sunX,
    sunY,
    sunRadius * 0.6,
    sunX,
    sunY,
    sunRadius * 2.6,
  );
  glow.addColorStop(0, "rgb(251 238 216 / .38)");
  glow.addColorStop(1, "rgb(251 238 216 / 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  ctx.fillStyle = CREAM;
  ctx.fill();

  const days = poster.recordedDays;
  let bloomed = 0;
  poster.weeks.forEach((week, row) => {
    const next = random(`${poster.month}:${row}`);
    const [p1, p2] = [next() * 6.3, next() * 6.3];
    const wave = gap * (isPoster ? 0.16 : 0.2);
    const base = first + gap * row;
    const ground = (x: number) =>
      base +
      Math.sin((x / W) * 4.2 + p1) * wave +
      Math.sin((x / W) * 8.6 + p2) * wave * 0.3;
    const near = rows === 1 ? 1 : row / (rows - 1);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) ctx.lineTo(x, ground(x));
    ctx.lineTo(W, H);
    ctx.closePath();
    const hill = ctx.createLinearGradient(
      0,
      base - wave,
      0,
      base + gap * (row === rows - 1 ? 1.6 : 1.15),
    );
    hill.addColorStop(0, mix(theme.tint, CREAM, 0.16 - near * 0.1));
    hill.addColorStop(1, mix(theme.tint, INK, 0.62 + near * 0.3));
    ctx.fillStyle = hill;
    ctx.fill();

    const size = 0.86 + near * 0.2;
    for (const day of week) {
      const rnd = random(day.date);
      // Rows step left and right so the flowers don't stack up in columns.
      const step = (row % 2 ? 0.17 : -0.17) + (rnd() - 0.5) * 0.16;
      const x = margin + column * (day.weekday + 0.5 + step);
      const y = ground(x);
      if (day.future) continue;
      if (!day.recorded || day.minutes <= 0) {
        grass(ctx, x, y, column * 0.17 * size, rnd);
      } else {
        const start = (bloomed++ / Math.max(1, days)) * 0.65;
        const t = clamp((progress - start) / 0.35);
        flower(ctx, day, x, y, column, gap, size, rnd, t);
      }
      if (isPoster) {
        ctx.font = `600 15px ${TEXT_FONT}`;
        ctx.textAlign = "center";
        ctx.fillStyle = "rgb(251 238 216 / .5)";
        ctx.fillText(String(day.day), x, y + 26);
      }
    }
  });

  if (isPoster) posterText(ctx, poster, W, H);
  ctx.fillStyle = ctx.createPattern(grainTile(), "repeat")!;
  ctx.fillRect(0, 0, W, H);
}

function grass(ctx: Ctx, x: number, y: number, h: number, rnd: () => number) {
  ctx.strokeStyle = "rgb(160 188 176 / .5)";
  ctx.lineWidth = Math.max(2, h * 0.12);
  for (const lean of [-0.6, 0.05, 0.65]) {
    const tall = h * (0.75 + rnd() * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + lean * h * 0.2, y + 2);
    ctx.quadraticCurveTo(
      x + lean * h * 0.25,
      y - tall * 0.6,
      x + lean * h * 0.9,
      y - tall,
    );
    ctx.stroke();
  }
}

function flower(
  ctx: Ctx,
  day: PosterDay,
  x: number,
  y: number,
  column: number,
  gap: number,
  size: number,
  rnd: () => number,
  t: number,
) {
  if (t <= 0) return;
  const petals = day.subjects.reduce((sum, s) => sum + s.petals, 0);
  // The flower's area follows the time, up to the width of about one column.
  const radius =
    Math.min(
      column * 0.62,
      gap * 0.6,
      column * (0.05 + 0.115 * Math.sqrt(petals)),
    ) * size;
  const grow = easeOut(clamp(t / 0.6));
  const tall =
    (gap * 0.3 + radius * 0.75 + gap * 0.3 * Math.min(1, petals / 20)) *
    (0.88 + rnd() * 0.24);
  const lean = (rnd() - 0.5) * column * 0.24;
  const topX = x + lean * grow;
  const topY = y - tall * grow;
  const bendX = x - lean * 0.5;
  const bendY = y - tall * grow * 0.55;
  const stem = Math.max(3, column * 0.026) * size;
  ctx.strokeStyle = "#6f9a86";
  ctx.lineWidth = stem;
  ctx.beginPath();
  ctx.moveTo(x, y + 3);
  ctx.quadraticCurveTo(bendX, bendY, topX, topY);
  ctx.stroke();

  const leaves = Math.min(6, day.records);
  for (let i = 0; i < leaves; i++) {
    const at = 0.12 + (i / 6) * 0.5;
    const lx = (1 - at) ** 2 * x + 2 * (1 - at) * at * bendX + at * at * topX;
    const ly = (1 - at) ** 2 * y + 2 * (1 - at) * at * bendY + at * at * topY;
    const side = i % 2 ? 1 : -1;
    const l = column * 0.17 * size * grow;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(side * (1.05 + rnd() * 0.25));
    petalPath(ctx, 1, l, l * 0.24);
    ctx.fillStyle = i % 2 ? "#5d8878" : "#7fab95";
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(topX, topY);
  ctx.rotate((lean / column) * 0.8);
  flowerHead(
    ctx,
    day.subjects,
    radius,
    rnd() * 0.6,
    easeBack(clamp((t - 0.35) / 0.65)),
  );
  ctx.restore();
}

function posterText(ctx: Ctx, poster: Poster, W: number, H: number) {
  const left = 72;
  const name = new Date(`${poster.month}-01T00:00:00Z`).toLocaleDateString(
    "en-US",
    { month: "long", timeZone: "UTC" },
  );
  ctx.textAlign = "left";
  ctx.fillStyle = CREAM;
  ctx.font = `128px "${POSTER_FONT}", Georgia, serif`;
  ctx.fillText(name, left - 6, 176);
  ctx.font = `44px "${POSTER_FONT}", Georgia, serif`;
  ctx.fillText(minutesLabel(Math.round(poster.total)), left, 246);
  ctx.font = `600 24px ${TEXT_FONT}`;
  ctx.fillText(
    `${poster.recordedDays} ${poster.recordedDays === 1 ? "day" : "days"} in bloom, ${poster.month.slice(0, 4)}`,
    left,
    290,
  );

  // The key: one flower per subject, in two lines when there are many.
  const shown = poster.subjects.slice(0, 10);
  if (!shown.length) return;
  const perLine = shown.length > 5 ? Math.ceil(shown.length / 2) : shown.length;
  const lines = Math.ceil(shown.length / perLine);
  const cell = Math.min(200, (W - left * 2) / perLine);
  shown.forEach((s, i) => {
    const x = left + (i % perLine) * cell;
    const y = H - 58 - (lines - 1 - Math.floor(i / perLine)) * 56;
    ctx.save();
    ctx.translate(x + 18, y - 8);
    flowerHead(ctx, [{ ...s, petals: 7 }], 20, 0, 1);
    ctx.restore();
    ctx.fillStyle = CREAM;
    ctx.font = `600 20px ${TEXT_FONT}`;
    ctx.fillText(s.name, x + 48, y - 10, cell - 56);
    ctx.fillStyle = "rgb(251 238 216 / .72)";
    ctx.font = `500 17px ${TEXT_FONT}`;
    ctx.fillText(
      minutesLabel(Math.round(s.minutes)),
      x + 48,
      y + 13,
      cell - 56,
    );
  });
}
