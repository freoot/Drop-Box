import type { Edge, Node } from '@xyflow/react';

export type PortKind = 'text' | 'image' | 'video' | 'audio';

export type CanvasNodeType =
  | 'prompt'
  | 'scriptSplitter'
  | 'imageInput'
  | 'audioInput'
  | 'videoInput'
  | 'imageGen'
  | 'videoGen'
  | 'batch'
  | 'stickyNote'
  | 'outputGallery'
  | 'groupFrame';

export type NodeRunStatus = 'idle' | 'running' | 'done' | 'error';

export type ImageStylePreset =
  | 'anima'
  | 'moss'
  | 'flux'
  | 'custom_comfy';

export type VideoModePreset = 'ref2va' | 'keyframe' | 'character_swap';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';

export interface MediaOutputItem {
  id: string;
  kind: 'image' | 'video';
  dataUrl: string;
  filename: string;
  title?: string;
  sourceNodeId?: string;
  createdAt: number;
}

export interface CanvasNodeData extends Record<string, unknown> {
  label: string;
  status?: NodeRunStatus;
  error?: string;
  bypassed?: boolean;

  // prompt
  text?: string;
  negativeText?: string;

  // scriptSplitter
  scriptText?: string;
  shots?: string[];

  // imageInput / audioInput / videoInput
  mediaDataUrl?: string;
  mediaName?: string;
  maskDataUrl?: string;

  // imageGen
  stylePreset?: ImageStylePreset;
  aspectRatio?: AspectRatio;
  steps?: number;
  cfg?: number;
  seed?: number;
  randomSeed?: boolean;
  batchCount?: number;
  customComfyWorkflow?: string;
  outputImages?: MediaOutputItem[];

  // videoGen
  videoMode?: VideoModePreset;
  durationSec?: 5 | 10;
  motionStrength?: number;
  fps?: number;
  outputVideo?: MediaOutputItem | null;

  // batch
  variantsText?: string;
  activeVariantIndex?: number;

  // stickyNote
  noteText?: string;
  noteColor?: 'amber' | 'blue' | 'emerald' | 'rose' | 'slate';

  // outputGallery
  galleryItems?: MediaOutputItem[];

  // groupFrame
  groupColor?: string;
}

export type CanvasNode = Node<CanvasNodeData, CanvasNodeType>;
export type CanvasEdge = Edge;

export interface CanvasTab {
  id: string;
  name: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  updatedAt: number;
}

export type ExecutionMode = 'demo' | 'comfyui' | 'openai';

export interface AppSettings {
  mode: ExecutionMode;
  comfyUrl: string;
  comfyCheckpoint: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiChatModel: string;
  openaiImageModel: string;
  openaiVideoModel: string;
}

export interface WorkspaceSnapshot {
  version: number;
  activeTabId: string;
  tabs: CanvasTab[];
}

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  loadWorkspace: () => Promise<WorkspaceSnapshot | null>;
  saveWorkspace: (data: WorkspaceSnapshot) => Promise<{ ok: boolean; path?: string }>;
  loadSettings: () => Promise<AppSettings | null>;
  saveSettings: (settings: AppSettings) => Promise<{ ok: boolean }>;
  httpRequest: (req: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    responseType?: 'json' | 'text' | 'dataUrl';
    timeoutMs?: number;
  }) => Promise<{ ok: boolean; status: number; data?: unknown; error?: string }>;
  comfyRunWorkflow: (payload: {
    baseUrl: string;
    workflow: Record<string, unknown>;
    uploads?: Array<{ placeholder: string; dataUrl: string; filename: string }>;
    timeoutMs?: number;
  }) => Promise<{
    ok: boolean;
    outputs?: Array<{ kind: 'image' | 'video'; dataUrl: string; filename: string }>;
    error?: string;
  }>;
  saveMediaFile: (payload: {
    dataUrl: string;
    defaultName: string;
  }) => Promise<{ ok: boolean; savedPath?: string; canceled?: boolean }>;
  exportProjectFile: (payload: {
    json: string;
    defaultName: string;
  }) => Promise<{ ok: boolean; savedPath?: string }>;
  importProjectFile: () => Promise<{ ok: boolean; json?: string; filename?: string }>;
}

declare global {
  interface Window {
    freeCanvasDesktop?: DesktopBridge;
  }
}
