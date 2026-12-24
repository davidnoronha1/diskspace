import { CommandPalette, cx, Kbd } from "@aerogel/ui";
import type { TreeNodeChild } from "../aerogel-types";
import { humanSize } from "../lib/tree";
import { Icon } from "./Icon";
import styles from "./SearchBar.module.css";

export interface SearchBarProps {
  /** The entries of the open folder. */
  entries: TreeNodeChild[];
  onSelect: (nodeId: number) => void;
}

export default function SearchBar({ entries, onSelect }: SearchBarProps) {
  return (
    <CommandPalette
      items={entries}
      getKey={(item) => item.nodeId}
      filter={(item, q) => !item.isAggregate && item.name.toLowerCase().includes(q.toLowerCase())}
      onSelect={(item) => onSelect(item.nodeId)}
      placeholder="Type to search entries in view..."
      emptyText="No matching files or folders"
      maxResults={10}
      shortcutKeys={["f", "k"]}
      trigger={(isOpen, toggle) => (
        <button
          type="button"
          class={cx(styles.trigger, isOpen && styles.open)}
          onClick={toggle}
          title="Quick search in current folder (⌘F / Ctrl+F)"
          aria-label="Search"
        >
          <Icon name="search" class={styles.triggerIcon} />
          <span>Search</span>
          <Kbd>⌘F</Kbd>
        </button>
      )}
      renderItem={(item) => (
        <>
          <span class={styles.itemType} aria-hidden="true">
            {item.isArchive ? "📦" : <Icon name={item.isDir ? "folder" : "file"} class={styles.itemSvg} />}
          </span>
          <span class={styles.itemName}>{item.name}</span>
          <span class={styles.itemSize}>{humanSize(item.size)}</span>
        </>
      )}
    />
  );
}
