import { TreeBranch } from "@aerogel/ui";
import { Box, Text } from "@radix-ui/themes";
import { useEffect, useState } from "preact/hooks";
import type { TreeNodeChild } from "../aerogel-types";
import { getChildren, humanSize, openFile, totalSize, visibleEntries, type Crumb } from "../lib/tree";
import EntryIcon from "./EntryIcon";
import styles from "./Sidebar.module.css";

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
}

/** What every row needs to know about the whole tree. */
interface TreeState {
  openNodeId: number;
  expanded: Set<number>;
  children: Record<number, TreeNodeChild[]>;
  hideHidden: boolean;
  toggle: (nodeId: number) => void;
  onNavigate: SidebarProps["onNavigate"];
}

/** Largest first, with the "N smaller items" row last. */
function bySize(a: TreeNodeChild, b: TreeNodeChild): number {
  return Number(a.isAggregate) - Number(b.isAggregate) || b.size - a.size || a.name.localeCompare(b.name);
}

interface RowProps {
  node: TreeNodeChild;
  parentTrail: Crumb[];
  tree: TreeState;
}

function FileRow({ node, parentTrail, tree }: RowProps) {
  return (
    <TreeBranch
      label={node.name}
      icon={<EntryIcon entry={node} />}
      badge={humanSize(node.size)}
      title={`${node.name}\nClick to view in parent folder, double-click to open`}
      onClick={() => tree.onNavigate(parentTrail, node.nodeId)}
      onDblClick={() => openFile(node.nodeId)}
    />
  );
}

function FolderRow({ node, parentTrail, tree }: RowProps) {
  const { nodeId, name } = node;
  const trail = [...parentTrail, { nodeId, name }];
  const expanded = tree.expanded.has(nodeId);
  return (
    <TreeBranch
      label={name}
      icon={<EntryIcon entry={node} />}
      badge={humanSize(node.size)}
      title={name}
      selected={nodeId === tree.openNodeId}
      expanded={expanded}
      onToggle={() => tree.toggle(nodeId)}
      onClick={() => tree.onNavigate(trail)}
    >
      {expanded && <FolderContents node={node} parentTrail={trail} tree={tree} />}
    </TreeBranch>
  );
}

function FolderContents({ node, parentTrail, tree }: RowProps) {
  const children = tree.children[node.nodeId];
  const visible = visibleEntries(children ?? [], tree.hideHidden).toSorted(bySize);
  if (visible.length === 0) {
    return (
      <Text size="1" color="gray" ml="5">
        {!children ? "Loading…" : node.complete ? "(empty)" : "Scanning…"}
      </Text>
    );
  }
  return visible.map((child) => {
    const Row = child.isDir || child.isAggregate || child.isArchive ? FolderRow : FileRow;
    return <Row key={child.nodeId} node={child} parentTrail={parentTrail} tree={tree} />;
  });
}

export default function Sidebar({ trail, refreshTick, scanning, hideHidden, onNavigate }: SidebarProps) {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([0]));
  const [children, setChildren] = useState<Record<number, TreeNodeChild[]>>({});
  const [width, setWidth] = useState(300);

  // Keep the open folder and its ancestors expanded.
  useEffect(() => {
    const ids = new Set(trail.map((c) => c.nodeId));
    setExpanded((prev) => (ids.isSubsetOf(prev) ? prev : prev.union(ids)));
  }, [trail]);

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
    toggle: (nodeId) => setExpanded((prev) => prev.symmetricDifference(new Set([nodeId]))),
    onNavigate,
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
    <aside class={styles.sidebar} style={{ width: `${width}px` }}>
      <Box height="100%" overflowY="auto" p="2">
        <FolderRow node={root} parentTrail={[]} tree={tree} />
      </Box>
      <div
        class={styles.resizeHandle}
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
