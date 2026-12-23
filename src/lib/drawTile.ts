import type { TreeNodeChild } from "../aerogel-types";
import { getColorForChild, type ColorSchemeId } from "./colorSchemes";
import { sizeLabel } from "./tree";

const SANS = "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const BACKGROUND = "#09090b";

/** A visible tile, in canvas pixels. */
export interface Tile {
  child: TreeNodeChild;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  /** Drawn smaller than its true share of the folder (see compressAreas). */
  shrunk: boolean;
  /** Its children are drawn inside it, below a header. */
  expanded: boolean;
  /** Folded shut by the user, whatever its size. */
  folded: boolean;
}

/** `highlight` runs from 1 (just focused) down to 0 (none). */
export function drawTile(ctx: CanvasRenderingContext2D, tile: Tile, scheme: ColorSchemeId, highlight: number): void {
  const { child, x, y, w, h, depth } = tile;
  ctx.save();

  ctx.fillStyle = getColorForChild(child, scheme);
  ctx.fillRect(x, y, w, h);

  // Nested levels darken slightly so the hierarchy reads clearly.
  if (depth > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.4, depth * 0.07)})`;
    ctx.fillRect(x, y, w, h);
  }

  if (highlight > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${highlight * 0.25})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = `rgba(255, 255, 255, ${highlight * 0.95})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  if (!child.complete && !child.isAggregate) drawHatching(ctx, x, y, w, h);

  ctx.strokeStyle = BACKGROUND;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // A corner notch marks shrunk tiles without stealing label space.
  if (tile.shrunk) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    fillPolygon(ctx, [x + w - 10, y + h], [x + w, y + h - 10], [x + w, y + h]);
  }

  ctx.textBaseline = "top";
  if (tile.expanded) drawHeader(ctx, tile);
  else if (w >= 30 && h >= 14) drawLabel(ctx, tile);

  ctx.restore();
}

/** Marks a folder that is still being scanned. */
function drawHatching(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = BACKGROUND;
  ctx.lineWidth = 2;
  for (let d = -h; d < w; d += 8) {
    ctx.beginPath();
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d + h, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

/** The strip above an expanded folder's children: icon, name and size. */
function drawHeader(ctx: CanvasRenderingContext2D, { child, x, y, w }: Tile): void {
  const size = sizeLabel(child);
  const sizeFont = `500 10px ${MONO}`;
  ctx.font = sizeFont;
  const nameWidth = w - ctx.measureText(size).width - 18;

  ctx.font = `600 11px ${SANS}`;
  ctx.fillStyle = "#f4f4f5";
  if (nameWidth <= 24) {
    ctx.fillText(clipText(ctx, child.name, w - 8), x + 4, y + 2);
    return;
  }
  ctx.fillText(clipText(ctx, child.name, nameWidth - 15), x + 19, y + 2);
  drawOpenFolder(ctx, x + 4, y + 2);

  ctx.font = sizeFont;
  ctx.fillStyle = "#a1a1aa";
  ctx.textAlign = "right";
  ctx.fillText(size, x + w - 4, y + 3);
}

/** Name and size of a tile without visible children, as large as the tile allows. */
function drawLabel(ctx: CanvasRenderingContext2D, { child, x, y, w, h, folded }: Tile): void {
  const { fontSize, sizeFontSize, maxLines, centered } = typography(w, h);
  const lineHeight = Math.round(fontSize * 1.25);
  const size = sizeLabel(child);
  const nameFont = `600 ${fontSize}px ${SANS}`;
  const sizeFont = `500 ${sizeFontSize}px ${MONO}`;
  const isFolder = child.isDir && !child.isAggregate;

  ctx.font = nameFont;
  const padding = centered ? 16 : isFolder ? 22 : 8;
  const lines = wrapText(ctx, child.name, Math.max(10, w - padding), maxLines);

  let textX: number;
  let textY: number;
  if (centered) {
    const textHeight = lines.length * lineHeight + 4 + sizeFontSize + (isFolder ? 15 : 0);
    textX = x + w / 2;
    textY = y + Math.max(6, (h - textHeight) / 2);
    if (isFolder) {
      drawClosedFolder(ctx, textX - 6, textY, folded ? "#a1a1aa" : "#d4d4d8");
      textY += 15;
    }
    ctx.textAlign = "center";
  } else {
    const hasIcon = isFolder && w > 40;
    textX = x + (hasIcon ? 19 : 4);
    textY = y + 2;
    if (hasIcon) drawClosedFolder(ctx, x + 4, textY + 1, "#a1a1aa");
  }

  ctx.fillStyle = "#ffffff";
  for (const line of lines) {
    ctx.fillText(line, textX, textY);
    textY += lineHeight;
  }

  if (!centered && (w <= 45 || h < textY - y + sizeFontSize + 2)) return;
  ctx.font = sizeFont;
  ctx.fillStyle = "#a1a1aa";
  ctx.fillText(folded ? `${size} · folded` : size, textX, textY + (centered ? 3 : 1));
}

function typography(w: number, h: number) {
  const side = Math.min(w, h);
  const area = w * h;
  if (side >= 220 && area >= 60000) return { fontSize: 24, sizeFontSize: 16, maxLines: 4, centered: true };
  if (side >= 150 && area >= 28000) return { fontSize: 19, sizeFontSize: 14, maxLines: 3, centered: true };
  if (side >= 95 && area >= 12000) return { fontSize: 15, sizeFontSize: 12, maxLines: 3, centered: true };
  if (side >= 60 && area >= 4500) return { fontSize: 13, sizeFontSize: 11, maxLines: 2, centered: true };
  if (h >= 36 && w >= 55) return { fontSize: 12, sizeFontSize: 11, maxLines: 2, centered: false };
  return { fontSize: 11, sizeFontSize: 10, maxLines: 1, centered: false };
}

function fillPolygon(ctx: CanvasRenderingContext2D, ...points: [x: number, y: number][]): void {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function drawClosedFolder(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  fillPolygon(ctx, [x, y + 1], [x + 4.5, y + 1], [x + 6, y + 2.5], [x + 12, y + 2.5], [x + 12, y + 9.5], [x, y + 9.5]);
}

function drawOpenFolder(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#e4e4e7";
  fillPolygon(ctx, [x, y + 1], [x + 4.5, y + 1], [x + 6, y + 2.5], [x + 12, y + 2.5], [x + 12, y + 5.5], [x, y + 5.5]);
  fillPolygon(ctx, [x - 1, y + 9.5], [x + 2, y + 4.5], [x + 13, y + 4.5], [x + 10.5, y + 9.5]);
}

/** The length of the longest prefix of `text` that fits in `maxWidth` with `suffix` added. */
function fittingLength(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, suffix = ""): number {
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + suffix).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function clipText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const length = fittingLength(ctx, text, maxWidth, "…");
  return length > 0 ? text.slice(0, length) + "…" : "";
}

/** Breaks a name over up to `maxLines` lines, after punctuation where there is some nearby. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (lines.length < maxLines - 1 && ctx.measureText(rest).width > maxWidth) {
    const fit = Math.max(1, fittingLength(ctx, rest, maxWidth));
    let end = fit;
    for (let i = fit - 1; i >= Math.max(1, fit - 10); i--) {
      if ("_-. /@".includes(rest[i])) {
        end = i + 1;
        break;
      }
    }
    lines.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  if (rest) lines.push(clipText(ctx, rest, maxWidth));
  return lines;
}
