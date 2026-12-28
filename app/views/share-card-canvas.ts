import type { ShareCardData } from "../domain/share-card";
import type { WholeWorkout } from "./share-lines";
import type { MuscleGroup } from "../domain/training-coverage";
import { bodyDiagrams } from "./body-coverage-map";

export type ShareFormat = "workout" | "story" | "square" | "overlay";
export interface ShareOptions { format: ShareFormat; muscles: boolean; topLift: boolean; volume: boolean; rpe: boolean; brand: boolean; body: "male" | "female"; accent: { color: string; rgb: string }; }

export const SHARE_SIZES: Record<Exclude<ShareFormat, "workout">, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  overlay: { width: 1080, height: 1920 },
};

export const WHITE = "#ffffff", MUTED = "rgba(255,255,255,.72)", CORAL = "#ff6f5b", SOFT_CORAL = "#a85a50";
export const FONT = '-apple-system, "SF Pro Display", Inter, "Segoe UI", sans-serif';
export const PAD = 84;

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  // Split over-long words too, so a name without spaces cannot leave the card.
  const words = text.split(/\s+/).flatMap((word) => ctx.measureText(word).width > width ? [...word].reduce<string[]>((parts, char) => {
    const last = parts.at(-1) ?? "";
    if (last && ctx.measureText(last + char).width > width) parts.push(char);
    else parts[Math.max(0, parts.length - 1)] = last + char;
    return parts;
  }, []) : [word]);
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && ctx.measureText(`${last}…`).width > width) last = [...last].slice(0, -1).join("");
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

/** Keeps "155 lb × 6-8" on one line and breaks between the sets instead. */
function wrapParts(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const part of text.split(" · ")) {
    const joined = lines.length ? `${lines.at(-1)} · ${part}` : part;
    if (lines.length && ctx.measureText(joined).width <= width) lines[lines.length - 1] = joined;
    else lines.push(...wrap(ctx, part, width, Infinity));
  }
  return lines;
}

function drawBody(ctx: CanvasRenderingContext2D, { diagram, mapping }: ReturnType<typeof bodyDiagrams>["front"], box: { x: number; y: number; height: number }, primary: Set<MuscleGroup>, secondary: Set<MuscleGroup>) {
  const [viewLeft, viewTop, viewWidth, viewHeight] = diagram.viewBox.split(/\s+/).map(Number);
  const scale = box.height / viewHeight;
  ctx.save();
  ctx.shadowColor = "transparent";
  ctx.translate(box.x, box.y);
  ctx.scale(scale, scale);
  ctx.translate(-viewLeft, -viewTop);
  const paint = (path: { d: string; side?: string }, fill: string | null, stroke?: string) => {
    for (const mirrored of path.side === "LEFT" ? [false, true] : [false]) {
      ctx.save();
      if (mirrored) { ctx.translate(diagram.centerX * 2, 0); ctx.scale(-1, 1); }
      const shape = new Path2D(path.d);
      if (fill) { ctx.fillStyle = fill; ctx.fill(shape); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(shape); }
      ctx.restore();
    }
  };
  ctx.save();
  if (diagram.neckY !== undefined) { ctx.beginPath(); ctx.rect(viewLeft, diagram.neckY, viewWidth, viewHeight); ctx.clip(); }
  diagram.outline.forEach((path) => paint(path, "#2b312f", "#6f7974"));
  ctx.restore();
  const head = () => diagram.head?.forEach((path) => paint(path, path.part === "hair" ? "#151918" : path.part === "edge" || path.part === "strand" ? null : "#2b312f", path.part === "neck" ? undefined : "#6f7974"));
  // From behind, the upper back covers the neck; from the front, the hair falls over it.
  if (diagram.id.endsWith("back")) head();
  diagram.muscles.forEach((path) => {
    const muscle = mapping[path.group];
    paint(path, muscle && primary.has(muscle) ? CORAL : muscle && secondary.has(muscle) ? SOFT_CORAL : "#454c49");
  });
  if (!diagram.id.endsWith("back")) head();
  ctx.restore();
}

/** Never flatter than this, so a short workout still looks right in a post. */
const WHOLE_MIN = 760;

/** The whole workout as one picture. It grows with the workout instead of leaving anything out. */
export function drawWholeWorkout(canvas: HTMLCanvasElement, whole: WholeWorkout, options: ShareOptions & { summary: string }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card");
  const width = 1080, inner = width - PAD * 2, accent = options.accent.color;
  // Long workouts use slightly smaller text, so the picture stays easy to post.
  const small = whole.lines.length > 9;
  const nameSize = small ? 38 : 44, detailSize = small ? 32 : 36, padding = small ? 24 : 32, indent = 78;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  font(900, 84); const title = wrap(ctx, whole.title, inner, 3);
  // One activity shows its numbers big, so the same numbers are not repeated under the title or in a list.
  const stats = whole.stats;
  const shown = stats.length ? whole.lines.filter((line, index) => index > 0 || line.name !== whole.title).map((line) => line.name === whole.lines[0]!.name ? { ...line, detail: "" } : line) : whole.lines;
  font(600, 38); const summary = stats.length ? [] : wrap(ctx, options.summary, inner, 3);
  const rows = shown.map((line) => {
    font(750, nameSize); const name = wrap(ctx, line.name, inner - indent - (line.pr ? 96 : 0), 2);
    font(550, detailSize); const detail = line.detail ? wrapParts(ctx, line.detail, inner - indent) : [];
    return { line, name, detail, height: padding * 2 + name.length * nameSize * 1.18 + (detail.length ? 8 : 0) + detail.length * detailSize * 1.3 };
  });
  const head = PAD + (options.brand ? 118 : 24) + title.length * 94 + summary.length * 50 + 40;
  const wide = stats.some((stat) => stat.value.length > 8), tileHeight = 236, gap = 24;
  const statRows = !stats.length ? 0 : wide ? stats.length : 1, statsHeight = statRows ? statRows * (tileHeight + gap) + 16 : 0;
  const body = rows.reduce((sum, row) => sum + row.height, 0);
  const height = Math.max(WHOLE_MIN, Math.ceil(head + statsHeight + body + PAD));
  // Setting the size clears the canvas and its font.
  // iPhone gives an empty picture above about 16.7 million dots, so a very long workout is drawn smaller.
  const shrink = Math.min(1, Math.sqrt(16_000_000 / (width * height)));
  canvas.width = Math.floor(width * shrink); canvas.height = Math.floor(height * shrink);
  ctx.scale(shrink, shrink);
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y); };
  ctx.fillStyle = "#0f110e"; ctx.fillRect(0, 0, width, height);
  const glow = ctx.createLinearGradient(0, 0, width, 1100);
  glow.addColorStop(0, `rgba(${options.accent.rgb},.13)`); glow.addColorStop(1, `rgba(${options.accent.rgb},0)`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
  let y = PAD + 24;
  if (options.brand) {
    font(900, 36); text("COACH LOOP", PAD, y, accent);
    font(600, 34); text(new Date(`${whole.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), width - PAD, y, MUTED, "right");
    y += 118;
  } else y += 24;
  font(900, 84); for (const line of title) { text(line, PAD, y, WHITE); y += 94; }
  y -= 24; font(600, 38); for (const line of summary) { text(line, PAD, y, MUTED); y += 50; }
  y += 10;
  if (stats.length) {
    y += 8;
    const tile = wide ? inner : (inner - gap * (stats.length - 1)) / stats.length;
    stats.forEach(({ label, value }, index) => {
      const x = wide ? PAD : PAD + index * (tile + gap), top = wide ? y + index * (tileHeight + gap) : y;
      ctx.beginPath(); ctx.roundRect(x, top, tile, tileHeight, 36); ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fill();
      let size = 104;
      font(900, size);
      while (size > 40 && ctx.measureText(value).width > tile - 80) { size -= 4; font(900, size); }
      text(value, x + 40, top + 128, index ? WHITE : accent);
      font(600, 36); text(label, x + 40, top + 190, MUTED);
    });
    y += statsHeight - 8;
  }
  // A short workout sits in the middle of the space that is left, not squeezed at the top.
  const spare = Math.max(0, height - PAD - y - body), extra = Math.min(36, spare / Math.max(1, rows.length));
  let number = 0;
  rows.forEach((row, index) => {
    if (index && !row.line.part) { ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(PAD + indent, y, inner - indent, 2); }
    let at = y + padding + extra / 2 + nameSize * .86;
    font(850, nameSize); if (!row.line.part) text(String(++number), PAD, at, accent);
    font(750, nameSize); row.name.forEach((line) => { text(line, PAD + indent, at, WHITE); at += nameSize * 1.18; });
    if (row.line.pr) {
      const badge = y + padding + extra / 2 + nameSize * .86;
      ctx.beginPath(); ctx.roundRect(width - PAD - 76, badge - 36, 76, 48, 24); ctx.fillStyle = accent; ctx.fill();
      font(850, 28); text("PR", width - PAD - 38, badge - 2, "#11140d", "center");
    }
    at += 8 + (detailSize - nameSize) * .5; font(550, detailSize);
    row.detail.forEach((line) => { text(line, PAD + indent, at, MUTED); at += detailSize * 1.3; });
    y += row.height + extra;
  });
}

/** Draws the card on the device. No network, fonts or images are loaded. */
export function drawShareCard(canvas: HTMLCanvasElement, data: ShareCardData, options: ShareOptions) {
  if (options.format === "workout") return;
  const { width, height } = SHARE_SIZES[options.format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card");
  const accent = options.accent.color;
  const overlay = options.format === "overlay";
  const square = options.format === "square";
  const inner = width - PAD * 2;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y); };
  const panel = (x: number, y: number, w: number, h: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, 30); ctx.fillStyle = overlay ? "rgba(12,14,11,.62)" : "rgba(255,255,255,.06)"; ctx.fill(); };

  ctx.clearRect(0, 0, width, height);
  if (!overlay) {
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, `rgba(${options.accent.rgb},.11)`);
    background.addColorStop(.55, `rgba(${options.accent.rgb},.02)`);
    background.addColorStop(1, `rgba(${options.accent.rgb},0)`);
    ctx.fillStyle = "#0f110e";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  } else {
    // Keeps text readable on a bright photo.
    ctx.shadowColor = "rgba(0,0,0,.65)";
    ctx.shadowBlur = 18;
  }

  const showMap = options.muscles && (data.primary.length > 0 || data.secondary.length > 0);
  const top = options.topLift ? data.topLift : null;
  const sideMap = square && showMap;
  const mainWidth = sideMap ? 520 : inner;

  // The lower part is placed first; the body map takes what is left.
  let bottom = height - PAD - (square ? 0 : 60);
  if (top) {
    const h = 176;
    bottom -= h;
    panel(PAD, bottom, inner, h);
    font(800, 30); text(top.isPr ? "TOP LIFT · NEW PR" : "TOP LIFT", PAD + 36, bottom + 54, top.isPr ? accent : MUTED);
    font(800, 44); const result = wrap(ctx, top.result, inner * .5, 1)[0]; const resultWidth = ctx.measureText(result).width;
    text(result, width - PAD - 36, bottom + 122, WHITE, "right");
    font(700, 42); text(wrap(ctx, top.name, inner - 72 - resultWidth - 30, 1)[0], PAD + 36, bottom + 122, WHITE);
    bottom -= 24;
  }
  const stats: Array<[string, string]> = [[data.sets === 1 ? "Working set" : "Working sets", String(data.sets)], [data.exercises === 1 ? "Exercise" : "Exercises", String(data.exercises)], ...(options.rpe && data.rpe ? [["Session RPE", data.rpe] as [string, string]] : [])];
  const tile = (inner - 24 * (stats.length - 1)) / stats.length;
  bottom -= 168;
  stats.forEach(([label, value], index) => {
    const x = PAD + index * (tile + 24);
    panel(x, bottom, tile, 168);
    let size = 72;
    font(900, size);
    while (size > 34 && ctx.measureText(value).width > tile - 72) { size -= 4; font(900, size); }
    text(wrap(ctx, value, tile - 72, 1)[0] ?? "", x + 36, bottom + 86, WHITE);
    font(600, 30); text(label, x + 36, bottom + 134, MUTED);
  });

  let y = PAD + (square ? 28 : 110);
  if (options.brand) {
    font(900, 36); text("COACH LOOP", PAD, y, accent);
    font(600, 34); text(new Date(`${data.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), width - PAD, y, MUTED, "right");
    y += square ? 88 : 130;
  } else y += 30;
  font(900, square ? 60 : 84);
  for (const line of wrap(ctx, data.title, mainWidth, square ? 3 : 2)) { text(line, PAD, y, WHITE); y += square ? 68 : 94; }
  if (options.volume && data.volume > 0) {
    let size = square ? 128 : 200;
    const value = data.volume.toLocaleString();
    font(900, size);
    while (size > 60 && ctx.measureText(value).width > mainWidth) { size -= 6; font(900, size); }
    y += size * .8;
    text(value, PAD, y, accent);
    y += square ? 62 : 84;
    font(700, square ? 34 : 42); text(`${data.unit} volume`, PAD, y, MUTED);
  }
  if (!showMap) return;

  const area = sideMap ? { x: PAD + mainWidth, y: PAD + 90, width: inner - mainWidth, height: bottom - PAD - 90 - 40 } : { x: PAD, y: y + 50, width: inner, height: bottom - y - 90 };
  const legend = 58;
  const { front, back } = bodyDiagrams(options.body);
  const [, , viewWidth, viewHeight] = front.diagram.viewBox.split(/\s+/).map(Number);
  // The drawings have wide empty margins, so the two figures may overlap by 40%.
  const bodyHeight = Math.min(area.height - legend, (area.width / (viewWidth * 1.6)) * viewHeight * 1.18, 900);
  const bodyWidth = bodyHeight * (viewWidth / viewHeight);
  const left = area.x + (area.width - bodyWidth * 1.6) / 2;
  const bodyTop = area.y + Math.max(0, (area.height - legend - bodyHeight) / 2);
  const primary = new Set(data.primary), secondary = new Set(data.secondary);
  drawBody(ctx, front, { x: left, y: bodyTop, height: bodyHeight }, primary, secondary);
  drawBody(ctx, back, { x: left + bodyWidth * .6, y: bodyTop, height: bodyHeight }, primary, secondary);

  font(600, sideMap ? 26 : 30);
  const items: Array<[string, string]> = [...(primary.size ? [["Primary", CORAL] as [string, string]] : []), ...(secondary.size ? [["Secondary", SOFT_CORAL] as [string, string]] : [])];
  const widths = items.map(([label]) => ctx.measureText(label).width + 38);
  let x = area.x + (area.width - widths.reduce((sum, value) => sum + value, 0) - 34 * (items.length - 1)) / 2;
  const legendY = bodyTop + bodyHeight + 44;
  items.forEach(([label, color], index) => {
    ctx.beginPath(); ctx.arc(x + 11, legendY - 10, 11, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    text(label, x + 34, legendY, MUTED);
    x += widths[index] + 34;
  });
}
