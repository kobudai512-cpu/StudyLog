"use client";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Play, Square } from "lucide-react";
import { filterMaterial } from "@/lib/materials";
import { minutesLabel, subjectColor, type StudyRecord } from "@/lib/study";
import {
  cityBuildings,
  cityLots,
  cityNoise,
  type CityBuilding,
  type CityLot,
} from "@/lib/study-city";

type Point = [number, number];
type Placed = {
  index: number;
  building: CityBuilding;
  x: number;
  y: number;
  half: number;
  columns: number;
  floors: number;
  // Window slots in the order they light up, bottom floor first.
  slots: number[];
};
type Scene = {
  width: number;
  height: number;
  unit: number;
  origin: Point;
  placed: Placed[];
};

const FLOOR = 0.17;
const FACE_LEFT = ["#39425f", "#343d59", "#3f4664"];
const FACE_RIGHT = ["#2a3149", "#272e45", "#2f354f"];
const ROOF = ["#4a5475", "#444e6d", "#525a7a"];

// Lots sit in blocks of three with a wider avenue between the blocks.
const street = (n: number) => n + Math.floor((n + 1) / 3) * 0.45;

function place(buildings: CityBuilding[], lots: CityLot[]): Placed[] {
  return buildings
    .map((building, index) => {
      const { x, y } = lots[index];
      const count = building.windows.length;
      const columns = count > 30 || cityNoise(x, y, 1) > 0.6 ? 3 : 2;
      const perFloor = columns * 2;
      // A little spare room leaves a few windows dark, like a real building.
      const floors = Math.ceil((count * 1.15) / perFloor);
      const spare = floors * perFloor - count;
      const slots = Array.from({ length: floors * perFloor }, (_, i) => i);
      const dark = new Set(
        [...slots]
          .sort((a, b) => cityNoise(x + a, y, 3) - cityNoise(x + b, y, 3))
          .slice(0, spare),
      );
      return {
        index,
        building,
        x: street(x),
        y: street(y),
        half: 0.33 + cityNoise(x, y, 2) * 0.07,
        columns,
        floors,
        slots: slots.filter((slot) => !dark.has(slot)),
      };
    })
    .sort((a, b) => a.x + a.y - (b.x + b.y));
}

const lift = (p: Placed) => p.floors * FLOOR + 0.1;

function corners(scene: Scene, p: Placed, up: number) {
  const at = (x: number, y: number): Point => [
    scene.origin[0] + ((x - y) * scene.unit) / 2,
    scene.origin[1] + ((x + y) * scene.unit) / 4 - up * scene.unit,
  ];
  return {
    left: at(p.x - p.half, p.y + p.half),
    front: at(p.x + p.half, p.y + p.half),
    right: at(p.x + p.half, p.y - p.half),
    back: at(p.x - p.half, p.y - p.half),
  };
}

function fill(ctx: CanvasRenderingContext2D, color: string, points: Point[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

// Soft light is a radial gradient drawn once per color and then stamped.
const glows = new Map<string, HTMLCanvasElement>();
function glow(color: string) {
  let sprite = glows.get(color);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = 64;
    const ctx = sprite.getContext("2d")!;
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, color);
    fade.addColorStop(1, "transparent");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
    glows.set(color, sprite);
  }
  return sprite;
}
function shine(
  ctx: CanvasRenderingContext2D,
  color: string,
  [x, y]: Point,
  rx: number,
  ry: number,
  alpha: number,
) {
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(glow(color), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  p: Placed,
  grown: number,
  selected: boolean,
) {
  const { unit } = scene;
  const up = lift(p) * grown;
  const base = corners(scene, p, 0);
  const top = corners(scene, p, up);
  const tint = p.index % 3;
  fill(ctx, FACE_LEFT[tint], [base.left, base.front, top.front, top.left]);
  fill(ctx, FACE_RIGHT[tint], [base.front, base.right, top.right, top.front]);
  fill(ctx, selected ? "#ffe0a3" : ROOF[tint], [
    top.left,
    top.front,
    top.right,
    top.back,
  ]);
  const shown = Math.floor(p.slots.length * grown);
  // Windows of one color share a single path, which keeps the replay smooth.
  const panes = new Map<string, Path2D>();
  const step = 1 / (p.columns + 0.35);
  const high = FLOOR * 0.6 * unit;
  const pane = (slot: number, color: string) => {
    let path = panes.get(color);
    if (!path) panes.set(color, (path = new Path2D()));
    const column = slot % (p.columns * 2);
    const [from, to] =
      column < p.columns ? [base.left, base.front] : [base.front, base.right];
    const u = step * ((column % p.columns) + 0.35);
    const floor = Math.floor(slot / (p.columns * 2));
    const bottom = (0.06 + floor * FLOOR + FLOOR * 0.22) * unit;
    const x = from[0] + (to[0] - from[0]) * u;
    const y = from[1] + (to[1] - from[1]) * u - bottom;
    const dx = (to[0] - from[0]) * step * 0.65;
    const dy = (to[1] - from[1]) * step * 0.65;
    path.moveTo(x, y);
    path.lineTo(x + dx, y + dy);
    path.lineTo(x + dx, y + dy - high);
    path.lineTo(x, y - high);
    path.closePath();
  };
  // The walls catch the light first, so the windows stay crisp on top.
  const lights = new Map<string, number>();
  for (const { subject, lit } of p.building.windows.slice(0, shown))
    if (lit) lights.set(subject, (lights.get(subject) ?? 0) + 1);
  for (const [subject, count] of lights)
    shine(
      ctx,
      subjectColor(subject),
      [base.front[0], base.front[1] - (up * unit) / 2],
      unit * 0.85,
      unit * 0.5 + (up * unit) / 2,
      0.3 * (count / p.slots.length),
    );
  if (grown === 1) {
    const used = new Set(p.slots);
    for (let slot = 0; slot < p.floors * p.columns * 2; slot++)
      if (!used.has(slot)) pane(slot, "#1f2539");
  }
  for (let i = 0; i < shown; i++) {
    const { subject, lit } = p.building.windows[i];
    pane(p.slots[i], lit ? subjectColor(subject) : "#1f2539");
  }
  for (const [color, path] of panes) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
  if (p.building.spire && grown === 1) {
    const [x] = top.front;
    const y = (top.back[1] + top.front[1]) / 2;
    ctx.strokeStyle = "#8995b2";
    ctx.lineWidth = Math.max(1, unit * 0.045);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - unit * 0.6);
    ctx.stroke();
    ctx.fillStyle = "#ffe3c2";
    ctx.beginPath();
    ctx.arc(x, y - unit * 0.6, Math.max(1.4, unit * 0.06), 0, Math.PI * 2);
    ctx.fill();
    shine(ctx, "#ffd27a", [x, y - unit * 0.6], unit * 0.35, unit * 0.35, 0.7);
  }
}

function buildScene(width: number, height: number, placed: Placed[]): Scene {
  // Fit the built city, with room for at least a small first block.
  let side = 1.8;
  let top = -1.4;
  let bottom = 0.8;
  for (const p of placed) {
    side = Math.max(side, Math.abs(p.x - p.y) / 2 + 0.6);
    top = Math.min(
      top,
      (p.x + p.y) / 4 - lift(p) - (p.building.spire ? 0.8 : 0.3),
    );
    bottom = Math.max(bottom, (p.x + p.y) / 4 + 0.4);
  }
  const unit = Math.min(width / (side * 2), (height - 32) / (bottom - top));
  return {
    width,
    height,
    unit,
    origin: [width / 2, height / 2 - ((top + bottom) / 2) * unit],
    placed,
  };
}

function draw(
  canvas: HTMLCanvasElement,
  scene: Scene,
  parks: CityLot[],
  land: CityLot[],
  edge: number,
  progress: number,
  selected: number | null,
  // The progress already on the canvas: only what grew since is redrawn.
  previous?: number,
) {
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const { width, height, unit, origin } = scene;
  const pixels = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1])
    [canvas.width, canvas.height] = pixels;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const boxOf = (x: number, y: number, up: number) => {
    const cx = origin[0] + ((x - y) * unit) / 2;
    const cy = origin[1] + ((x + y) * unit) / 4;
    return [
      cx - unit * 1.2,
      cy - (up + 1.2) * unit,
      cx + unit * 1.2,
      cy + unit * 0.8,
    ];
  };
  const dirty =
    previous === undefined
      ? null
      : scene.placed
          .filter((p) => p.index < progress && p.index + 4 >= previous)
          .map((p) => boxOf(p.x, p.y, lift(p)));
  const visible = (x: number, y: number, up: number) => {
    if (!dirty) return true;
    const box = boxOf(x, y, up);
    return dirty.some(
      (d) => box[0] < d[2] && box[2] > d[0] && box[1] < d[3] && box[3] > d[1],
    );
  };
  ctx.save();
  if (dirty) {
    // Whole device pixels, so the edges of the redrawn parts never show.
    const snap = (n: number) => Math.round(n * ratio) / ratio;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of dirty)
      ctx.rect(snap(x1), snap(y1), snap(x2) - snap(x1), snap(y2) - snap(y1));
    ctx.clip();
  }
  const placed = scene.placed.filter((p) => visible(p.x, p.y, lift(p)));
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  // Both ends are the page's own background, so the city has no edge.
  sky.addColorStop(0, "#0e1220");
  sky.addColorStop(0.6, "#161c2f");
  sky.addColorStop(1, "#0e1220");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < width / 9; i++) {
    const y = cityNoise(i, 5, 9) * height * 0.4;
    ctx.globalAlpha = 0.15 + cityNoise(i, 6, 9) * 0.5 * (1 - y / height);
    ctx.fillStyle = "#ece6dc";
    ctx.fillRect(cityNoise(i, 4, 9) * width, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  const lot = ({ x, y }: CityLot, half: number, color: string) => {
    const c = corners(scene, { x: street(x), y: street(y), half } as Placed, 0);
    fill(ctx, color, [c.left, c.front, c.right, c.back]);
  };
  // The land fades out toward the edge.
  for (const cell of land) {
    if (!visible(street(cell.x), street(cell.y), 0)) continue;
    const far = Math.hypot(cell.x, cell.y) - edge;
    ctx.globalAlpha = Math.max(0.08, 0.6 - far * 0.22);
    lot(cell, 0.44, "#20273b");
  }
  ctx.globalAlpha = 1;
  for (const p of placed) {
    const c = corners(scene, { ...p, half: 0.45 }, 0);
    fill(ctx, "#232a40", [c.left, c.front, c.right, c.back]);
  }
  const grownAt = (p: Placed) =>
    Math.max(0, Math.min(1, (progress - p.index) / 4));
  // Colored light spilling onto the streets.
  for (const p of placed) {
    const first = p.building.windows.find((w) => w.lit);
    const grown = grownAt(p);
    if (first && grown > 0)
      shine(
        ctx,
        subjectColor(first.subject),
        [
          origin[0] + ((p.x - p.y) * unit) / 2,
          origin[1] + ((p.x + p.y) * unit) / 4,
        ],
        unit * 1.1,
        unit * 0.55,
        0.28 * grown,
      );
  }
  const items = [
    ...placed.map((p) => ({ depth: p.x + p.y, p, park: null })),
    ...parks
      .filter((park) => visible(street(park.x), street(park.y), 0))
      .map((park) => ({
        depth: street(park.x) + street(park.y),
        p: null,
        park,
      })),
  ].sort((a, b) => a.depth - b.depth);
  for (const { p, park } of items) {
    if (p) {
      const grown = grownAt(p);
      if (grown > 0) drawBuilding(ctx, scene, p, grown, p.index === selected);
    } else if (park) {
      lot(park, 0.45, "#22352f");
      for (let t = 0; t < 4; t++) {
        const x = street(park.x) - 0.24 + (t % 2) * 0.46;
        const y = street(park.y) - 0.24 + Math.floor(t / 2) * 0.46;
        const size = unit * (0.1 + cityNoise(park.x + t, park.y, 4) * 0.05);
        const px = origin[0] + ((x - y) * unit) / 2;
        const py = origin[1] + ((x + y) * unit) / 4;
        fill(ctx, "#35564a", [
          [px - size, py],
          [px, py + size * 0.4],
          [px, py - size * 2.6],
        ]);
        fill(ctx, "#294439", [
          [px, py + size * 0.4],
          [px + size, py],
          [px, py - size * 2.6],
        ]);
      }
    }
  }
  ctx.restore();
}

function dayLabel(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function StudyCity({
  records,
  subject,
  material = "all",
  today,
}: {
  records: StudyRecord[];
  subject: string;
  material?: string;
  today: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selectedDate, setSelectedDate] = useState("");
  const [replaying, setReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const buildings = useMemo(() => {
    const lit = new Set(
      filterMaterial(records, material)
        .filter((r) => subject === "all" || r.subject === subject)
        .map((r) => r.id),
    );
    return cityBuildings(records, today, (r) => lit.has(r.id));
  }, [records, material, subject, today]);
  const city = useMemo(() => {
    const plan = cityLots(buildings.length, 5);
    return { ...plan, placed: place(buildings, plan.lots) };
  }, [buildings]);
  const scene = useMemo(
    () =>
      size.width ? buildScene(size.width, size.height, city.placed) : null,
    [size, city],
  );
  const lights = useMemo(
    () =>
      buildings.reduce(
        (sum, b) => sum + b.windows.filter((w) => w.lit).length,
        0,
      ),
    [buildings],
  );
  const subjects = useMemo(() => {
    const minutes = new Map<string, number>();
    for (const b of buildings)
      for (const s of b.subjects)
        minutes.set(s.name, (minutes.get(s.name) ?? 0) + s.minutes);
    return [...minutes].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [buildings]);
  const selected = buildings.findIndex((b) => b.date === selectedDate);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: el.clientWidth, height: el.clientHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!scene || !canvas.current) return;
    const el = canvas.current;
    const paint = (progress: number, previous?: number) =>
      draw(
        el,
        scene,
        city.parks,
        city.land,
        city.edge,
        progress,
        selected < 0 ? null : selected,
        previous,
      );
    if (!replaying) {
      paint(Infinity);
      return;
    }
    const end = buildings.length + 4;
    const duration = Math.max(3000, Math.min(12000, buildings.length * 90));
    let started = 0;
    let painted: number | undefined;
    let request = requestAnimationFrame(function step(now) {
      started ||= now;
      const progress = ((now - started) / duration) * end;
      if (progress >= end) {
        setReplaying(false);
        return;
      }
      paint(progress, painted);
      painted = progress;
      setReplayIndex(Math.min(buildings.length - 1, Math.floor(progress)));
      request = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(request);
  }, [scene, city, buildings, selected, replaying]);

  function pick(event: MouseEvent<HTMLCanvasElement>) {
    if (!scene || replaying) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    // The nearest building is drawn last, so look from the front.
    const hit = [...scene.placed].reverse().find((p) => {
      const base = corners(scene, p, 0);
      const top = corners(scene, p, lift(p));
      if (x < base.left[0] || x > base.right[0]) return false;
      const slope = Math.abs(x - base.front[0]) / 2;
      return y <= base.front[1] - slope && y >= top.back[1] + slope;
    });
    setSelectedDate(
      hit && hit.building.date !== selectedDate ? hit.building.date : "",
    );
  }

  const shown = replaying ? buildings[replayIndex] : buildings[selected];
  return (
    <section
      id="city"
      tabIndex={-1}
      className="panel city-panel"
      aria-label="Study city"
    >
      <div className="panel-heading">
        <div>
          <h2>Study city</h2>
          <p>
            Each day is a building, each window is 10 min
            {subject !== "all" && ` · ${subject}`}
          </p>
        </div>
      </div>
      <div className="city-view" ref={frame}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Night city with ${buildings.length} buildings and ${lights} lit windows`}
          onClick={pick}
        />
      </div>
      <div className="city-caption">
        <p>
          {shown ? (
            <>
              <strong>{dayLabel(shown.date)}</strong>{" "}
              {replaying
                ? `${minutesLabel(shown.totalMinutes)} so far`
                : `${minutesLabel(shown.minutes)} · ${shown.subjects.map((s) => s.name).join(", ")}`}
            </>
          ) : buildings.length ? (
            <>
              <strong>{lights.toLocaleString("en-US")}</strong> lights in{" "}
              <strong>{buildings.length}</strong> buildings
            </>
          ) : (
            "Your first 10 minutes will turn on the first window."
          )}
        </p>
        {buildings.length > 1 && (
          <button
            type="button"
            className="refresh-button"
            onClick={() => {
              setSelectedDate("");
              setReplayIndex(0);
              setReplaying(!replaying);
            }}
          >
            {replaying ? <Square size={16} /> : <Play size={16} />}
            {replaying ? "Stop" : "Replay"}
          </button>
        )}
      </div>
      {subjects.length > 0 && (
        <div className="chart-legend">
          {subjects.map((name) => (
            <span key={name}>
              <i style={{ background: subjectColor(name) }} />
              {name}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
