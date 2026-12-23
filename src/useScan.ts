import { useEffect, useRef, useState } from "preact/hooks";
import { bridge } from "./aerogel-types";
import { errorText } from "./lib/tree";

// startScan's promise only resolves once the whole walk is done and the native side reports
// no progress, so the tree fills in live by refetching what is on screen on this timer.
// get_tree_node is safe to call during a scan (see the mutex in native/src/scan.c).
const REFRESH_INTERVAL_MS = 500;

export function useScan() {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");
  // Bumped whenever the visible tree nodes should be fetched again.
  const [refreshTick, setRefreshTick] = useState(0);
  // Starting a scan replaces a running one, whose result no longer matters.
  const latest = useRef(0);
  const refresh = () => setRefreshTick((t) => t + 1);

  useEffect(() => {
    if (!scanning) return;
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [scanning]);

  const startScan = async (path: string) => {
    const id = ++latest.current;
    setScanError("");
    setScanning(true);
    refresh();
    let error = "";
    try {
      const { ok } = await bridge.startScan({ path });
      if (!ok) error = "Failed to scan directory";
    } catch (err) {
      error = errorText(err);
    }
    if (id !== latest.current) return;
    setScanError(error);
    setScanning(false);
    refresh();
  };

  return { scanning, scanError, refreshTick, startScan };
}
