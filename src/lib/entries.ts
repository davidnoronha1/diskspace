import { bridge, tryBridge } from "../aerogel-types";

/** Dot-prefixed, the Unix convention. The scanner carries no per-platform hidden
 *  attribute, so the name is what we have — which is also what `ls` goes by. */
export function isHiddenName(name: string): boolean {
  return name.startsWith(".");
}

export async function openNodeWithDefaultApp(nodeId: number): Promise<{ ok: boolean; error?: string }> {
  const pathRes = await tryBridge(bridge.getNodePath({ nodeId }));
  if (!pathRes.ok) return { ok: false, error: pathRes.error };
  if (!pathRes.data.ok || !pathRes.data.path) return { ok: false, error: "Path not found" };
  const openRes = await tryBridge(bridge.openWithDefaultApp({ path: pathRes.data.path }));
  if (!openRes.ok) return { ok: false, error: openRes.error };
  return { ok: openRes.data.ok, error: openRes.data.error };
}
