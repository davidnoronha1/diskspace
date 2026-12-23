export interface FileKind {
  emoji: string;
  /** Tile color in the "File Types" color scheme. */
  color: string;
}

const KINDS: [extensions: string, kind: FileKind][] = [
  ["png jpg jpeg gif webp svg ico bmp tiff heic raw psd", { emoji: "🖼️", color: "#10b981" }],
  ["mp4 mkv mov avi webm flv wmv m4v m2ts mts", { emoji: "🎬", color: "#8b5cf6" }],
  ["mp3 wav flac aac ogg m4a wma opus", { emoji: "🎵", color: "#ec4899" }],
  ["zip tar gz bz2 7z rar xz zst tgz cab", { emoji: "📦", color: "#f59e0b" }],
  [
    "js ts tsx jsx zig c cpp h hpp rs go py rb php java kt swift json html css scss sh bash yml yaml toml xml sql",
    { emoji: "📄", color: "#06b6d4" },
  ],
  ["exe so dylib dll bin app o a elf", { emoji: "📄", color: "#ef4444" }],
  ["pdf doc docx txt md rtf csv xlsx xls pptx epub", { emoji: "📝", color: "#3b82f6" }],
  ["iso img dmg vmdk qcow2 vdi", { emoji: "📄", color: "#eab308" }],
];

const OTHER: FileKind = { emoji: "📄", color: "#52525b" };

const BY_EXTENSION = new Map(KINDS.flatMap(([exts, kind]) => exts.split(" ").map((ext) => [ext, kind] as const)));

export function fileKind(name: string): FileKind {
  return BY_EXTENSION.get(name.split(".").pop()!.toLowerCase()) ?? OTHER;
}
