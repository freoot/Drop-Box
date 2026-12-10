import React from 'react';
import { Copy, Play, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { CanvasNode } from '../types/canvas';
import { useCanvasActions } from '../state/CanvasActionsContext';

interface InspectorPanelProps {
  node: CanvasNode | null;
  onClose: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({ node, onClose }) => {
  const actions = useCanvasActions();

  if (!node) {
    return (
      <aside className="fc-inspector">
        <div className="fc-inspector-header">
          <div className="fc-row-gap">
            <SlidersHorizontal size={15} />
            <span>节点属性检查器</span>
          </div>
        </div>
        <div className="fc-inspector-empty">
          在画布中点击任意节点，可在此微调详细参数、自定义 ComfyUI 节点 JSON 工作流或执行单节点下游链路。
        </div>
      </aside>
    );
  }

  const d = node.data;

  return (
    <aside className="fc-inspector">
      <div className="fc-inspector-header">
        <div className="fc-row-gap">
          <SlidersHorizontal size={15} />
          <span>属性：{d.label}</span>
        </div>
        <button type="button" className="fc-icon-btn" onClick={onClose} title="关闭检查器">
          <X size={15} />
        </button>
      </div>

      <div className="fc-inspector-body">
        <label className="fc-field">
          <span>节点名称</span>
          <input
            className="fc-input"
            value={d.label}
            onChange={(e) => actions.updateNodeData(node.id, { label: e.target.value })}
          />
        </label>

        <div className="fc-row-between">
          <span className="fc-muted-xs">ID: {node.id}</span>
          <span className="fc-muted-xs">类型: {node.type}</span>
        </div>

        {(node.type === 'imageGen' || node.type === 'videoGen') && (
          <>
            <div className="fc-grid-2">
              <label className="fc-field">
                <span>固定随机种子 (Seed)</span>
                <input
                  type="number"
                  className="fc-input"
                  value={d.seed ?? 42}
                  onChange={(e) =>
                    actions.updateNodeData(node.id, {
                      seed: Number(e.target.value) || 0,
                      randomSeed: false,
                    })
                  }
                />
              </label>
              <label className="fc-field">
                <span>CFG 引导系数</span>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={20}
                  className="fc-input"
                  value={d.cfg ?? 7}
                  onChange={(e) =>
                    actions.updateNodeData(node.id, { cfg: Number(e.target.value) || 7 })
                  }
                />
              </label>
            </div>

            <label className="fc-field">
              <span>
                自定义 ComfyUI API 工作流 JSON（支持{' '}
                <code>{'{{POSITIVE_PROMPT}}'}</code>, <code>{'{{REF_IMAGE_1}}'}</code>,{' '}
                <code>{'{{SEED}}'}</code> 占位符）
              </span>
              <textarea
                className="fc-textarea fc-code-area"
                rows={10}
                placeholder="在 ComfyUI 中点击「Export (API Format)」导出的 JSON 可直接贴入此处..."
                value={d.customComfyWorkflow || ''}
                onChange={(e) =>
                  actions.updateNodeData(node.id, { customComfyWorkflow: e.target.value })
                }
              />
            </label>
          </>
        )}

        <div className="fc-inspector-actions">
          <button
            type="button"
            className="fc-btn-primary"
            onClick={() => actions.runNode(node.id, 'downstream')}
          >
            <Play size={14} /> 从此节点向下执行
          </button>
          <button
            type="button"
            className="fc-btn-secondary"
            onClick={() => actions.duplicateNode(node.id)}
          >
            <Copy size={14} /> 复制此节点
          </button>
          <button
            type="button"
            className="fc-btn-danger"
            onClick={() => actions.deleteNode(node.id)}
          >
            <Trash2 size={14} /> 删除节点
          </button>
        </div>
      </div>
    </aside>
  );
};
