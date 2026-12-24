import { Button, Input, StartCard } from "@aerogel/ui";
import { useState } from "preact/hooks";
import { bridge } from "../aerogel-types";
import { errorText } from "../lib/tree";
import styles from "./EntryView.module.css";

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
    <div class={styles.view}>
      <StartCard
        title="diskspace"
        titleId="entry-title"
        subtitle="Pick a folder to scan and visualize as a treemap."
        actions={
          <Button variant="primary" onClick={pick} disabled={pickerBusy}>
            {pickerBusy ? "Opening picker…" : "Choose Folder…"}
          </Button>
        }
        recents={
          recents.length > 0 && (
            <ul class={styles.recentsList}>
              {recents.map((path) => (
                <li key={path}>
                  <button type="button" class={styles.recentItem} onClick={() => scan(path)}>
                    {path}
                  </button>
                </li>
              ))}
            </ul>
          )
        }
        error={error && <p class={styles.error}>{error}</p>}
      >
        {pickerUnavailable && (
          <div class={styles.manual}>
            <p>No native folder picker is available on this system (tried zenity/kdialog).</p>
            <div class={styles.manualRow}>
              <Input
                type="text"
                placeholder="/path/to/scan"
                value={manualPath}
                onInput={(e) => setManualPath(e.currentTarget.value)}
                onKeyDown={(e) => e.key === "Enter" && scan(manualPath)}
              />
              <Button onClick={() => scan(manualPath)}>Scan</Button>
            </div>
          </div>
        )}
      </StartCard>
    </div>
  );
}
