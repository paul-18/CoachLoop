import type { YearCard } from "../domain/year-card";
import { FONT, PAD, WHITE, wrap } from "./share-card-canvas";

const SOFT = "rgba(255,255,255,.72)";
const WIDTH = 1080, HEIGHT = 1350, TILE = 230, GAP = 24;

/** The year as one picture for a post. Drawn on the device, without loading anything. */
export function drawYearCard(canvas: HTMLCanvasElement, card: YearCard, accent: { color: string; rgb: string }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the card");
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const inner = WIDTH - PAD * 2;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y); };
  const fit = (value: string, weight: number, size: number, width: number) => { font(weight, size); while (size > 28 && ctx.measureText(value).width > width) { size -= 2; font(weight, size); } };
  ctx.fillStyle = "#0f110e"; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  glow.addColorStop(0, `rgba(${accent.rgb},.16)`); glow.addColorStop(1, `rgba(${accent.rgb},0)`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, WIDTH, HEIGHT);

  let y = PAD + 24;
  font(900, 36); text("COACH LOOP", PAD, y, accent.color);
  if (card.soFar) { font(600, 34); text("so far", WIDTH - PAD, y, SOFT, "right"); }
  y += 136;
  font(900, 112); text(`Your ${card.year}`, PAD, y, WHITE);
  y += 64;

  const tile = (inner - GAP * (card.tiles.length - 1)) / card.tiles.length;
  card.tiles.forEach(({ value, label }, index) => {
    const x = PAD + index * (tile + GAP);
    ctx.beginPath(); ctx.roundRect(x, y, tile, TILE, 34); ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fill();
    fit(value, 900, 96, tile - 56); text(value, x + 28, y + 122, index ? WHITE : accent.color);
    fit(label, 600, 34, tile - 56); text(label, x + 28, y + 182, SOFT);
  });
  y += TILE + 40;

  // A few rows sit in the middle of what is left, so a short year does not look unfinished.
  const row = Math.min(170, (HEIGHT - PAD - y) / Math.max(1, card.rows.length));
  y += Math.max(0, (HEIGHT - PAD - y - row * card.rows.length) / 2);
  card.rows.forEach(({ label, value }, index) => {
    if (index) { ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(PAD, y, inner, 2); }
    const middle = y + row / 2;
    font(600, 34); text(wrap(ctx, label, inner, 1)[0] ?? "", PAD, middle - 16, SOFT);
    fit(value, 850, 54, inner); text(wrap(ctx, value, inner, 1)[0] ?? "", PAD, middle + 44, WHITE);
    y += row;
  });
}
