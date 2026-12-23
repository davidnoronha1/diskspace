import { useEffect, useState } from "preact/hooks";
import type { TreeNodeChild } from "../aerogel-types";
import { fileKind } from "../lib/fileKinds";
import { getChildren, humanSize, openFile, totalSize, visibleEntries, type Crumb } from "../lib/tree";
import { Icon } from "./Icon";

const MIN_WIDTH = 200;
const MAX_WIDTH = 600;

export interface SidebarProps {
  /** From the scanned root to the open folder. */
  trail: Crumb[];
  refreshTick: number;
  scanning: boolean;
  hideHidden: boolean;
  /** Opens the folder at the end of `trail`, optionally zooming to one of its entries. */
  onNavigate: (trail: Crumb[], zoomTo?: number) => void;
  onClose: () => void;
}

/** What every row needs to know about the whole tree. */
interface TreeState {
  openNodeId: number;
  expanded: Set<number>;
  children: Record<number, TreeNodeChild[]>;
  hideHidden: boolean;
  toggle: (nodeId: number) => void;
  openFolder: (trail: Crumb[]) => void;
  showFile: (nodeId: number, parentTrail: Crumb[]) => void;
}

/** Largest first, with the "N smaller items" row last. */
function bySize(a: TreeNodeChild, b: TreeNodeChild): number {
  return Number(a.isAggregate) - Number(b.isAggregate) || b.size - a.size || a.name.localeCompare(b.name);
}

function TreeRow({ node, parentTrail, tree }: { node: TreeNodeChild; parentTrail: Crumb[]; tree: TreeState }) {
  const { nodeId, name, size } = node;
  const depth = parentTrail.length;
  const isFolder = node.isDir || node.isAggregate;
  const isContainer = isFolder || node.isArchive;
  const isExpanded = isContainer && tree.expanded.has(nodeId);
  const trail = [...parentTrail, { nodeId, name }];

  const children = tree.children[nodeId];
  const visible = isExpanded && children ? visibleEntries(children, tree.hideHidden).toSorted(bySize) : [];
  const notePadding = { paddingLeft: `${(depth + 1) * 14 + 20}px` };

  return (
    <div class="sidebar-tree-branch">
      <div
        class={`sidebar-tree-item ${nodeId === tree.openNodeId ? "sidebar-tree-item--selected" : ""}`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        onClick={() => (isContainer ? tree.openFolder(trail) : tree.showFile(nodeId, parentTrail))}
        onDblClick={() => !isContainer && openFile(nodeId)}
        title={`${name} (${humanSize(size)})\n${isContainer ? "Click to open/expand" : "Click to view in parent folder, Double-click to open"}`}
      >
        <span class="sidebar-tree-item__arrow">
          {isContainer && (
            <button
              class="sidebar-tree-item__toggle-btn"
              onClick={(e) => {
                e.stopPropagation();
                tree.toggle(nodeId);
              }}
              aria-label={isExpanded ? "Collapse" : "Expand"}
            >
              <Icon
                name="chevronRight"
                class={`sidebar-tree-item__chevron ${isExpanded ? "sidebar-tree-item__chevron--expanded" : ""}`}
              />
            </button>
          )}
        </span>
        <span class="sidebar-tree-item__icon">
          {isFolder && !node.isArchive ? (
            <Icon name="folderFilled" class="sidebar-tree-item__folder-svg" />
          ) : (
            <span class="sidebar-tree-item__file-emoji">{node.isArchive ? "📦" : fileKind(name).emoji}</span>
          )}
        </span>
        <span class="sidebar-tree-item__name">{name}</span>
        <span class="sidebar-tree-item__size">{humanSize(size)}</span>
      </div>

      {isExpanded && !children && (
        <div class="sidebar-tree-loading" style={notePadding}>
          {node.isArchive ? "Loading archive contents..." : "Loading..."}
        </div>
      )}
      {isExpanded && children && visible.length === 0 && (
        <div class="sidebar-tree-empty" style={notePadding}>
          {node.complete ? "(empty)" : "Scanning..."}
        </div>
      )}
      {visible.map((child) => (
        <TreeRow key={child.nodeId} node={child} parentTrail={trail} tree={tree} />
      ))}
    </div>
  );
}

export default function Sidebar({ trail, refreshTick, scanning, hideHidden, onNavigate, onClose }: SidebarProps) {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([0]));
  const [children, setChildren] = useState<Record<number, TreeNodeChild[]>>({});
  const [width, setWidth] = useState(300);

  const expand = (ids: number[]) =>
    setExpanded((prev) => (ids.every((id) => prev.has(id)) ? prev : new Set([...prev, ...ids])));

  // Keep the open folder and its ancestors expanded.
  useEffect(() => expand(trail.map((c) => c.nodeId)), [trail]);

  useEffect(() => {
    for (const id of expanded) {
      getChildren(id).then(
        (loaded) => setChildren((prev) => ({ ...prev, [id]: loaded })),
        // Keep what was shown before; a node that never loaded shows as empty.
        () => setChildren((prev) => ({ ...prev, [id]: prev[id] ?? [] })),
      );
    }
  }, [expanded, refreshTick]);

  const tree: TreeState = {
    openNodeId: trail[trail.length - 1].nodeId,
    expanded,
    children,
    hideHidden,
    toggle: (nodeId) =>
      setExpanded((prev) => {
        const next = new Set(prev);
        if (!next.delete(nodeId)) next.add(nodeId);
        return next;
      }),
    openFolder: (next) => {
      expand([next[next.length - 1].nodeId]);
      onNavigate(next);
    },
    showFile: (nodeId, parentTrail) => onNavigate(parentTrail, nodeId),
  };

  const root: TreeNodeChild = {
    nodeId: 0,
    name: trail[0].name,
    size: totalSize(children[0] ?? []),
    isDir: true,
    isSymlink: false,
    complete: !scanning,
    isAggregate: false,
    isArchive: false,
  };

  return (
    <aside class="app-sidebar" style={{ width: `${width}px` }}>
      <div class="sidebar__header">
        <div class="sidebar__header-left">
          <Icon name="tree" class="sidebar__header-icon" />
          <span class="sidebar__title">File Tree</span>
          <span class="sidebar__badge" title="Sorted by size">
            by size
          </span>
        </div>
        <button class="sidebar__close-btn" onClick={onClose} title="Close sidebar" aria-label="Close sidebar">
          <Icon name="close" size={12} />
        </button>
      </div>

      <div class="sidebar__tree-container">
        <TreeRow node={root} parentTrail={[]} tree={tree} />
      </div>

      <div
        class="sidebar__resize-handle"
        title="Drag to resize sidebar"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const left = e.currentTarget.parentElement!.getBoundingClientRect().left;
          setWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, e.clientX - left)));
        }}
      />
    </aside>
  );
}
