import { Button, ProgressBar, Toolbar } from "@aerogel/ui";
import { useEffect, useState } from "preact/hooks";
import type { TreeNodeChild } from "./aerogel-types";
import ColorSchemeSelector from "./components/ColorSchemeSelector";
import EntryView from "./components/EntryView";
import { Icon } from "./components/Icon";
import SearchBar from "./components/SearchBar";
import Sidebar from "./components/Sidebar";
import Treemap from "./components/Treemap";
import { COLOR_SCHEMES, type ColorSchemeId } from "./lib/colorSchemes";
import { errorText, getChildren, humanSize, totalSize, visibleEntries, type Crumb } from "./lib/tree";
import { useScan } from "./useScan";
import styles from "./App.module.css";

const COLOR_SCHEME_KEY = "aerogel:diskspace:colorscheme";

function savedColorScheme(): ColorSchemeId {
  const saved = localStorage.getItem(COLOR_SCHEME_KEY);
  return COLOR_SCHEMES.find((s) => s.id === saved)?.id ?? "monochrome";
}

export default function App() {
  const { scanning, scanError, refreshTick, startScan } = useScan();

  const [rootPath, setRootPath] = useState<string | null>(null);
  // From the scanned root to the open folder, which is the last entry.
  const [trail, setTrail] = useState<Crumb[]>([]);
  const [entries, setEntries] = useState<TreeNodeChild[]>([]);
  const [treeError, setTreeError] = useState("");
  const [zoomTarget, setZoomTarget] = useState<number | null>(null);
  const [hideHidden, setHideHidden] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [colorScheme, setColorScheme] = useState(savedColorScheme);

  const nodeId = trail.at(-1)?.nodeId ?? 0;

  const scan = (path: string) => {
    startScan(path);
    setRootPath(path);
    setTrail([{ nodeId: 0, name: path.replace(/\/+$/, "").split("/").pop() || path }]);
    setEntries([]);
    setTreeError("");
    setZoomTarget(null);
  };

  /** Opens the folder at the end of `next`, optionally zooming to one of its entries. */
  const navigate = async (next: Crumb[], zoomTo: number | null = null) => {
    try {
      // Load before switching, so the treemap never shows one folder's entries under another.
      setEntries(await getChildren(next[next.length - 1].nodeId));
      setTreeError("");
      setTrail(next);
      setZoomTarget(zoomTo);
    } catch (err) {
      setTreeError(errorText(err));
    }
  };

  useEffect(() => {
    if (rootPath === null) return;
    let cancelled = false;
    getChildren(nodeId).then(
      (children) => {
        if (cancelled) return;
        setTreeError("");
        setEntries(children);
      },
      (err) => {
        if (cancelled) return;
        setTreeError(errorText(err));
        setEntries([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [rootPath, nodeId, refreshTick]);

  if (rootPath === null) {
    return (
      <div class={styles.app}>
        <EntryView onScan={scan} />
      </div>
    );
  }

  return (
    <div class={styles.app}>
      <Toolbar class={styles.toolbar}>
        <div class={styles.left}>
          <Button
            active={showSidebar}
            onClick={() => setShowSidebar(!showSidebar)}
            title={showSidebar ? "Hide file tree sidebar" : "Show file tree sidebar"}
            aria-label="Toggle file tree sidebar"
          >
            <Icon name="sidebar" class={styles.sidebarIcon} />
            <span>Tree</span>
          </Button>
          <div class={styles.breadcrumb}>
            {trail.map((crumb, i) => {
              const isLast = i === trail.length - 1;
              return (
                <span key={`${i}-${crumb.nodeId}`} class={styles.breadcrumbSegment}>
                  <button class={styles.breadcrumbButton} disabled={isLast} onClick={() => navigate(trail.slice(0, i + 1))}>
                    {crumb.name}
                  </button>
                  {!isLast && <span class={styles.breadcrumbSep}>/</span>}
                </span>
              );
            })}
          </div>
        </div>

        <div class={styles.right}>
          <SearchBar entries={entries} onSelect={setZoomTarget} />
          <ColorSchemeSelector
            value={colorScheme}
            onChange={(scheme) => {
              setColorScheme(scheme);
              localStorage.setItem(COLOR_SCHEME_KEY, scheme);
            }}
          />
          <label class={styles.toggle} title="Hide dot-prefixed files and folders at every level">
            <input type="checkbox" checked={hideHidden} onChange={(e) => setHideHidden(e.currentTarget.checked)} />
            <span>Hide hidden</span>
          </label>
          <Button onClick={() => setRootPath(null)}>New Scan</Button>
        </div>
      </Toolbar>

      {scanning && (
        <div class={styles.scanContainer}>
          <div class={styles.scanBar}>
            <div class={styles.scanInfo}>
              <span class={styles.scanDot} aria-hidden="true" />
              <span class={styles.scanLabel}>Scanning filesystem…</span>
              <span class={styles.scanPath}>{rootPath}</span>
            </div>
            {entries.length > 0 && (
              <div class={styles.scanStats}>
                {entries.length} items · {humanSize(totalSize(entries))}
              </div>
            )}
          </div>
          <ProgressBar pulsate thin aria-label="Scanning filesystem" />
        </div>
      )}
      {scanError && <div class={styles.error}>{scanError}</div>}
      {treeError && <div class={styles.error}>{treeError}</div>}

      <div class={styles.layout}>
        {showSidebar && (
          <Sidebar
            trail={trail}
            refreshTick={refreshTick}
            hideHidden={hideHidden}
            scanning={scanning}
            onNavigate={navigate}
            onClose={() => setShowSidebar(false)}
          />
        )}

        <div class={styles.treemapColumn}>
          <Treemap
            key={nodeId}
            rootNodeId={nodeId}
            entries={entries}
            hideHidden={hideHidden}
            colorScheme={colorScheme}
            refreshTick={refreshTick}
            zoomTarget={zoomTarget}
            onOpenFolder={(child) => navigate([...trail, { nodeId: child.nodeId, name: child.name }])}
          />
          {!scanning && !treeError && visibleEntries(entries, hideHidden).length === 0 && (
            <div class={styles.empty}>
              {entries.length === 0 ? "This folder has no files." : "Everything here is filtered out."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
