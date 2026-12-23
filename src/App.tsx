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
      <div class="app-container">
        <EntryView onScan={scan} />
      </div>
    );
  }

  return (
    <div class="app-container">
      <div class="toolbar">
        <div class="toolbar__left">
          <button
            class={`toolbar__sidebar-btn ${showSidebar ? "toolbar__sidebar-btn--active" : ""}`}
            onClick={() => setShowSidebar(!showSidebar)}
            title={showSidebar ? "Hide file tree sidebar" : "Show file tree sidebar"}
            aria-label="Toggle file tree sidebar"
          >
            <Icon name="sidebar" class="toolbar__sidebar-icon" />
            <span>Tree</span>
          </button>
          <div class="breadcrumb">
            {trail.map((crumb, i) => {
              const isLast = i === trail.length - 1;
              return (
                <span key={`${i}-${crumb.nodeId}`} class="breadcrumb__segment">
                  <button class="breadcrumb__button" disabled={isLast} onClick={() => navigate(trail.slice(0, i + 1))}>
                    {crumb.name}
                  </button>
                  {!isLast && <span class="breadcrumb__sep">/</span>}
                </span>
              );
            })}
          </div>
        </div>

        <div class="toolbar__right">
          <SearchBar entries={entries} onSelect={setZoomTarget} />
          <ColorSchemeSelector
            value={colorScheme}
            onChange={(scheme) => {
              setColorScheme(scheme);
              localStorage.setItem(COLOR_SCHEME_KEY, scheme);
            }}
          />
          <label class="toolbar__toggle" title="Hide dot-prefixed files and folders at every level">
            <input type="checkbox" checked={hideHidden} onChange={(e) => setHideHidden(e.currentTarget.checked)} />
            <span>Hide hidden</span>
          </label>
          <button class="toolbar__new-scan" onClick={() => setRootPath(null)}>
            New Scan
          </button>
        </div>
      </div>

      {scanning && (
        <div class="scan-status-container">
          <div class="scan-status-bar">
            <div class="scan-status-bar__info">
              <span class="scan-status-bar__dot" aria-hidden="true" />
              <span class="scan-status-bar__label">Scanning filesystem…</span>
              <span class="scan-status-bar__path">{rootPath}</span>
            </div>
            {entries.length > 0 && (
              <div class="scan-status-bar__stats">
                {entries.length} items · {humanSize(totalSize(entries))}
              </div>
            )}
          </div>
          <div class="scan-progress-track">
            <div class="scan-progress-bar" />
          </div>
        </div>
      )}
      {scanError && <div class="app-error">{scanError}</div>}
      {treeError && <div class="app-error">{treeError}</div>}

      <div class="app-main-layout">
        {showSidebar && (
          <Sidebar
            trail={trail}
            refreshTick={refreshTick}
            hideHidden={hideHidden}
            onNavigate={navigate}
            onClose={() => setShowSidebar(false)}
          />
        )}

        <div class="app-treemap-column">
          <Treemap
            key={nodeId}
            rootNodeId={nodeId}
            entries={entries}
            hideHidden={hideHidden}
            colorScheme={colorScheme}
            refreshTick={refreshTick}
            scanning={scanning}
            zoomTarget={zoomTarget}
            onOpenFolder={(child) => navigate([...trail, { nodeId: child.nodeId, name: child.name }])}
          />
          {!scanning && !treeError && visibleEntries(entries, hideHidden).length === 0 && (
            <div class="app-empty-state">
              {entries.length === 0 ? "This folder has no files." : "Everything here is filtered out."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
