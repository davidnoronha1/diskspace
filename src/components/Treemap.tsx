import { Button, Card, Text } from "@radix-ui/themes";
import { useEffect, useRef, useState } from "preact/hooks";
import type { TreeNodeChild } from "../aerogel-types";
import type { ColorSchemeId } from "../lib/colorSchemes";
import { drawTile, type Tile } from "../lib/drawTile";
import { compressAreas, squarify, type Rect } from "../lib/squarify";
import { getFolder, getPath, openFile, sizeLabel, visibleEntries } from "../lib/tree";
import styles from "./Treemap.module.css";

const MIN_SCALE = 1;
const MAX_SCALE = 20000;
const MAX_DEPTH = 12;
const HEADER_H = 15;

// A tile smaller than this on screen is not drawn, so the view declutters when zoomed out and
// reveals small entries when zoomed in. Hidden ones show their parent's fill, not a gap.
const MIN_TILE_PX = 12;

// A tile only shows its own children once it is big enough on screen to do so usefully. This
// is what limits the recursion: zooming in reveals depth, zooming out collapses it.
const EXPAND_MIN = { w: 75, h: 50 };
const AGGREGATE_EXPAND_MIN = { w: 180, h: 130 };

const ANIMATION_MS = 420;
const HIGHLIGHT_MS = 1500;
const HOVER_PATH_DELAY_MS = 150;
const DOUBLE_CLICK_MS = 220;

/** screen = tree * scale + translate; at scale 1 the root fills the canvas. */
interface View {
  scale: number;
  tx: number;
  ty: number;
}

interface Slot extends Rect {
  child: TreeNodeChild;
  shrunk: boolean;
}

interface Layout {
  slots: Slot[];
  aspectBucket: number;
  hideHidden: boolean;
}

export interface TreemapProps {
  /** The open folder. Give the component this as its key: the view starts over in a new folder. */
  rootNodeId: number;
  entries: TreeNodeChild[];
  /** Hide dot-prefixed entries at every level of the tree. */
  hideHidden: boolean;
  colorScheme: ColorSchemeId;
  refreshTick: number;
  /** A node to zoom to, e.g. a search result. */
  zoomTarget: number | null;
  onOpenFolder: (child: TreeNodeChild) => void;
}

const isExpandable = (c: TreeNodeChild) => (c.isDir || c.isArchive || c.isAggregate) && !c.isSymlink;

// Layouts are kept per bucket of similar aspect ratios: zooming nudges a tile's usable aspect
// (the header has a fixed height), and a new layout every frame would make tiles jump.
const aspectBucket = (aspect: number) => Math.round(Math.log2(aspect) * 3);

function layoutSlots(entries: TreeNodeChild[], aspect: number): Slot[] {
  const areas = compressAreas(entries.map((c) => Math.max(1, c.size)));
  const rects = squarify(areas.map((a) => a.weight), aspect);
  return rects.map((rect, i) => ({ ...rect, child: entries[i], shrunk: areas[i].shrunk }));
}

export default function Treemap(props: TreemapProps) {
  const { rootNodeId, entries, hideHidden, colorScheme, refreshTick, zoomTarget, onOpenFolder } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [hover, setHover] = useState<{ child: TreeNodeChild; x: number; y: number } | null>(null);
  const [hoverPath, setHoverPath] = useState<{ nodeId: number; path: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoomLabel, setZoomLabel] = useState(1);

  // What changes without a re-render: the canvas is drawn from this.
  const [s] = useState(() => ({
    size: { w: 0, h: 0 },
    view: { scale: 1, tx: 0, ty: 0 } as View,
    animation: null as { from: View; to: View; start: number } | null,
    highlight: null as { nodeId: number; start: number } | null,
    children: new Map<number, TreeNodeChild[]>(),
    layouts: new Map<number, Layout>(),
    complete: new Set<number>(), // folders whose `children` are final
    loading: new Set<number>(),
    reload: new Set<number>(), // to load once more when the current load ends
    folded: new Set<number>(),
    drag: null as { x: number; y: number; view: View } | null,
    frame: 0,
    hoverTimer: 0,
    clickTimer: 0,
  }));

  // Always the draw function of the latest render, for frames requested by an earlier one.
  const drawRef = useRef(draw);
  drawRef.current = draw;

  function requestDraw() {
    s.frame ||= requestAnimationFrame(() => {
      s.frame = 0;
      drawRef.current();
    });
  }

  async function loadChildren(nodeId: number) {
    if (s.loading.has(nodeId)) return;
    s.loading.add(nodeId);
    try {
      const { children, complete } = await getFolder(nodeId);
      s.children.set(nodeId, children);
      if (complete) s.complete.add(nodeId);
      s.layouts.delete(nodeId);
      requestDraw();
    } catch {
      // Drawn as a closed folder; the next frame that wants the children tries again.
    } finally {
      s.loading.delete(nodeId);
      if (s.reload.delete(nodeId)) loadChildren(nodeId);
    }
  }

  function slotsFor(nodeId: number, aspect: number): Slot[] {
    const bucket = aspectBucket(aspect);
    let layout = s.layouts.get(nodeId);
    if (!layout || layout.aspectBucket !== bucket || layout.hideHidden !== hideHidden) {
      const visible = visibleEntries(s.children.get(nodeId) ?? [], hideHidden);
      layout = { slots: layoutSlots(visible, aspect), aspectBucket: bucket, hideHidden };
      s.layouts.set(nodeId, layout);
    }
    return layout.slots;
  }

  /** Calls `visit` for every tile on screen, parents before their children. */
  function walk(visit: (tile: Tile) => void, load = false) {
    const { w: cw, h: ch } = s.size;
    if (cw <= 0 || ch <= 0) return;

    const recurse = (nodeId: number, px: number, py: number, pw: number, ph: number, depth: number) => {
      if (depth > MAX_DEPTH || pw < MIN_TILE_PX || ph < MIN_TILE_PX) return;
      for (const slot of slotsFor(nodeId, pw / ph)) {
        const { child, shrunk } = slot;
        const x = px + slot.x * pw;
        const y = py + slot.y * ph;
        const w = slot.w * pw;
        const h = slot.h * ph;
        // Skipping everything off-canvas is what keeps deep zoom cheap.
        if (x + w < 0 || y + h < 0 || x > cw || y > ch) continue;
        if (w < MIN_TILE_PX || h < MIN_TILE_PX) continue;

        const min = child.isAggregate ? AGGREGATE_EXPAND_MIN : EXPAND_MIN;
        const folded = s.folded.has(child.nodeId);
        const wantsChildren = isExpandable(child) && !folded && w >= min.w && h >= min.h;
        const expanded = wantsChildren && s.children.has(child.nodeId);

        visit({ child, x, y, w, h, depth, shrunk, expanded, folded });

        if (expanded) recurse(child.nodeId, x + 2, y + HEADER_H, w - 4, h - HEADER_H - 2, depth + 1);
        else if (wantsChildren && load) loadChildren(child.nodeId);
      }
    };

    const { scale, tx, ty } = s.view;
    recurse(rootNodeId, tx, ty, cw * scale, ch * scale, 0);
  }

  function draw() {
    const canvas = canvasRef.current;
    const { w, h } = s.size;
    if (!canvas || w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const pixelW = Math.round(w * dpr);
    const pixelH = Math.round(h * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }

    const now = performance.now();
    if (s.animation) {
      const { from, to, start } = s.animation;
      const t = Math.min(1, (now - start) / ANIMATION_MS);
      const eased = 1 - (1 - t) ** 5;
      const mix = (a: number, b: number) => a + (b - a) * eased;
      s.view = { scale: mix(from.scale, to.scale), tx: mix(from.tx, to.tx), ty: mix(from.ty, to.ty) };
      if (t >= 1) s.animation = null;
    }

    let glow = 0;
    if (s.highlight) {
      glow = Math.max(0, 1 - (now - s.highlight.start) / HIGHLIGHT_MS);
      if (glow === 0) s.highlight = null;
    }

    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    walk((tile) => drawTile(ctx, tile, colorScheme, tile.child.nodeId === s.highlight?.nodeId ? glow : 0), true);

    if (s.animation || s.highlight) requestDraw();
  }

  /** The deepest tile at the pointer that passes `accept`. */
  function tileAt(e: MouseEvent, accept: (tile: Tile, y: number) => boolean = () => true): Tile | undefined {
    const rect = containerRef.current!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    let found: Tile | undefined;
    walk((tile) => {
      const { x, y, w, h } = tile;
      if (px >= x && px <= x + w && py >= y && py <= y + h && accept(tile, py)) found = tile;
    });
    return found;
  }

  // --- view -------------------------------------------------------------------

  /** The view that scales by `factor` and brings what is at (fromX, fromY) to (toX, toY). It is
   *  clamped so that the root always covers the canvas. */
  function zoomedView(factor: number, fromX: number, fromY: number, toX = fromX, toY = fromY): View {
    const { w, h } = s.size;
    const { scale: old, tx, ty } = s.view;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, old * factor));
    const k = scale / old;
    return {
      scale,
      tx: Math.min(0, Math.max(w - w * scale, toX - (fromX - tx) * k)),
      ty: Math.min(0, Math.max(h - h * scale, toY - (fromY - ty) * k)),
    };
  }

  function jumpTo(view: View) {
    s.view = view;
    s.animation = null;
    setZoomLabel(view.scale);
    requestDraw();
  }

  function animateTo(view: View) {
    s.animation = { from: s.view, to: view, start: performance.now() };
    setZoomLabel(view.scale);
    requestDraw();
  }

  function zoomToTile({ child, x, y, w, h }: Tile) {
    const margin = 0.88;
    const factor = margin * Math.min(s.size.w / w, s.size.h / h);
    s.highlight = { nodeId: child.nodeId, start: performance.now() };
    animateTo(zoomedView(factor, x + w / 2, y + h / 2, s.size.w / 2, s.size.h / 2));
  }

  // --- effects ----------------------------------------------------------------

  useEffect(() => {
    s.children.set(rootNodeId, entries);
    s.layouts.delete(rootNodeId);
    requestDraw();
  }, [entries]);

  // Fetch the subfolders that the scan had not finished again. The last tick comes after the
  // scan, so a load that is still under way then may be out of date.
  useEffect(() => {
    for (const nodeId of s.children.keys()) {
      if (nodeId === rootNodeId || s.complete.has(nodeId)) continue;
      if (s.loading.has(nodeId)) s.reload.add(nodeId);
      else loadChildren(nodeId);
    }
  }, [refreshTick]);

  useEffect(requestDraw, [hideHidden, colorScheme]);

  useEffect(() => {
    if (zoomTarget === null) return;
    walk((tile) => {
      if (tile.child.nodeId === zoomTarget) zoomToTile(tile);
    });
  }, [zoomTarget, hideHidden]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      s.size = { w: entry.contentRect.width, h: entry.contentRect.height };
      requestDraw();
    });
    observer.observe(containerRef.current!);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(s.frame);
      clearTimeout(s.hoverTimer);
      clearTimeout(s.clickTimer);
    };
  }, []);

  // --- interaction ------------------------------------------------------------

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current!.getBoundingClientRect();
    jumpTo(zoomedView(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top));
  };

  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    s.drag = { x: e.clientX, y: e.clientY, view: s.view };
    setDragging(true);
  };

  const endDrag = () => {
    s.drag = null;
    setDragging(false);
  };

  const onMouseMove = (e: MouseEvent) => {
    if (s.drag) {
      const { x, y, view } = s.drag;
      s.view = view;
      jumpTo(zoomedView(1, x, y, e.clientX, e.clientY));
      setHover(null);
      return;
    }

    const child = tileAt(e)?.child;
    clearTimeout(s.hoverTimer);
    setHover(child ? { child, x: e.clientX, y: e.clientY } : null);
    if (!child || child.isAggregate || hoverPath?.nodeId === child.nodeId) return;
    s.hoverTimer = window.setTimeout(() => {
      getPath(child.nodeId).then(
        (path) => setHoverPath({ nodeId: child.nodeId, path }),
        () => {}, // the tooltip keeps its "…"
      );
    }, HOVER_PATH_DELAY_MS);
  };

  const onMouseLeave = () => {
    endDrag();
    clearTimeout(s.hoverTimer);
    setHover(null);
  };

  // A click opens a folder whatever its size on screen, so small folders that never grow big
  // enough to expand in place are reachable too. The first click of a double click looks the
  // same, so opening waits briefly for a second one.
  const onClick = (e: MouseEvent) => {
    const tile = tileAt(e);
    if (!tile) return;
    clearTimeout(s.clickTimer);
    s.clickTimer = window.setTimeout(() => {
      const { child } = tile;
      if (child.isAggregate) zoomToTile(tile);
      // Symlinked folders are never scanned into and would look empty.
      else if (child.isDir && !child.isArchive && !child.isSymlink) onOpenFolder(child);
    }, DOUBLE_CLICK_MS);
  };

  const onDblClick = (e: MouseEvent) => {
    clearTimeout(s.clickTimer);
    const tile = tileAt(e);
    if (!tile) return;
    if (isExpandable(tile.child)) {
      s.folded.delete(tile.child.nodeId);
      zoomToTile(tile);
    } else if (!tile.child.isAggregate) {
      openFile(tile.child.nodeId);
    }
  };

  // Right click folds a folder by its header, or unfolds a folded one anywhere on its tile.
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    const tile = tileAt(
      e,
      (t, y) =>
        isExpandable(t.child) && !t.child.isAggregate && (t.folded || (t.expanded && y <= t.y + HEADER_H + 4)),
    );
    if (!tile) return;
    const { nodeId } = tile.child;
    if (!s.folded.delete(nodeId)) s.folded.add(nodeId);
    requestDraw();
  };

  const zoomed = zoomLabel >= 1.01;

  return (
    <div class={styles.treemap} ref={containerRef}>
      <canvas
        ref={canvasRef}
        class={styles.canvas}
        style={{ cursor: dragging ? "grabbing" : "default" }}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseUp={endDrag}
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onDblClick={onDblClick}
      />

      <div class={styles.zoom}>
        {zoomed ? (
          <>
            {zoomLabel.toFixed(1)}×
            <Button size="1" variant="soft" color="gray" onClick={() => animateTo({ scale: 1, tx: 0, ty: 0 })}>
              Reset
            </Button>
          </>
        ) : (
          "scroll to zoom · drag to pan · click to open · right-click header to fold · double-click to zoom in"
        )}
      </div>

      {hover && !dragging && (
        <TileTooltip {...hover} path={hoverPath?.nodeId === hover.child.nodeId ? hoverPath.path : "…"} />
      )}
    </div>
  );
}

/** Follows the pointer. The tiles are drawn on a canvas, so a Radix tooltip has nothing to attach to. */
function TileTooltip({ child, x, y, path }: { child: TreeNodeChild; x: number; y: number; path: string }) {
  const kind = child.isArchive ? "Archive" : child.isDir ? "Folder" : "File";
  return (
    <Card className={styles.tooltip} style={{ left: `${x + 16}px`, top: `${y + 16}px` }}>
      <Text as="div" size="2" weight="bold">
        {child.name}
      </Text>
      <Text as="div" size="1">
        {sizeLabel(child)} · {kind}
      </Text>
      {!child.isAggregate && (
        <Text as="div" size="1" color="gray">
          {path}
        </Text>
      )}
    </Card>
  );
}
