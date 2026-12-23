import { useCallback, useState } from "react";
import { bridge, tryBridge } from "../aerogel-types";

// Mirrors the status values in native/src/schema.h.
const PICK_FOLDER_STATUS = ["OK", "CANCELLED", "UNAVAILABLE", "ERROR"] as const;

const RECENT_PATHS_KEY = "diskspace.recentPaths";
const MAX_RECENTS = 5;

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_PATHS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function pushRecent(path: string): void {
  const recents = [path, ...loadRecents().filter((p) => p !== path)].slice(0, MAX_RECENTS);
  try {
    localStorage.setItem(RECENT_PATHS_KEY, JSON.stringify(recents));
  } catch {
    // best-effort only
  }
}

export interface EntryViewProps {
  onScan: (path: string) => void;
}

export default function EntryView({ onScan }: EntryViewProps) {
  const [manualPath, setManualPath] = useState("");
  const [pickerUnavailable, setPickerUnavailable] = useState(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lazy initializer, not an effect + setState: localStorage reads are synchronous
  // and local to this component, so there's no external subscription to set up.
  const [recents, setRecents] = useState<string[]>(loadRecents);

  const scan = useCallback(
    (path: string) => {
      const trimmed = path.trim();
      if (!trimmed) return;
      pushRecent(trimmed);
      setRecents(loadRecents());
      onScan(trimmed);
    },
    [onScan],
  );

  const handlePick = useCallback(async () => {
    setPickerBusy(true);
    setError(null);
    try {
      const res = await tryBridge(bridge.pickFolder());
      if (!res.ok) {
        setError(res.error || "Folder picker failed");
        return;
      }
      const status = PICK_FOLDER_STATUS[res.data.result] ?? "ERROR";
      if (status === "OK") {
        scan(res.data.path);
      } else if (status === "CANCELLED") {
        // user backed out — do nothing
      } else if (status === "UNAVAILABLE") {
        setPickerUnavailable(true);
      } else {
        setError(res.data.error || "Folder picker failed");
      }
    } finally {
      setPickerBusy(false);
    }
  }, [scan]);

  return (
    <div className="entry-view">
      <h1 className="entry-view__title">diskspace</h1>
      <p className="entry-view__subtitle">Pick a folder to scan and visualize as a treemap.</p>

      <div className="entry-view__actions">
        <button onClick={handlePick} disabled={pickerBusy}>
          {pickerBusy ? "Opening picker…" : "Choose Folder…"}
        </button>
      </div>

      {pickerUnavailable && (
        <div className="entry-view__manual">
          <p>No native folder picker is available on this system (tried zenity/kdialog).</p>
          <div className="entry-view__manual-row">
            <input
              type="text"
              placeholder="/path/to/scan"
              value={manualPath}
              onChange={(e) => setManualPath(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && scan(manualPath)}
            />
            <button onClick={() => scan(manualPath)}>Scan</button>
          </div>
        </div>
      )}

      {error && <p className="entry-view__error">{error}</p>}

      {recents.length > 0 && (
        <div className="entry-view__recents">
          <div className="entry-view__recents-title">Recent</div>
          <ul>
            {recents.map((p) => (
              <li key={p}>
                <button className="entry-view__recent-item" onClick={() => scan(p)}>
                  {p}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
