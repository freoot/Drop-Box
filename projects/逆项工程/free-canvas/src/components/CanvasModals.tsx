import React from 'react';
import { Download, Plus, X } from 'lucide-react';
import type { CanvasNodeType, MediaOutputItem, PortKind } from '../types/canvas';
import { NODE_CATALOG } from '../templates/starterWorkflows';

export const LightboxModal: React.FC<{
  item: MediaOutputItem | null;
  onSave: (item: MediaOutputItem) => void;
  onClose: () => void;
}> = ({ item, onSave, onClose }) => {
  if (!item) return null;
  return (
    <div className="fc-modal-backdrop" onClick={onClose}>
      <div className="fc-modal fc-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="fc-modal-header">
          <span>{item.title || item.filename}</span>
          <button type="button" className="fc-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="fc-lightbox-stage">
          {item.kind === 'video' ? (
            <video controls autoPlay loop src={item.dataUrl} className="fc-lightbox-media" />
          ) : (
            <img src={item.dataUrl} alt={item.filename} className="fc-lightbox-media" />
          )}
        </div>
        <div className="fc-modal-footer">
          <button type="button" className="fc-btn-secondary" onClick={onClose}>
            关闭
          </button>
          <button type="button" className="fc-btn-primary" onClick={() => onSave(item)}>
            <Download size={14} /> 保存到本地 ({item.filename})
          </button>
        </div>
      </div>
    </div>
  );
};

export const QuickPaletteModal: React.FC<{
  state: {
    screenX: number;
    screenY: number;
    filterPort?: PortKind;
    title: string;
  } | null;
  onSelect: (type: CanvasNodeType) => void;
  onClose: () => void;
}> = ({ state, onSelect, onClose }) => {
  if (!state) return null;
  const items = NODE_CATALOG.filter((entry) =>
    state.filterPort ? entry.acceptsInputs.includes(state.filterPort) : true
  );

  return (
    <div className="fc-popover-backdrop" onClick={onClose}>
      <div
        className="fc-palette-popover"
        style={{
          left: Math.min(window.innerWidth - 310, Math.max(12, state.screenX)),
          top: Math.min(window.innerHeight - 360, Math.max(12, state.screenY)),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fc-palette-header">
          <span>{state.title}</span>
          <button type="button" className="fc-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <div className="fc-palette-list">
          {items.map((entry) => (
            <button
              key={entry.type}
              type="button"
              className="fc-palette-item"
              onClick={() => onSelect(entry.type)}
            >
              <span className="fc-dot" style={{ backgroundColor: entry.accent }} />
              <div className="fc-palette-text">
                <strong>{entry.title}</strong>
                <span>{entry.subtitle}</span>
              </div>
              <Plus size={14} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export interface ContextMenuState {
  screenX: number;
  screenY: number;
  flowX: number;
  flowY: number;
  nodeId?: string;
  nodeType?: CanvasNodeType;
}

export const ContextMenu: React.FC<{
  state: ContextMenuState | null;
  selectedCount: number;
  onClose: () => void;
  onRunNode: (nodeId: string, scope: 'upstream' | 'downstream') => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onGroupSelected: () => void;
  onUngroup: (groupId: string) => void;
  onAutoLayout: () => void;
  onOpenPalette: (screenX: number, screenY: number, flowX: number, flowY: number) => void;
}> = ({
  state,
  selectedCount,
  onClose,
  onRunNode,
  onDuplicateNode,
  onDeleteNode,
  onGroupSelected,
  onUngroup,
  onAutoLayout,
  onOpenPalette,
}) => {
  if (!state) return null;

  return (
    <div className="fc-popover-backdrop" onClick={onClose}>
      <div
        className="fc-context-menu"
        style={{
          left: Math.min(window.innerWidth - 220, Math.max(8, state.screenX)),
          top: Math.min(window.innerHeight - 260, Math.max(8, state.screenY)),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {state.nodeId ? (
          <>
            <button
              type="button"
              onClick={() => {
                onRunNode(state.nodeId!, 'upstream');
                onClose();
              }}
            >
              ▶ 运行到此节点
            </button>
            <button
              type="button"
              onClick={() => {
                onRunNode(state.nodeId!, 'downstream');
                onClose();
              }}
            >
              ⏩ 从此节点向下游运行
            </button>
            <button
              type="button"
              onClick={() => {
                onDuplicateNode(state.nodeId!);
                onClose();
              }}
            >
              📄 复制节点
            </button>
            {state.nodeType === 'groupFrame' && (
              <button
                type="button"
                onClick={() => {
                  onUngroup(state.nodeId!);
                  onClose();
                }}
              >
                🔓 取消编组 (Ctrl+Shift+G)
              </button>
            )}
            <div className="fc-menu-divider" />
            <button
              type="button"
              className="danger"
              onClick={() => {
                onDeleteNode(state.nodeId!);
                onClose();
              }}
            >
              🗑 删除节点
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onOpenPalette(state.screenX, state.screenY, state.flowX, state.flowY);
              }}
            >
              ➕ 在此处新建节点
            </button>
            <button
              type="button"
              disabled={selectedCount < 2}
              onClick={() => {
                onGroupSelected();
                onClose();
              }}
            >
              📦 将选中节点编组 (Ctrl+G)
            </button>
            <button
              type="button"
              onClick={() => {
                onAutoLayout();
                onClose();
              }}
            >
              ✨ 一键自动排版
            </button>
          </>
        )}
      </div>
    </div>
  );
};
