import { Box, Button, Callout, Checkbox, Flex, Separator, Text } from "@radix-ui/themes";
import { PanelLeft } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";
import type { TreeNodeChild } from "./aerogel-types";
import Breadcrumb from "./components/Breadcrumb";
import ColorSchemeSelector from "./components/ColorSchemeSelector";
import EntryView from "./components/EntryView";
import ScanStatus from "./components/ScanStatus";
import SearchBar from "./components/SearchBar";
import Sidebar from "./components/Sidebar";
import Treemap from "./components/Treemap";
import { COLOR_SCHEMES, type ColorSchemeId } from "./lib/colorSchemes";
import { errorText, getChildren, visibleEntries, type Crumb } from "./lib/tree";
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

  const chooseColorScheme = (scheme: ColorSchemeId) => {
    setColorScheme(scheme);
    localStorage.setItem(COLOR_SCHEME_KEY, scheme);
  };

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

  if (rootPath === null) return <EntryView onScan={scan} />;

  return (
    <Flex direction="column" height="100vh" overflow="hidden">
      <Flex align="center" gap="3" px="3" py="2">
        <Button
          variant={showSidebar ? "soft" : "surface"}
          color="gray"
          aria-pressed={showSidebar}
          title="Show or hide the file tree"
          onClick={() => setShowSidebar(!showSidebar)}
        >
          <PanelLeft size={14} /> Tree
        </Button>
        <Breadcrumb trail={trail} onNavigate={navigate} />
        <SearchBar entries={entries} onSelect={setZoomTarget} />
        <ColorSchemeSelector value={colorScheme} onChange={chooseColorScheme} />
        <Text as="label" size="2" wrap="nowrap" title="Hide dot-prefixed files and folders at every level">
          <Checkbox checked={hideHidden} onCheckedChange={(checked) => setHideHidden(checked === true)} /> Hide hidden
        </Text>
        <Button variant="soft" onClick={() => setRootPath(null)}>
          New Scan
        </Button>
      </Flex>

      {scanning && <ScanStatus path={rootPath} entries={entries} />}
      {[scanError, treeError].filter(Boolean).map((error) => (
        <Callout.Root key={error} color="red" size="1" role="alert">
          <Callout.Text>{error}</Callout.Text>
        </Callout.Root>
      ))}
      <Separator size="4" />

      <Flex flexGrow="1" minHeight="0">
        {showSidebar && (
          <Sidebar
            trail={trail}
            refreshTick={refreshTick}
            hideHidden={hideHidden}
            scanning={scanning}
            onNavigate={navigate}
          />
        )}
        <Box position="relative" flexGrow="1" minWidth="0">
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
            <Flex position="absolute" inset="0" align="center" justify="center">
              <Text color="gray">
                {entries.length === 0 ? "This folder has no files." : "Everything here is filtered out."}
              </Text>
            </Flex>
          )}
        </Box>
      </Flex>
    </Flex>
  );
}
