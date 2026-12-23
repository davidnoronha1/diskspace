import { useEffect, useRef, useState } from "preact/hooks";
import type { TreeNodeChild } from "../aerogel-types";
import { humanSize } from "../lib/tree";
import { Icon } from "./Icon";
import { useDismiss } from "./useDismiss";

export interface SearchBarProps {
  /** The entries of the open folder. */
  entries: TreeNodeChild[];
  onSelect: (nodeId: number) => void;
}

export default function SearchBar({ entries, onSelect }: SearchBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = () => setIsOpen(false);
  const toggle = () => {
    setQuery("");
    setSelected(0);
    setIsOpen((open) => !open);
  };
  const ref = useDismiss(isOpen, close);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "f" || e.key === "k")) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const q = query.toLowerCase();
  const results = query.trim()
    ? entries.filter((c) => !c.isAggregate && c.name.toLowerCase().includes(q)).slice(0, 10)
    : entries.slice(0, 8);

  const select = (item: TreeNodeChild) => {
    onSelect(item.nodeId);
    close();
  };

  const onInputKeyDown = (e: KeyboardEvent) => {
    const count = Math.max(1, results.length);
    if (e.key === "ArrowDown") setSelected((selected + 1) % count);
    else if (e.key === "ArrowUp") setSelected((selected - 1 + count) % count);
    else if (e.key === "Enter") {
      if (results[selected]) select(results[selected]);
    } else return;
    e.preventDefault();
  };

  return (
    <div class="search-bar-container" ref={ref}>
      <button
        class={`search-trigger-btn ${isOpen ? "search-trigger-btn--active" : ""}`}
        onClick={toggle}
        title="Quick search in current folder (⌘F / Ctrl+F)"
        aria-label="Search"
      >
        <Icon name="search" class="search-trigger-btn__icon" />
        <span class="search-trigger-btn__text">Search</span>
        <kbd class="search-trigger-btn__shortcut">⌘F</kbd>
      </button>

      {isOpen && (
        <div class="search-popup">
          <div class="search-popup__input-wrap">
            <Icon name="search" class="search-popup__search-icon" />
            <input
              ref={inputRef}
              class="search-popup__input"
              type="text"
              placeholder="Type to search entries in view..."
              value={query}
              onInput={(e) => {
                setQuery(e.currentTarget.value);
                setSelected(0);
              }}
              onKeyDown={onInputKeyDown}
            />
            <span class="search-popup__esc">ESC</span>
          </div>

          <div class="search-popup__results">
            {results.length === 0 && <div class="search-popup__empty">No matching files or folders</div>}
            {results.map((item, i) => (
              <div
                key={item.nodeId}
                class={`search-popup__item ${i === selected ? "search-popup__item--selected" : ""}`}
                onClick={() => select(item)}
                onMouseEnter={() => setSelected(i)}
                title={item.isArchive ? `Archive: ${item.name}` : item.isDir ? `Folder: ${item.name}` : item.name}
              >
                <span class="search-popup__item-type" aria-hidden="true">
                  {item.isArchive ? "📦" : <Icon name={item.isDir ? "folder" : "file"} class="search-popup__item-svg" />}
                </span>
                <span class="search-popup__item-name">{item.name}</span>
                <span class="search-popup__item-size">{humanSize(item.size)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
