import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppSettings,
  CanvasEdge,
  CanvasNode,
  CanvasTab,
  WorkspaceSnapshot,
} from '../types/canvas';
import {
  createBlankTab,
  createInitialWorkspace,
  DEFAULT_SETTINGS,
} from '../templates/starterWorkflows';
import { sortNodesParentsFirst } from '../utils/grouping';

const LS_WORKSPACE_KEY = 'freecanvas_workspace_v1';
const LS_SETTINGS_KEY = 'freecanvas_settings_v1';
const MAX_HISTORY = 40;

interface HistoryPair {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export function useWorkspaceStore() {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => createInitialWorkspace());
  const [settings, setSettings] = useState<AppSettings>(() => ({ ...DEFAULT_SETTINGS }));
  const [hydrated, setHydrated] = useState(false);

  // Per-tab undo/redo stacks kept in refs with state version counters for re-render
  const undoMapRef = useRef<Map<string, HistoryPair[]>>(new Map());
  const redoMapRef = useRef<Map<string, HistoryPair[]>>(new Map());
  const [, setHistoryTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const desktop = window.freeCanvasDesktop;
        const loadedWs = desktop
          ? await desktop.loadWorkspace()
          : (() => {
              const raw = localStorage.getItem(LS_WORKSPACE_KEY);
              return raw ? (JSON.parse(raw) as WorkspaceSnapshot) : null;
            })();

        if (active && loadedWs && Array.isArray(loadedWs.tabs) && loadedWs.tabs.length > 0) {
          const normalizedTabs = loadedWs.tabs.map((tab) => ({
            ...tab,
            nodes: sortNodesParentsFirst(
              (tab.nodes || []).map((n) => ({
                ...n,
                data: {
                  ...n.data,
                  // Reset stuck running states from unexpected quit
                  status: n.data?.status === 'running' ? 'idle' : n.data?.status,
                },
              }))
            ),
            edges: tab.edges || [],
          }));
          const activeId = normalizedTabs.some((t) => t.id === loadedWs.activeTabId)
            ? loadedWs.activeTabId
            : normalizedTabs[0].id;
          setWorkspace({
            version: loadedWs.version || 1,
            activeTabId: activeId,
            tabs: normalizedTabs,
          });
        }

        const loadedSettings = desktop
          ? await desktop.loadSettings()
          : (() => {
              const raw = localStorage.getItem(LS_SETTINGS_KEY);
              return raw ? (JSON.parse(raw) as AppSettings) : null;
            })();
        if (active && loadedSettings) {
          setSettings({ ...DEFAULT_SETTINGS, ...loadedSettings });
        }
      } catch {
        // Keep defaults on parse/storage failure
      } finally {
        if (active) setHydrated(true);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-save
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      if (window.freeCanvasDesktop) {
        window.freeCanvasDesktop.saveWorkspace(workspace).catch(() => {});
      } else {
        try {
          localStorage.setItem(LS_WORKSPACE_KEY, JSON.stringify(workspace));
        } catch {
          // Ignore quota error in browser fallback
        }
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [workspace, hydrated]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    if (window.freeCanvasDesktop) {
      window.freeCanvasDesktop.saveSettings(next).catch(() => {});
    } else {
      try {
        localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, []);

  const activeTab: CanvasTab =
    workspace.tabs.find((t) => t.id === workspace.activeTabId) || workspace.tabs[0];

  const pushHistorySnapshot = useCallback((tabId: string, nodes: CanvasNode[], edges: CanvasEdge[]) => {
    const stack = undoMapRef.current.get(tabId) ?? [];
    stack.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });
    if (stack.length > MAX_HISTORY) stack.shift();
    undoMapRef.current.set(tabId, stack);
    redoMapRef.current.set(tabId, []);
    setHistoryTick((v) => v + 1);
  }, []);

  const updateActiveTabGraph = useCallback(
    (
      updater: (prev: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
        nodes: CanvasNode[];
        edges: CanvasEdge[];
      },
      recordHistory = false
    ) => {
      setWorkspace((prevWs) => {
        const idx = prevWs.tabs.findIndex((t) => t.id === prevWs.activeTabId);
        if (idx === -1) return prevWs;
        const current = prevWs.tabs[idx];
        if (recordHistory) {
          pushHistorySnapshot(current.id, current.nodes, current.edges);
        }
        const nextGraph = updater({ nodes: current.nodes, edges: current.edges });
        const nextTab: CanvasTab = {
          ...current,
          nodes: sortNodesParentsFirst(nextGraph.nodes),
          edges: nextGraph.edges,
          updatedAt: Date.now(),
        };
        const nextTabs = [...prevWs.tabs];
        nextTabs[idx] = nextTab;
        return { ...prevWs, tabs: nextTabs };
      });
    },
    [pushHistorySnapshot]
  );

  const undo = useCallback(() => {
    const tabId = workspace.activeTabId;
    const undoStack = undoMapRef.current.get(tabId) ?? [];
    if (undoStack.length === 0) return;
    const snapshot = undoStack.pop()!;
    undoMapRef.current.set(tabId, undoStack);

    setWorkspace((prevWs) => {
      const idx = prevWs.tabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return prevWs;
      const curr = prevWs.tabs[idx];
      const redoStack = redoMapRef.current.get(tabId) ?? [];
      redoStack.push({
        nodes: JSON.parse(JSON.stringify(curr.nodes)),
        edges: JSON.parse(JSON.stringify(curr.edges)),
      });
      redoMapRef.current.set(tabId, redoStack);

      const nextTabs = [...prevWs.tabs];
      nextTabs[idx] = {
        ...curr,
        nodes: sortNodesParentsFirst(snapshot.nodes),
        edges: snapshot.edges,
        updatedAt: Date.now(),
      };
      return { ...prevWs, tabs: nextTabs };
    });
    setHistoryTick((v) => v + 1);
  }, [workspace.activeTabId]);

  const redo = useCallback(() => {
    const tabId = workspace.activeTabId;
    const redoStack = redoMapRef.current.get(tabId) ?? [];
    if (redoStack.length === 0) return;
    const snapshot = redoStack.pop()!;
    redoMapRef.current.set(tabId, redoStack);

    setWorkspace((prevWs) => {
      const idx = prevWs.tabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return prevWs;
      const curr = prevWs.tabs[idx];
      const undoStack = undoMapRef.current.get(tabId) ?? [];
      undoStack.push({
        nodes: JSON.parse(JSON.stringify(curr.nodes)),
        edges: JSON.parse(JSON.stringify(curr.edges)),
      });
      undoMapRef.current.set(tabId, undoStack);

      const nextTabs = [...prevWs.tabs];
      nextTabs[idx] = {
        ...curr,
        nodes: sortNodesParentsFirst(snapshot.nodes),
        edges: snapshot.edges,
        updatedAt: Date.now(),
      };
      return { ...prevWs, tabs: nextTabs };
    });
    setHistoryTick((v) => v + 1);
  }, [workspace.activeTabId]);

  const selectTab = useCallback((tabId: string) => {
    setWorkspace((prev) => ({ ...prev, activeTabId: tabId }));
  }, []);

  const addTab = useCallback((name?: string) => {
    const tab = createBlankTab(name || `画布 ${Date.now().toString().slice(-3)}`);
    setWorkspace((prev) => ({
      ...prev,
      activeTabId: tab.id,
      tabs: [...prev.tabs, tab],
    }));
  }, []);

  const renameTab = useCallback((tabId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setWorkspace((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => (t.id === tabId ? { ...t, name: trimmed, updatedAt: Date.now() } : t)),
    }));
  }, []);

  const closeTab = useCallback((tabId: string) => {
    setWorkspace((prev) => {
      if (prev.tabs.length <= 1) return prev;
      const filtered = prev.tabs.filter((t) => t.id !== tabId);
      const activeTabId = prev.activeTabId === tabId ? filtered[0].id : prev.activeTabId;
      return { ...prev, activeTabId, tabs: filtered };
    });
  }, []);

  const replaceActiveTab = useCallback((tab: CanvasTab) => {
    setWorkspace((prev) => ({
      ...prev,
      activeTabId: tab.id,
      tabs: [...prev.tabs, tab],
    }));
  }, []);

  const canUndo = (undoMapRef.current.get(workspace.activeTabId)?.length ?? 0) > 0;
  const canRedo = (redoMapRef.current.get(workspace.activeTabId)?.length ?? 0) > 0;

  return {
    workspace,
    activeTab,
    settings,
    hydrated,
    canUndo,
    canRedo,
    updateSettings,
    updateActiveTabGraph,
    pushHistorySnapshot,
    undo,
    redo,
    selectTab,
    addTab,
    renameTab,
    closeTab,
    replaceActiveTab,
  };
}
