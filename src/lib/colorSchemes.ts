import type { TreeNodeChild } from "../aerogel-types";
import { fileKind } from "./fileKinds";

export type ColorSchemeId =
  | "monochrome"
  | "category"
  | "ocean"
  | "sunset"
  | "neon"
  | "forest";

export interface ColorSchemeDef {
  id: ColorSchemeId;
  label: string;
  description: string;
  previewColors: string[];
}

export const COLOR_SCHEMES: ColorSchemeDef[] = [
  {
    id: "monochrome",
    label: "Monochrome",
    description: "Subtle dark slate and zinc monochrome shades",
    previewColors: ["#202024", "#2e2e33", "#3e3e46", "#4f4f5a"],
  },
  {
    id: "category",
    label: "File Types",
    description: "Color-coded by file category (Media, Code, Archives, Docs)",
    previewColors: ["#8b5cf6", "#06b6d4", "#10b981", "#f59e0b"],
  },
  {
    id: "ocean",
    label: "Ocean",
    description: "Deep oceanic blues, cyans, and teals",
    previewColors: ["#0369a1", "#0891b2", "#06b6d4", "#14b8a6"],
  },
  {
    id: "sunset",
    label: "Sunset",
    description: "Warm crimson, rose, amber, and coral tones",
    previewColors: ["#be123c", "#e11d48", "#ea580c", "#d97706"],
  },
  {
    id: "neon",
    label: "Cyberpunk",
    description: "High-contrast neon pink, violet, electric blue, and lime",
    previewColors: ["#ec4899", "#a855f7", "#3b82f6", "#10b981"],
  },
  {
    id: "forest",
    label: "Forest",
    description: "Natural pine, emerald, moss, and sage greens",
    previewColors: ["#166534", "#15803d", "#22c55e", "#65a30d"],
  },
];

const PALETTES: Record<Exclude<ColorSchemeId, "category">, string[]> = {
  monochrome: ["#18181b", "#202024", "#27272b", "#2e2e33", "#36363c", "#3e3e46", "#464650", "#4f4f5a"],
  ocean: ["#082f49", "#0c4a6e", "#0369a1", "#0284c7", "#0ea5e9", "#0891b2", "#06b6d4", "#14b8a6"],
  sunset: ["#4c0519", "#881337", "#9f1239", "#be123c", "#e11d48", "#c2410c", "#ea580c", "#d97706"],
  neon: ["#831843", "#be185d", "#db2777", "#9333ea", "#6366f1", "#2563eb", "#06b6d4", "#059669"],
  forest: ["#052e16", "#14532d", "#166534", "#15803d", "#16a34a", "#22c55e", "#4d7c0f", "#65a30d"],
};

export function getColorForChild(child: TreeNodeChild, scheme: ColorSchemeId): string {
  if (child.isAggregate) return "#131316";
  if (scheme === "category") return child.isDir ? "#27272a" : fileKind(child.name).color;

  const palette = PALETTES[scheme];
  let h = 0;
  for (let i = 0; i < child.name.length; i++) {
    h = (h * 31 + child.name.charCodeAt(i)) >>> 0;
  }
  return palette[h % palette.length];
}
