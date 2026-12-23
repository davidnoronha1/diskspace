import { useState } from "preact/hooks";
import { bridge } from "../aerogel-types";
import { errorText } from "../lib/tree";

const RECENT_PATHS_KEY = "diskspace.recentPaths";
const MAX_RECENTS = 5;

// The pick_folder_result values in native/src/schema.h.
const PICK_OK = 0;
const PICK_CANCELLED = 1;
const PICK_UNAVAILABLE = 2;

function loadRecents(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_PATHS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export default function EntryView({ onScan }: { onScan: (path: string) => void }) {
  const [manualPath, setManualPath] = useState("");
  const [pickerUnavailable, setPickerUnavailable] = useState(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [error, setError] = useState("");
  const [recents] = useState(loadRecents);

  const scan = (input: string) => {
    const path = input.trim();
    if (!path) return;
    const updated = [path, ...recents.filter((p) => p !== path)].slice(0, MAX_RECENTS);
    localStorage.setItem(RECENT_PATHS_KEY, JSON.stringify(updated));
    onScan(path);
  };

  const pick = async () => {
    setPickerBusy(true);
    setError("");
    try {
      const { result, path, error } = await bridge.pickFolder();
      if (result === PICK_OK) scan(path);
      else if (result === PICK_UNAVAILABLE) setPickerUnavailable(true);
      else if (result !== PICK_CANCELLED) setError(error || "Folder picker failed");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPickerBusy(false);
    }
  };

  return (
    <div class="entry-view">
      <h1 class="entry-view__title">diskspace</h1>
      <p class="entry-view__subtitle">Pick a folder to scan and visualize as a treemap.</p>

      <div class="entry-view__actions">
        <button onClick={pick} disabled={pickerBusy}>
          {pickerBusy ? "Opening picker…" : "Choose Folder…"}
        </button>
      </div>

      {pickerUnavailable && (
        <div class="entry-view__manual">
          <p>No native folder picker is available on this system (tried zenity/kdialog).</p>
          <div class="entry-view__manual-row">
            <input
              type="text"
              placeholder="/path/to/scan"
              value={manualPath}
              onInput={(e) => setManualPath(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Enter" && scan(manualPath)}
            />
            <button onClick={() => scan(manualPath)}>Scan</button>
          </div>
        </div>
      )}

      {error && <p class="entry-view__error">{error}</p>}

      {recents.length > 0 && (
        <div class="entry-view__recents">
          <div class="entry-view__recents-title">Recent</div>
          <ul>
            {recents.map((path) => (
              <li key={path}>
                <button class="entry-view__recent-item" onClick={() => scan(path)}>
                  {path}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
