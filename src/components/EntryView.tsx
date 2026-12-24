import { StartCard } from "@aerogel/ui";
import { Button, Callout, Flex, Text, TextField } from "@radix-ui/themes";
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

function Recents({ paths, onOpen }: { paths: string[]; onOpen: (path: string) => void }) {
  return (
    <Flex direction="column" gap="4">
      {paths.map((path) => (
        <Button key={path} variant="ghost" color="gray" style={{ justifyContent: "flex-start" }} onClick={() => onOpen(path)}>
          <Text truncate>{path}</Text>
        </Button>
      ))}
    </Flex>
  );
}

function PathForm({ onSubmit }: { onSubmit: (path: string) => void }) {
  const [path, setPath] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(path);
      }}
    >
      <Text size="2" color="gray">
        No native folder picker is available on this system (tried zenity/kdialog).
      </Text>
      <Flex gap="2" mt="2">
        <Flex asChild flexGrow="1">
          <TextField.Root placeholder="/path/to/scan" value={path} onInput={(e) => setPath(e.currentTarget.value)} />
        </Flex>
        <Button variant="soft">Scan</Button>
      </Flex>
    </form>
  );
}

export default function EntryView({ onScan }: { onScan: (path: string) => void }) {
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
    <Flex align="center" justify="center" height="100vh">
      <StartCard
        title="diskspace"
        subtitle="Pick a folder to scan and visualize as a treemap."
        actions={
          <Button onClick={pick} loading={pickerBusy}>
            Choose Folder…
          </Button>
        }
        recents={recents.length > 0 && <Recents paths={recents} onOpen={scan} />}
        error={
          error && (
            <Callout.Root color="red" size="1" role="alert">
              <Callout.Text>{error}</Callout.Text>
            </Callout.Root>
          )
        }
      >
        {pickerUnavailable && <PathForm onSubmit={scan} />}
      </StartCard>
    </Flex>
  );
}
