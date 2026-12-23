import { bridge, toPlain, type TreeNodeChild, type TreeNodeChildren } from "../aerogel-types";

/** One step of the path from the scanned root to the open folder. */
export interface Crumb {
  nodeId: number;
  name: string;
}

export const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** What is known of a folder or archive so far; `complete` is false while the scan may still
 *  add to it. Throws when the scanner cannot read it. */
export async function getFolder(nodeId: number): Promise<TreeNodeChildren> {
  const res = await bridge.getTreeNode({ nodeId });
  if (!res.ok) throw new Error(res.error || "Failed to load folder contents");
  return toPlain(res);
}

export const getChildren = async (nodeId: number): Promise<TreeNodeChild[]> => (await getFolder(nodeId)).children;

export async function getPath(nodeId: number): Promise<string> {
  const res = await bridge.getNodePath({ nodeId });
  if (!res.ok || !res.path) throw new Error("Path not found");
  return res.path;
}

/** Opens a file in its default application; a file inside an archive is extracted first. */
export async function openFile(nodeId: number): Promise<void> {
  try {
    const res = await bridge.openWithDefaultApp({ path: await getPath(nodeId) });
    if (!res.ok) throw new Error(res.error);
  } catch (err) {
    console.error("Could not open the file:", err);
  }
}

/** With `hideHidden`, drops dot-prefixed names: the scanner has no per-platform hidden
 *  attribute, so the name is what we go by, like `ls`. */
export function visibleEntries(entries: TreeNodeChild[], hideHidden: boolean): TreeNodeChild[] {
  return hideHidden ? entries.filter((c) => c.isAggregate || !c.name.startsWith(".")) : entries;
}

export const totalSize = (entries: TreeNodeChild[]): number => entries.reduce((sum, c) => sum + c.size, 0);

export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB", "PB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
}

/** The size as shown to the user: ">" marks a folder that is still being scanned. */
export const sizeLabel = (c: TreeNodeChild): string => (c.complete ? "" : ">") + humanSize(c.size);
