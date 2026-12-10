import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type OnConnectEnd,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Cpu,
  Download,
  FolderOpen,
  Group,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeType,
  MediaOutputItem,
  PortKind,
} from './types/canvas';
import { CANVAS_NODE_TYPES } from './components/nodes/CanvasNodes';
import { CanvasActionsProvider, type CanvasActions } from './state/CanvasActionsContext';
import { useWorkspaceStore } from './state/useWorkspaceStore';
import {
  createNodeInstance,
  NODE_CATALOG,
} from './templates/starterWorkflows';
import { createGroupFromSelection, sortNodesParentsFirst, ungroupNode } from './utils/grouping';
import { autoLayoutNodes } from './utils/autoLayout';
import { generateDemoWavDataUrl } from './utils/mediaSamples';
import {
  getDownstreamSubgraph,
  getUpstreamSubgraph,
  polishPromptText,
  runNodeExecution,
  splitScriptIntoShots,
  topologicalSort,
} from './services/executionEngine';
import { ImageAnnotatorModal } from './components/ImageAnnotatorModal';
import { SettingsModal } from './components/SettingsModal';
import { InspectorPanel } from './components/InspectorPanel';
import {
  ContextMenu,
  LightboxModal,
  QuickPaletteModal,
  type ContextMenuState,
} from './components/CanvasModals';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

function getOutputPortKind(nodeType?: string, handleId?: string | null): PortKind | undefined {
  if (handleId === 'text' || handleId === 'image' || handleId === 'video' || handleId === 'audio') {
    return handleId;
  }
  const found = NODE_CATALOG.find((c) => c.type === nodeType);
  return found?.producesOutput;
}

function getTargetHandleForPort(targetType: CanvasNodeType, port: PortKind): string {
  if (targetType === 'videoGen') {
    if (port === 'image') return 'refImages';
    if (port === 'audio') return 'audio';
    return 'prompt';
  }
  if (targetType === 'imageGen') {
    return port === 'image' ? 'refImages' : 'prompt';
  }
  if (targetType === 'outputGallery') {
    return 'media';
  }
  return port;
}

const CanvasWorkspace: React.FC = () => {
  const {
    workspace,
    activeTab,
    settings,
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
  } = useWorkspaceStore();

  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>();

  const graphRef = useRef({ nodes: activeTab.nodes, edges: activeTab.edges });
  graphRef.current = { nodes: activeTab.nodes, edges: activeTab.edges };

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [annotatorNodeId, setAnnotatorNodeId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<MediaOutputItem | null>(null);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabName, setEditingTabName] = useState('');
  const [runningGlobal, setRunningGlobal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [paletteState, setPaletteState] = useState<{
    screenX: number;
    screenY: number;
    flowX: number;
    flowY: number;
    title: string;
    filterPort?: PortKind;
    connectFrom?: { nodeId: string; handleId: string | null; port: PortKind };
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const selectedNodes = useMemo(
    () => activeTab.nodes.filter((n) => n.selected),
    [activeTab.nodes]
  );

  const primarySelectedNode = useMemo(
    () => selectedNodes.length === 1 ? selectedNodes[0] : null,
    [selectedNodes]
  );

  const updateNodeData = useCallback(
    (nodeId: string, partial: Partial<CanvasNodeData>) => {
      updateActiveTabGraph((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...partial } } : n
        ),
      }));
    },
    [updateActiveTabGraph]
  );

  const duplicateNode = useCallback(
    (nodeId: string) => {
      updateActiveTabGraph((prev) => {
        const src = prev.nodes.find((n) => n.id === nodeId);
        if (!src || src.type === 'groupFrame') return prev;
        const copy: CanvasNode = {
          ...JSON.parse(JSON.stringify(src)),
          id: `${src.type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          position: { x: src.position.x + 48, y: src.position.y + 48 },
          selected: true,
        };
        return {
          ...prev,
          nodes: [...prev.nodes.map((n) => ({ ...n, selected: false })), copy],
        };
      }, true);
    },
    [updateActiveTabGraph]
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      updateActiveTabGraph((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        let nextNodes = prev.nodes;
        if (target?.type === 'groupFrame') {
          nextNodes = ungroupNode(nextNodes, nodeId);
        } else {
          nextNodes = nextNodes.filter((n) => n.id !== nodeId);
        }
        return {
          nodes: nextNodes,
          edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        };
      }, true);
    },
    [updateActiveTabGraph]
  );

  const executeNodeSequence = useCallback(
    async (orderedIds: string[]) => {
      if (orderedIds.length === 0) return;
      setRunningGlobal(true);
      try {
        for (const nodeId of orderedIds) {
          const currentSnap = graphRef.current;
          const node = currentSnap.nodes.find((n) => n.id === nodeId);
          if (!node || node.data.bypassed) continue;

          updateNodeData(nodeId, { status: 'running', error: undefined });
          // Small yield so UI renders running state immediately
          await new Promise((r) => setTimeout(r, 30));

          try {
            const latestSnap = graphRef.current;
            const latestNode = latestSnap.nodes.find((n) => n.id === nodeId);
            if (!latestNode) continue;
            const patch = await runNodeExecution(
              latestNode,
              latestSnap.nodes,
              latestSnap.edges,
              settings
            );
            updateNodeData(nodeId, patch);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            updateNodeData(nodeId, { status: 'error', error: msg });
            showToast(`节点「${node.data.label}」执行失败：${msg}`);
            break;
          }
        }
      } finally {
        setRunningGlobal(false);
      }
    },
    [settings, showToast, updateNodeData]
  );

  const runNode = useCallback(
    (nodeId: string, scope: 'upstream' | 'downstream' | 'single' = 'upstream') => {
      const { nodes, edges } = graphRef.current;
      let order: string[] = [];
      if (scope === 'single') {
        order = [nodeId];
      } else if (scope === 'downstream') {
        order = getDownstreamSubgraph(nodeId, nodes, edges);
      } else {
        order = getUpstreamSubgraph(nodeId, nodes, edges);
      }
      executeNodeSequence(order);
    },
    [executeNodeSequence]
  );

  const runEntireWorkflow = useCallback(() => {
    const { nodes, edges } = graphRef.current;
    const executableIds = nodes
      .filter((n) => n.type !== 'groupFrame' && n.type !== 'stickyNote')
      .map((n) => n.id);
    const ordered = topologicalSort(executableIds, edges);
    executeNodeSequence(ordered).then(() => {
      showToast('整条工作流运行完成');
    });
  }, [executeNodeSequence, showToast]);

  const expandScriptShots = useCallback(
    (nodeId: string) => {
      updateActiveTabGraph((prev) => {
        const scriptNode = prev.nodes.find((n) => n.id === nodeId);
        if (!scriptNode) return prev;
        const shots =
          scriptNode.data.shots && scriptNode.data.shots.length > 0
            ? scriptNode.data.shots
            : splitScriptIntoShots(scriptNode.data.scriptText || '');
        if (shots.length === 0) return prev;

        const baseX = scriptNode.position.x + 420;
        const baseY = scriptNode.position.y - 40;
        const newNodes: CanvasNode[] = [];
        const newEdges: CanvasEdge[] = [];

        shots.forEach((shot, idx) => {
          const y = baseY + idx * 330;
          const pNode = createNodeInstance('prompt', { x: baseX, y }, {
            label: `分镜 ${idx + 1} 提示词`,
            text: shot,
            status: 'done',
          });
          const gNode = createNodeInstance('imageGen', { x: baseX + 390, y: y - 20 }, {
            label: `分镜 ${idx + 1} 出图`,
          });
          newNodes.push(pNode, gNode);
          newEdges.push(
            {
              id: `e-sc-${nodeId}-${pNode.id}`,
              source: nodeId,
              sourceHandle: 'text',
              target: pNode.id,
              targetHandle: 'text',
              animated: true,
            },
            {
              id: `e-sc-${pNode.id}-${gNode.id}`,
              source: pNode.id,
              sourceHandle: 'text',
              target: gNode.id,
              targetHandle: 'prompt',
              animated: true,
            }
          );
        });

        const updatedNodes = prev.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, shots, status: 'done' as const } } : n
        );
        showToast(`已在画布铺开 ${shots.length} 组连续分镜节点`);
        return {
          nodes: [...updatedNodes, ...newNodes],
          edges: [...prev.edges, ...newEdges],
        };
      }, true);
    },
    [showToast, updateActiveTabGraph]
  );

  const pushImageToVideoNode = useCallback(
    (nodeId: string, _imageDataUrl: string) => {
      updateActiveTabGraph((prev) => {
        const src = prev.nodes.find((n) => n.id === nodeId);
        if (!src) return prev;
        const videoNode = createNodeInstance('videoGen', {
          x: src.position.x + 410,
          y: src.position.y,
        });
        const newEdge: CanvasEdge = {
          id: `e-push-${nodeId}-${videoNode.id}`,
          source: nodeId,
          sourceHandle: 'image',
          target: videoNode.id,
          targetHandle: 'refImages',
          animated: true,
        };
        return {
          nodes: [...prev.nodes, videoNode],
          edges: [...prev.edges, newEdge],
        };
      }, true);
      showToast('已创建下游生视频节点并连接');
    },
    [showToast, updateActiveTabGraph]
  );

  const saveMedia = useCallback(
    async (item: MediaOutputItem) => {
      if (window.freeCanvasDesktop?.saveMediaFile) {
        const res = await window.freeCanvasDesktop.saveMediaFile({
          dataUrl: item.dataUrl,
          defaultName: item.filename,
        });
        if (res.ok && res.savedPath) {
          showToast(`已保存到：${res.savedPath}`);
        }
        return;
      }
      const a = document.createElement('a');
      a.href = item.dataUrl;
      a.download = item.filename;
      a.click();
      showToast(`已触发浏览器下载：${item.filename}`);
    },
    [showToast]
  );

  const handleGroupSelected = useCallback(() => {
    const selectedIds = activeTab.nodes
      .filter((n) => n.selected && n.type !== 'groupFrame' && !n.parentId)
      .map((n) => n.id);
    if (selectedIds.length < 2) {
      showToast('请先框选至少 2 个未编组的节点，再按 Ctrl+G 编组');
      return;
    }
    updateActiveTabGraph((prev) => {
      const { nodes } = createGroupFromSelection(prev.nodes, selectedIds);
      return { ...prev, nodes };
    }, true);
    showToast(`已将 ${selectedIds.length} 个节点打成一组`);
  }, [activeTab.nodes, showToast, updateActiveTabGraph]);

  const handleUngroup = useCallback(
    (groupId: string) => {
      updateActiveTabGraph((prev) => ({
        ...prev,
        nodes: ungroupNode(prev.nodes, groupId),
      }), true);
      showToast('已取消编组');
    },
    [showToast, updateActiveTabGraph]
  );

  const handleAutoLayout = useCallback(() => {
    updateActiveTabGraph((prev) => ({
      ...prev,
      nodes: autoLayoutNodes(prev.nodes, prev.edges),
    }), true);
    requestAnimationFrame(() => {
      reactFlow.fitView({ padding: 0.16, duration: 300 });
    });
    showToast('已按数据流拓扑自动排版');
  }, [reactFlow, showToast, updateActiveTabGraph]);

  const polishPrompt = useCallback(
    async (nodeId: string) => {
      const node = graphRef.current.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      updateNodeData(nodeId, { status: 'running' });
      const polished = await polishPromptText(node.data.text || '', settings);
      updateNodeData(nodeId, { text: polished, status: 'done' });
      showToast('提示词已润色完成');
    },
    [settings, showToast, updateNodeData]
  );

  const generateSampleAudio = useCallback(
    (nodeId: string) => {
      const wav = generateDemoWavDataUrl(1.6);
      updateNodeData(nodeId, {
        mediaDataUrl: wav,
        mediaName: 'demo_chime_voice.wav',
        status: 'done',
      });
      showToast('已生成本地示例音频');
    },
    [showToast, updateNodeData]
  );

  const actions = useMemo<CanvasActions>(
    () => ({
      updateNodeData,
      runNode,
      duplicateNode,
      deleteNode,
      openAnnotator: (nodeId) => setAnnotatorNodeId(nodeId),
      openLightbox: (item) => setLightboxItem(item),
      expandScriptShots,
      pushImageToVideoNode,
      saveMedia,
      ungroup: handleUngroup,
      polishPrompt,
      generateSampleAudio,
    }),
    [
      deleteNode,
      duplicateNode,
      expandScriptShots,
      generateSampleAudio,
      handleUngroup,
      polishPrompt,
      pushImageToVideoNode,
      runNode,
      saveMedia,
      updateNodeData,
    ]
  );

  const onNodesChange: OnNodesChange<CanvasNode> = useCallback(
    (changes) => {
      const hasStructural = changes.some((c) => c.type === 'remove');
      updateActiveTabGraph(
        (prev) => ({
          ...prev,
          nodes: sortNodesParentsFirst(applyNodeChanges(changes, prev.nodes)),
        }),
        hasStructural
      );
    },
    [updateActiveTabGraph]
  );

  const onEdgesChange: OnEdgesChange<CanvasEdge> = useCallback(
    (changes) => {
      const hasRemove = changes.some((c) => c.type === 'remove');
      updateActiveTabGraph(
        (prev) => ({
          ...prev,
          edges: applyEdgeChanges(changes, prev.edges),
        }),
        hasRemove
      );
    },
    [updateActiveTabGraph]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      updateActiveTabGraph(
        (prev) => ({
          ...prev,
          edges: addEdge({ ...connection, animated: true }, prev.edges),
        }),
        true
      );
    },
    [updateActiveTabGraph]
  );

  const onConnectEnd: OnConnectEnd = useCallback(
    (event, connectionState) => {
      if (connectionState.isValid || !connectionState.fromNode) return;
      const clientX = 'clientX' in event ? event.clientX : event.touches?.[0]?.clientX ?? 400;
      const clientY = 'clientY' in event ? event.clientY : event.touches?.[0]?.clientY ?? 300;
      const flowPos = reactFlow.screenToFlowPosition({ x: clientX, y: clientY });
      const port = getOutputPortKind(
        connectionState.fromNode.type,
        connectionState.fromHandle?.id ?? null
      );
      if (!port) return;

      setPaletteState({
        screenX: clientX,
        screenY: clientY,
        flowX: flowPos.x,
        flowY: flowPos.y,
        title: `选择下游接收「${port}」的节点`,
        filterPort: port,
        connectFrom: {
          nodeId: connectionState.fromNode.id,
          handleId: connectionState.fromHandle?.id ?? port,
          port,
        },
      });
    },
    [reactFlow]
  );

  const addNodeAt = useCallback(
    (type: CanvasNodeType, flowPos: { x: number; y: number }, connectFrom?: { nodeId: string; handleId: string | null; port: PortKind }) => {
      const newNode = createNodeInstance(type, flowPos);
      updateActiveTabGraph((prev) => {
        const nextEdges = [...prev.edges];
        if (connectFrom) {
          nextEdges.push({
            id: `e-auto-${Date.now().toString(36)}`,
            source: connectFrom.nodeId,
            sourceHandle: connectFrom.handleId || connectFrom.port,
            target: newNode.id,
            targetHandle: getTargetHandleForPort(type, connectFrom.port),
            animated: true,
          });
        }
        return {
          nodes: [...prev.nodes, newNode],
          edges: nextEdges,
        };
      }, true);
    },
    [updateActiveTabGraph]
  );

  const addNodeCenter = useCallback(
    (type: CanvasNodeType) => {
      const flowPos = reactFlow.screenToFlowPosition({
        x: window.innerWidth * 0.52,
        y: window.innerHeight * 0.45,
      });
      addNodeAt(type, {
        x: flowPos.x - 140 + (Math.random() - 0.5) * 60,
        y: flowPos.y - 90 + (Math.random() - 0.5) * 60,
      });
    },
    [addNodeAt, reactFlow]
  );

  // Drag & drop sidebar items or local files onto canvas
  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      const flowPos = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY });

      const draggedType = e.dataTransfer.getData('application/freecanvas-node') as CanvasNodeType;
      if (draggedType) {
        addNodeAt(draggedType, flowPos);
        return;
      }

      const files = Array.from(e.dataTransfer.files || []);
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const dataUrl = await fileToDataUrl(file);
        const pos = { x: flowPos.x + i * 40, y: flowPos.y + i * 40 };
        if (file.type.startsWith('image/')) {
          addNodeAt('imageInput', pos);
          updateActiveTabGraph((prev) => {
            const last = prev.nodes[prev.nodes.length - 1];
            return {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === last.id
                  ? { ...n, data: { ...n.data, label: file.name, mediaDataUrl: dataUrl, mediaName: file.name, status: 'done' } }
                  : n
              ),
            };
          });
        } else if (file.type.startsWith('video/')) {
          addNodeAt('videoInput', pos);
          updateActiveTabGraph((prev) => {
            const last = prev.nodes[prev.nodes.length - 1];
            return {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === last.id
                  ? { ...n, data: { ...n.data, label: file.name, mediaDataUrl: dataUrl, mediaName: file.name, status: 'done' } }
                  : n
              ),
            };
          });
        } else if (file.type.startsWith('audio/')) {
          addNodeAt('audioInput', pos);
          updateActiveTabGraph((prev) => {
            const last = prev.nodes[prev.nodes.length - 1];
            return {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === last.id
                  ? { ...n, data: { ...n.data, label: file.name, mediaDataUrl: dataUrl, mediaName: file.name, status: 'done' } }
                  : n
              ),
            };
          });
        }
      }
    },
    [addNodeAt, reactFlow, updateActiveTabGraph]
  );

  // Global keyboard shortcuts & clipboard image paste
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === 'g' && !e.shiftKey) {
        e.preventDefault();
        handleGroupSelected();
      } else if (mod && e.key.toLowerCase() === 'g' && e.shiftKey) {
        e.preventDefault();
        const group = activeTab.nodes.find((n) => n.selected && n.type === 'groupFrame');
        if (group) handleUngroup(group.id);
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (!file) return;
      const dataUrl = await fileToDataUrl(file);
      const pos = reactFlow.screenToFlowPosition({
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.45,
      });
      const node = createNodeInstance('imageInput', pos, {
        label: '剪贴板参考图',
        mediaDataUrl: dataUrl,
        mediaName: `clipboard-${Date.now()}.png`,
        status: 'done',
      });
      updateActiveTabGraph((prev) => ({
        ...prev,
        nodes: [...prev.nodes, node],
      }), true);
      showToast('已从剪贴板贴入参考图节点');
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [activeTab.nodes, handleGroupSelected, handleUngroup, reactFlow, redo, showToast, undo, updateActiveTabGraph]);

  const handleExportProject = async () => {
    const json = JSON.stringify(activeTab, null, 2);
    if (window.freeCanvasDesktop?.exportProjectFile) {
      const res = await window.freeCanvasDesktop.exportProjectFile({
        json,
        defaultName: `${activeTab.name}.freecanvas.json`,
      });
      if (res.ok && res.savedPath) {
        showToast(`工程已导出：${res.savedPath}`);
      }
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTab.name}.freecanvas.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProject = async () => {
    if (window.freeCanvasDesktop?.importProjectFile) {
      const res = await window.freeCanvasDesktop.importProjectFile();
      if (!res.ok || !res.json) return;
      try {
        const parsed = JSON.parse(res.json);
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          replaceActiveTab({
            id: `tab-${Date.now().toString(36)}`,
            name: parsed.name || res.filename || '导入画布',
            nodes: parsed.nodes,
            edges: parsed.edges,
            updatedAt: Date.now(),
          });
          showToast('已导入画布工程');
        }
      } catch {
        showToast('工程文件格式无效');
      }
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          replaceActiveTab({
            id: `tab-${Date.now().toString(36)}`,
            name: parsed.name || file.name,
            nodes: parsed.nodes,
            edges: parsed.edges,
            updatedAt: Date.now(),
          });
        }
      } catch {
        showToast('工程文件解析失败');
      }
    };
    input.click();
  };

  const annotatorNode = annotatorNodeId
    ? activeTab.nodes.find((n) => n.id === annotatorNodeId) || null
    : null;

  const modeLabel =
    settings.mode === 'comfyui'
      ? 'ComfyUI 后端'
      : settings.mode === 'openai'
        ? 'API 模式'
        : '本地沙盒';

  return (
    <CanvasActionsProvider value={actions}>
      <div className="fc-shell" data-testid="freecanvas-ready">
        <header className="fc-topbar">
          <div className="fc-brand">
            <Sparkles size={18} className="fc-brand-icon" />
            <span className="fc-brand-name">FreeCanvas</span>
            <span className="fc-free-pill">自由无限画布 · 无限制本地版</span>
          </div>

          <div className="fc-tabs">
            {workspace.tabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              return (
                <div
                  key={tab.id}
                  className={`fc-tab ${isActive ? 'active' : ''}`}
                  onClick={() => selectTab(tab.id)}
                  onDoubleClick={() => {
                    setEditingTabId(tab.id);
                    setEditingTabName(tab.name);
                  }}
                >
                  {editingTabId === tab.id ? (
                    <input
                      autoFocus
                      className="fc-tab-input"
                      value={editingTabName}
                      onChange={(e) => setEditingTabName(e.target.value)}
                      onBlur={() => {
                        renameTab(tab.id, editingTabName);
                        setEditingTabId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameTab(tab.id, editingTabName);
                          setEditingTabId(null);
                        }
                      }}
                    />
                  ) : (
                    <span>{tab.name}</span>
                  )}
                  {workspace.tabs.length > 1 && (
                    <button
                      type="button"
                      className="fc-tab-close"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              className="fc-icon-btn"
              title="新建画布标签"
              onClick={() => addTab()}
            >
              <Plus size={15} />
            </button>
          </div>

          <div className="fc-toolbar-actions">
            <button
              type="button"
              className="fc-btn-primary"
              onClick={runEntireWorkflow}
              disabled={runningGlobal}
            >
              <Play size={14} /> {runningGlobal ? '运行中...' : '运行整条工作流'}
            </button>
            <button type="button" className="fc-btn-secondary" onClick={handleAutoLayout} title="自动排版">
              <LayoutGrid size={14} /> 排版
            </button>
            <button
              type="button"
              className="fc-btn-secondary"
              onClick={handleGroupSelected}
              title="将选中节点成组 (Ctrl+G)"
            >
              <Group size={14} /> 编组
            </button>
            <button
              type="button"
              className="fc-icon-btn"
              disabled={!canUndo}
              onClick={undo}
              title="撤销 (Ctrl+Z)"
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              className="fc-icon-btn"
              disabled={!canRedo}
              onClick={redo}
              title="重做 (Ctrl+Y)"
            >
              <Redo2 size={15} />
            </button>
            <button type="button" className="fc-icon-btn" onClick={handleImportProject} title="导入工程">
              <FolderOpen size={15} />
            </button>
            <button type="button" className="fc-icon-btn" onClick={handleExportProject} title="导出工程">
              <Download size={15} />
            </button>
            <button
              type="button"
              className="fc-btn-settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Cpu size={14} /> 算力设置 ({modeLabel})
            </button>
          </div>
        </header>

        <div className="fc-main">
          {sidebarOpen && (
            <aside className="fc-sidebar">
              <div className="fc-sidebar-header">
                <span>节点组件库</span>
                <button
                  type="button"
                  className="fc-icon-btn"
                  onClick={() => setSidebarOpen(false)}
                  title="收起组件栏"
                >
                  <PanelLeftClose size={15} />
                </button>
              </div>
              <div className="fc-sidebar-hint">点击添加到画布，或直接拖入画布连线</div>

              {(['输入与剧本', 'AI 生成引擎', '编排与输出'] as const).map((cat) => (
                <div key={cat} className="fc-cat-group">
                  <div className="fc-cat-title">{cat}</div>
                  {NODE_CATALOG.filter((n) => n.category === cat).map((entry) => (
                    <button
                      key={entry.type}
                      type="button"
                      draggable
                      className="fc-catalog-item"
                      onDragStart={(ev) => {
                        ev.dataTransfer.setData('application/freecanvas-node', entry.type);
                        ev.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => addNodeCenter(entry.type)}
                    >
                      <span className="fc-dot" style={{ backgroundColor: entry.accent }} />
                      <div className="fc-catalog-text">
                        <strong>{entry.title}</strong>
                        <span>{entry.subtitle}</span>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
            </aside>
          )}

          <div
            className="fc-canvas-wrap"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={handleDrop}
            onDoubleClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.classList.contains('react-flow__pane')) {
                const flowPos = reactFlow.screenToFlowPosition({
                  x: e.clientX,
                  y: e.clientY,
                });
                setPaletteState({
                  screenX: e.clientX,
                  screenY: e.clientY,
                  flowX: flowPos.x,
                  flowY: flowPos.y,
                  title: '在此处新建画布节点',
                });
              }
            }}
          >
            {!sidebarOpen && (
              <button
                type="button"
                className="fc-float-toggle left"
                onClick={() => setSidebarOpen(true)}
                title="展开组件库"
              >
                <PanelLeftOpen size={15} />
              </button>
            )}
            {!inspectorOpen && (
              <button
                type="button"
                className="fc-float-toggle right"
                onClick={() => setInspectorOpen(true)}
                title="展开检查器"
              >
                <SlidersHorizontal size={15} />
              </button>
            )}

            <ReactFlow
              nodes={activeTab.nodes}
              edges={activeTab.edges}
              nodeTypes={CANVAS_NODE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onConnectEnd={onConnectEnd}
              onNodeDragStart={() => {
                pushHistorySnapshot(activeTab.id, activeTab.nodes, activeTab.edges);
              }}
              onNodeContextMenu={(e, node) => {
                e.preventDefault();
                const flowPos = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
                setContextMenu({
                  screenX: e.clientX,
                  screenY: e.clientY,
                  flowX: flowPos.x,
                  flowY: flowPos.y,
                  nodeId: node.id,
                  nodeType: node.type,
                });
              }}
              onPaneContextMenu={(e) => {
                e.preventDefault();
                const flowPos = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
                setContextMenu({
                  screenX: e.clientX,
                  screenY: e.clientY,
                  flowX: flowPos.x,
                  flowY: flowPos.y,
                });
              }}
              onPaneClick={() => setContextMenu(null)}
              fitView
              fitViewOptions={{ padding: 0.14 }}
              deleteKeyCode={['Delete', 'Backspace']}
              selectionOnDrag
              panOnScroll
              minZoom={0.15}
              maxZoom={2.5}
              colorMode="dark"
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#273244" />
              <Controls />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => {
                  if (n.type === 'groupFrame') return 'rgba(56,189,248,0.22)';
                  if (n.type === 'videoGen') return '#c084fc';
                  if (n.type === 'imageGen') return '#34d399';
                  return '#38bdf8';
                }}
                style={{ backgroundColor: '#111622' }}
              />
            </ReactFlow>

            {toast && <div className="fc-toast">{toast}</div>}
          </div>

          {inspectorOpen && (
            <InspectorPanel node={primarySelectedNode} onClose={() => setInspectorOpen(false)} />
          )}
        </div>

        {settingsOpen && (
          <SettingsModal
            settings={settings}
            onSave={(next) => {
              updateSettings(next);
              showToast('算力与接口设置已保存');
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {annotatorNode && (annotatorNode.data.maskDataUrl || annotatorNode.data.mediaDataUrl) && (
          <ImageAnnotatorModal
            imageSrc={annotatorNode.data.maskDataUrl || annotatorNode.data.mediaDataUrl || ''}
            nodeLabel={annotatorNode.data.label}
            onSave={(annotated) => {
              updateNodeData(annotatorNode.id, { maskDataUrl: annotated, status: 'done' });
              setAnnotatorNodeId(null);
              showToast('画笔标注已保存');
            }}
            onClose={() => setAnnotatorNodeId(null)}
          />
        )}

        <LightboxModal
          item={lightboxItem}
          onSave={saveMedia}
          onClose={() => setLightboxItem(null)}
        />

        <QuickPaletteModal
          state={paletteState}
          onSelect={(type) => {
            if (!paletteState) return;
            addNodeAt(
              type,
              { x: paletteState.flowX, y: paletteState.flowY },
              paletteState.connectFrom
            );
            setPaletteState(null);
          }}
          onClose={() => setPaletteState(null)}
        />

        <ContextMenu
          state={contextMenu}
          selectedCount={selectedNodes.length}
          onClose={() => setContextMenu(null)}
          onRunNode={runNode}
          onDuplicateNode={duplicateNode}
          onDeleteNode={deleteNode}
          onGroupSelected={handleGroupSelected}
          onUngroup={handleUngroup}
          onAutoLayout={handleAutoLayout}
          onOpenPalette={(sx, sy, fx, fy) => {
            setContextMenu(null);
            setPaletteState({
              screenX: sx,
              screenY: sy,
              flowX: fx,
              flowY: fy,
              title: '选择要添加的节点',
            });
          }}
        />
      </div>
    </CanvasActionsProvider>
  );
};

export const App: React.FC = () => (
  <ReactFlowProvider>
    <CanvasWorkspace />
  </ReactFlowProvider>
);

export default App;
