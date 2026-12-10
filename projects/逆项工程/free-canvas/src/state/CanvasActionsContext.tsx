import React, { createContext, useContext } from 'react';
import type { CanvasNodeData, MediaOutputItem } from '../types/canvas';

export interface CanvasActions {
  updateNodeData: (nodeId: string, partial: Partial<CanvasNodeData>) => void;
  runNode: (nodeId: string, scope?: 'upstream' | 'downstream' | 'single') => void;
  duplicateNode: (nodeId: string) => void;
  deleteNode: (nodeId: string) => void;
  openAnnotator: (nodeId: string) => void;
  openLightbox: (item: MediaOutputItem) => void;
  expandScriptShots: (nodeId: string) => void;
  pushImageToVideoNode: (nodeId: string, imageDataUrl: string) => void;
  saveMedia: (item: MediaOutputItem) => void;
  ungroup: (groupId: string) => void;
  polishPrompt: (nodeId: string) => void;
  generateSampleAudio: (nodeId: string) => void;
}

const noop = () => {};

const CanvasActionsContext = createContext<CanvasActions>({
  updateNodeData: noop,
  runNode: noop,
  duplicateNode: noop,
  deleteNode: noop,
  openAnnotator: noop,
  openLightbox: noop,
  expandScriptShots: noop,
  pushImageToVideoNode: noop,
  saveMedia: noop,
  ungroup: noop,
  polishPrompt: noop,
  generateSampleAudio: noop,
});

export const CanvasActionsProvider: React.FC<{
  value: CanvasActions;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <CanvasActionsContext.Provider value={value}>{children}</CanvasActionsContext.Provider>
);

export function useCanvasActions(): CanvasActions {
  return useContext(CanvasActionsContext);
}
