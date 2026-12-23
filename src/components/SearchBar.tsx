import { CommandPalette } from "@md/ui";
import type { TreeNodeChild } from "../aerogel-types";
import { humanSize } from "../lib/tree";
import { Icon } from "./Icon";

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
          class={`search-trigger-btn ${isOpen ? "search-trigger-btn--active" : ""}`}
          onClick={toggle}
          title="Quick search in current folder (⌘F / Ctrl+F)"
          aria-label="Search"
        >
          <Icon name="search" class="search-trigger-btn__icon" />
          <span class="search-trigger-btn__text">Search</span>
          <kbd class="ui-kbd">⌘F</kbd>
        </button>
      )}
      renderItem={(item) => (
        <>
          <span class="search-popup__item-type" aria-hidden="true">
            {item.isArchive ? "📦" : <Icon name={item.isDir ? "folder" : "file"} class="search-popup__item-svg" />}
          </span>
          <span class="search-popup__item-name">{item.name}</span>
          <span class="search-popup__item-size">{humanSize(item.size)}</span>
        </>
      )}
    />
  );
}
