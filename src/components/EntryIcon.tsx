import { Folder } from "lucide-preact";
import type { TreeNodeChild } from "../aerogel-types";
import { fileKind } from "../lib/fileKinds";

export default function EntryIcon({ entry }: { entry: TreeNodeChild }) {
  if (entry.isArchive) return <span>📦</span>;
  if (entry.isDir || entry.isAggregate) return <Folder size={13} fill="currentColor" />;
  return <span>{fileKind(entry.name).emoji}</span>;
}
