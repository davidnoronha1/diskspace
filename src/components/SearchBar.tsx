import { useEvent } from "@aerogel/ui";
import { Button, Flex, Kbd, Popover, Text, TextField } from "@radix-ui/themes";
import { Command } from "cmdk";
import { Search } from "lucide-preact";
import { useState } from "preact/hooks";
import type { TreeNodeChild } from "../aerogel-types";
import { humanSize } from "../lib/tree";
import EntryIcon from "./EntryIcon";
import styles from "./SearchBar.module.css";

const MAX_RESULTS = 10;

export interface SearchBarProps {
  /** The entries of the open folder. */
  entries: TreeNodeChild[];
  onSelect: (nodeId: number) => void;
}

function SearchPanel({ entries, onSelect }: SearchBarProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  // Filtered here and not by cmdk, which would render every entry of a big folder.
  const results = entries.filter((e) => !e.isAggregate && e.name.toLowerCase().includes(q)).slice(0, MAX_RESULTS);

  return (
    <Command shouldFilter={false} loop label="Search the open folder">
      <Command.Input asChild value={query} onValueChange={setQuery}>
        <TextField.Root placeholder="Type to search entries in view..." />
      </Command.Input>
      <Command.List className={styles.results}>
        <Command.Empty className={styles.item}>No matching files or folders</Command.Empty>
        {results.map((entry) => (
          <Command.Item
            key={entry.nodeId}
            value={String(entry.nodeId)}
            className={styles.item}
            onSelect={() => onSelect(entry.nodeId)}
          >
            <Flex align="center" gap="2">
              <EntryIcon entry={entry} />
              <Text truncate>{entry.name}</Text>
              <Text size="1" color="gray" wrap="nowrap" ml="auto">
                {humanSize(entry.size)}
              </Text>
            </Flex>
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
}

export default function SearchBar({ entries, onSelect }: SearchBarProps) {
  const [open, setOpen] = useState(false);

  useEvent(window, "keydown", (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || !["f", "k"].includes(e.key.toLowerCase())) return;
    e.preventDefault();
    setOpen(!open);
  });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button variant="surface" color="gray" title="Search the open folder (Ctrl+F or Ctrl+K)">
          <Search size={14} /> Search <Kbd>Ctrl F</Kbd>
        </Button>
      </Popover.Trigger>
      <Popover.Content size="1" width="380px" align="end">
        <SearchPanel
          entries={entries}
          onSelect={(nodeId) => {
            setOpen(false);
            onSelect(nodeId);
          }}
        />
      </Popover.Content>
    </Popover.Root>
  );
}
