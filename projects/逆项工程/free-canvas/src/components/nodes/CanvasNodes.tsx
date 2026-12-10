import React from 'react';
import { Handle, NodeResizer, Position, type NodeProps, type NodeTypes } from '@xyflow/react';
import {
  AudioLines,
  Brush,
  Copy,
  Download,
  EyeOff,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Play,
  Sparkles,
  SplitSquareVertical,
  StickyNote,
  Trash2,
  Type,
  Ungroup,
  Upload,
} from 'lucide-react';
import type {
  AspectRatio,
  CanvasNode,
  CanvasNodeData,
  ImageStylePreset,
  PortKind,
  VideoModePreset,
} from '../../types/canvas';
import { useCanvasActions } from '../../state/CanvasActionsContext';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  idle: { label: '就绪', cls: 'badge-idle' },
  running: { label: '运行中...', cls: 'badge-running' },
  done: { label: '已完成', cls: 'badge-done' },
  error: { label: '报错', cls: 'badge-error' },
};

const QUICK_TAGS = ['特写', '中景', '全景', '推镜头', '柔和逆光', '动漫赛璐璐', '电影写实'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

const NodeFrame: React.FC<{
  id: string;
  data: CanvasNodeData;
  selected?: boolean;
  accent: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  hideRun?: boolean;
  inputs?: Array<{ id: string; label: string; kind: PortKind; topPct: number }>;
  outputs?: Array<{ id: string; label: string; kind: PortKind; topPct: number }>;
}> = ({ id, data, selected, accent, icon, children, hideRun, inputs = [], outputs = [] }) => {
  const actions = useCanvasActions();
  const statusInfo = STATUS_BADGE[data.status || 'idle'] || STATUS_BADGE.idle;

  return (
    <div
      className={`fc-node ${selected ? 'is-selected' : ''} ${data.bypassed ? 'is-bypassed' : ''}`}
      style={{ '--node-accent': accent } as React.CSSProperties}
    >
      {inputs.map((inp) => (
        <Handle
          key={inp.id}
          id={inp.id}
          type="target"
          position={Position.Left}
          className={`fc-handle port-${inp.kind}`}
          style={{ top: `${inp.topPct}%` }}
          title={`输入：${inp.label}`}
        >
          <span className="fc-handle-label fc-handle-label-left">{inp.label}</span>
        </Handle>
      ))}

      {outputs.map((out) => (
        <Handle
          key={out.id}
          id={out.id}
          type="source"
          position={Position.Right}
          className={`fc-handle port-${out.kind}`}
          style={{ top: `${out.topPct}%` }}
          title={`输出：${out.label}（拖到空白处可快速建节点）`}
        >
          <span className="fc-handle-label fc-handle-label-right">{out.label}</span>
        </Handle>
      ))}

      <div className="fc-node-header">
        <div className="fc-node-title-wrap">
          <span className="fc-node-icon" style={{ color: accent }}>
            {icon}
          </span>
          <input
            className="fc-node-title nodrag"
            value={data.label}
            onChange={(e) => actions.updateNodeData(id, { label: e.target.value })}
            aria-label="节点名称"
          />
        </div>
        <div className="fc-node-actions nodrag">
          <span className={`fc-status-badge ${statusInfo.cls}`}>{statusInfo.label}</span>
          <button
            type="button"
            className={`fc-icon-btn ${data.bypassed ? 'active' : ''}`}
            title={data.bypassed ? '已禁用，点击启用' : '禁用节点'}
            onClick={() => actions.updateNodeData(id, { bypassed: !data.bypassed })}
          >
            <EyeOff size={13} />
          </button>
          <button
            type="button"
            className="fc-icon-btn"
            title="复制节点"
            onClick={() => actions.duplicateNode(id)}
          >
            <Copy size={13} />
          </button>
          {!hideRun && (
            <button
              type="button"
              className="fc-run-mini-btn"
              title="运行到此节点（含上游依赖）"
              onClick={() => actions.runNode(id, 'upstream')}
              disabled={data.status === 'running'}
            >
              <Play size={12} />
            </button>
          )}
          <button
            type="button"
            className="fc-icon-btn danger"
            title="删除节点"
            onClick={() => actions.deleteNode(id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="fc-node-body">
        {children}
        {data.error && <div className="fc-node-error">{data.error}</div>}
      </div>
    </div>
  );
};

export const PromptNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const appendTag = (tag: string) => {
    const cur = (data.text || '').trim();
    const next = cur ? `${cur}，${tag}` : tag;
    actions.updateNodeData(id, { text: next });
  };

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#38bdf8"
      icon={<Type size={15} />}
      inputs={[{ id: 'text', label: '上游文本', kind: 'text', topPct: 50 }]}
      outputs={[{ id: 'text', label: '提示词', kind: 'text', topPct: 50 }]}
    >
      <textarea
        className="fc-textarea nodrag nowheel"
        rows={3}
        placeholder="输入画面描述、主体动作、运镜与氛围..."
        value={data.text || ''}
        onChange={(e) => actions.updateNodeData(id, { text: e.target.value })}
      />
      <div className="fc-chip-row nodrag">
        {QUICK_TAGS.map((tag) => (
          <button key={tag} type="button" className="fc-chip" onClick={() => appendTag(tag)}>
            +{tag}
          </button>
        ))}
      </div>
      <div className="fc-row-between nodrag">
        <input
          className="fc-input-sm"
          placeholder="负向提示词 (可选)"
          value={data.negativeText || ''}
          onChange={(e) => actions.updateNodeData(id, { negativeText: e.target.value })}
        />
        <button
          type="button"
          className="fc-btn-secondary-xs"
          onClick={() => actions.polishPrompt(id)}
          title="AI 扩展细节描述"
        >
          <Sparkles size={12} /> AI 润色
        </button>
      </div>
    </NodeFrame>
  );
};

export const ScriptSplitterNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const shots = data.shots || [];

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#60a5fa"
      icon={<SplitSquareVertical size={15} />}
      inputs={[{ id: 'text', label: '剧本输入', kind: 'text', topPct: 50 }]}
      outputs={[{ id: 'text', label: '首镜提示词', kind: 'text', topPct: 50 }]}
    >
      <textarea
        className="fc-textarea nodrag nowheel"
        rows={4}
        placeholder="粘贴小说片段或分镜脚本（每行一个镜头，或按句号自动拆解）..."
        value={data.scriptText || ''}
        onChange={(e) => actions.updateNodeData(id, { scriptText: e.target.value })}
      />
      <div className="fc-row-between nodrag">
        <button
          type="button"
          className="fc-btn-secondary-xs"
          onClick={() => actions.runNode(id, 'single')}
        >
          拆解镜头
        </button>
        <button
          type="button"
          className="fc-btn-primary-xs"
          onClick={() => actions.expandScriptShots(id)}
        >
          <FolderPlus size={12} /> 一键铺开分镜节点
        </button>
      </div>
      {shots.length > 0 && (
        <div className="fc-shot-list nowheel nodrag">
          {shots.map((shot, idx) => (
            <div key={idx} className="fc-shot-item">
              <span className="fc-shot-idx">#{idx + 1}</span>
              <span>{shot}</span>
            </div>
          ))}
        </div>
      )}
    </NodeFrame>
  );
};

export const ImageInputNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const displaySrc = data.maskDataUrl || data.mediaDataUrl;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    actions.updateNodeData(id, {
      mediaDataUrl: dataUrl,
      maskDataUrl: undefined,
      mediaName: file.name,
      status: 'done',
    });
  };

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#10b981"
      icon={<ImageIcon size={15} />}
      hideRun
      outputs={[{ id: 'image', label: '参考图', kind: 'image', topPct: 50 }]}
    >
      {displaySrc ? (
        <div className="fc-media-box nodrag">
          <img src={displaySrc} alt={data.label} className="fc-media-img" />
          <div className="fc-media-overlay">
            <button
              type="button"
              className="fc-overlay-btn"
              onClick={() =>
                actions.openLightbox({
                  id: `${id}-preview`,
                  kind: 'image',
                  dataUrl: displaySrc,
                  filename: data.mediaName || 'ref.png',
                  title: data.label,
                  createdAt: Date.now(),
                })
              }
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>
      ) : (
        <div className="fc-empty-media">暂无参考图（可点击上传或直接拖入图片）</div>
      )}
      <div className="fc-row-between nodrag">
        <label className="fc-upload-btn">
          <Upload size={12} /> 传图
          <input type="file" accept="image/*" hidden onChange={handleFile} />
        </label>
        <button
          type="button"
          className="fc-btn-secondary-xs"
          disabled={!data.mediaDataUrl && !data.maskDataUrl}
          onClick={() => actions.openAnnotator(id)}
        >
          <Brush size={12} /> 画笔标注/蒙版
        </button>
        {data.maskDataUrl && (
          <button
            type="button"
            className="fc-btn-secondary-xs"
            onClick={() => actions.updateNodeData(id, { maskDataUrl: undefined })}
          >
            清除涂鸦
          </button>
        )}
      </div>
    </NodeFrame>
  );
};

export const AudioInputNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    actions.updateNodeData(id, {
      mediaDataUrl: dataUrl,
      mediaName: file.name,
      status: 'done',
    });
  };

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#f59e0b"
      icon={<AudioLines size={15} />}
      hideRun
      outputs={[{ id: 'audio', label: '音频流', kind: 'audio', topPct: 50 }]}
    >
      {data.mediaDataUrl ? (
        <div className="fc-audio-wrap nodrag">
          <div className="fc-file-tag">{data.mediaName || 'audio.wav'}</div>
          <audio controls src={data.mediaDataUrl} className="fc-audio-player" />
        </div>
      ) : (
        <div className="fc-empty-media">未加载音频，可上传配音或生成演示音轨</div>
      )}
      <div className="fc-row-between nodrag">
        <label className="fc-upload-btn">
          <Upload size={12} /> 上传音频
          <input type="file" accept="audio/*" hidden onChange={handleFile} />
        </label>
        <button
          type="button"
          className="fc-btn-secondary-xs"
          onClick={() => actions.generateSampleAudio(id)}
        >
          生成示例音频
        </button>
      </div>
    </NodeFrame>
  );
};

export const VideoInputNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    actions.updateNodeData(id, {
      mediaDataUrl: dataUrl,
      mediaName: file.name,
      status: 'done',
    });
  };

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#a78bfa"
      icon={<Film size={15} />}
      hideRun
      outputs={[{ id: 'video', label: '参考视频', kind: 'video', topPct: 50 }]}
    >
      {data.mediaDataUrl ? (
        <video controls src={data.mediaDataUrl} className="fc-media-video nodrag" />
      ) : (
        <div className="fc-empty-media">请上传或拖入参考视频 (.mp4 / .webm)</div>
      )}
      <div className="fc-row-between nodrag">
        <label className="fc-upload-btn">
          <Upload size={12} /> 上传视频
          <input type="file" accept="video/*" hidden onChange={handleFile} />
        </label>
        <span className="fc-muted-xs">{data.mediaName || ''}</span>
      </div>
    </NodeFrame>
  );
};

export const ImageGenNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const outputs = data.outputImages || [];
  const firstImg = outputs[0];

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#34d399"
      icon={<Sparkles size={15} />}
      inputs={[
        { id: 'prompt', label: '提示词', kind: 'text', topPct: 34 },
        { id: 'refImages', label: '参考图(多)', kind: 'image', topPct: 68 },
      ]}
      outputs={[{ id: 'image', label: '生成图像', kind: 'image', topPct: 50 }]}
    >
      <div className="fc-grid-2 nodrag">
        <label className="fc-field">
          <span>生图管线</span>
          <select
            className="fc-select"
            value={data.stylePreset || 'anima'}
            onChange={(e) =>
              actions.updateNodeData(id, { stylePreset: e.target.value as ImageStylePreset })
            }
          >
            <option value="anima">Anima 插画</option>
            <option value="moss">MOSS 写实/文字</option>
            <option value="flux">Flux / SDXL 通用</option>
            <option value="custom_comfy">自定义 ComfyUI</option>
          </select>
        </label>
        <label className="fc-field">
          <span>画幅比例</span>
          <select
            className="fc-select"
            value={data.aspectRatio || '16:9'}
            onChange={(e) =>
              actions.updateNodeData(id, { aspectRatio: e.target.value as AspectRatio })
            }
          >
            <option value="16:9">16:9 横屏</option>
            <option value="9:16">9:16 竖屏</option>
            <option value="1:1">1:1 方图</option>
            <option value="4:3">4:3 标准</option>
          </select>
        </label>
      </div>

      <div className="fc-grid-3 nodrag">
        <label className="fc-field">
          <span>步数</span>
          <input
            type="number"
            min={1}
            max={60}
            className="fc-input-sm"
            value={data.steps ?? 24}
            onChange={(e) => actions.updateNodeData(id, { steps: Number(e.target.value) || 24 })}
          />
        </label>
        <label className="fc-field">
          <span>数量</span>
          <input
            type="number"
            min={1}
            max={4}
            className="fc-input-sm"
            value={data.batchCount ?? 1}
            onChange={(e) =>
              actions.updateNodeData(id, { batchCount: Math.min(4, Math.max(1, Number(e.target.value) || 1)) })
            }
          />
        </label>
        <label className="fc-field">
          <span>种子</span>
          <button
            type="button"
            className="fc-btn-secondary-xs"
            onClick={() => actions.updateNodeData(id, { randomSeed: !(data.randomSeed ?? true) })}
          >
            {data.randomSeed === false ? `固定 ${data.seed}` : '随机 Seed'}
          </button>
        </label>
      </div>

      {firstImg ? (
        <div className="fc-media-box nodrag">
          <img src={firstImg.dataUrl} alt={firstImg.filename} className="fc-media-img" />
          <div className="fc-media-overlay">
            <button
              type="button"
              className="fc-overlay-btn"
              title="放大查看"
              onClick={() => actions.openLightbox(firstImg)}
            >
              <Maximize2 size={13} />
            </button>
            <button
              type="button"
              className="fc-overlay-btn"
              title="保存到本地"
              onClick={() => actions.saveMedia(firstImg)}
            >
              <Download size={13} />
            </button>
          </div>
          {outputs.length > 1 && (
            <div className="fc-thumb-strip">
              {outputs.map((item) => (
                <img
                  key={item.id}
                  src={item.dataUrl}
                  alt={item.filename}
                  onClick={() => actions.openLightbox(item)}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            className="fc-btn-primary-xs fc-mt-4"
            onClick={() => actions.pushImageToVideoNode(id, firstImg.dataUrl)}
          >
            + 推到生视频节点
          </button>
        </div>
      ) : (
        <div className="fc-empty-media">连接提示词或参考图后，点击右上角 ▶ 运行出图</div>
      )}
    </NodeFrame>
  );
};

export const VideoGenNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const outVid = data.outputVideo;

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#c084fc"
      icon={<Film size={15} />}
      inputs={[
        { id: 'refImages', label: '参考图(多)', kind: 'image', topPct: 26 },
        { id: 'prompt', label: '运镜词', kind: 'text', topPct: 52 },
        { id: 'audio', label: '配音音频', kind: 'audio', topPct: 78 },
      ]}
      outputs={[{ id: 'video', label: '视频成片', kind: 'video', topPct: 50 }]}
    >
      <div className="fc-grid-2 nodrag">
        <label className="fc-field">
          <span>生成模式</span>
          <select
            className="fc-select"
            value={data.videoMode || 'ref2va'}
            onChange={(e) =>
              actions.updateNodeData(id, { videoMode: e.target.value as VideoModePreset })
            }
          >
            <option value="ref2va">Ref2VA 多参考生视频</option>
            <option value="keyframe">首尾帧平滑过渡</option>
            <option value="character_swap">角色一致性保持</option>
          </select>
        </label>
        <label className="fc-field">
          <span>画幅 / 时长</span>
          <div className="fc-row-gap">
            <select
              className="fc-select"
              value={data.aspectRatio || '16:9'}
              onChange={(e) =>
                actions.updateNodeData(id, { aspectRatio: e.target.value as AspectRatio })
              }
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="1:1">1:1</option>
            </select>
            <select
              className="fc-select"
              value={data.durationSec || 5}
              onChange={(e) =>
                actions.updateNodeData(id, { durationSec: Number(e.target.value) as 5 | 10 })
              }
            >
              <option value={5}>5s</option>
              <option value={10}>10s</option>
            </select>
          </div>
        </label>
      </div>

      <label className="fc-field nodrag">
        <span>动态幅度：{Math.round((data.motionStrength ?? 0.72) * 100)}%</span>
        <input
          type="range"
          min={0.1}
          max={1.0}
          step={0.05}
          value={data.motionStrength ?? 0.72}
          onChange={(e) =>
            actions.updateNodeData(id, { motionStrength: Number(e.target.value) })
          }
        />
      </label>

      {outVid ? (
        <div className="fc-media-box nodrag">
          {outVid.kind === 'video' ? (
            <video controls loop src={outVid.dataUrl} className="fc-media-video" />
          ) : (
            <img src={outVid.dataUrl} alt={outVid.filename} className="fc-media-img" />
          )}
          <div className="fc-row-between fc-mt-4">
            <button
              type="button"
              className="fc-btn-secondary-xs"
              onClick={() => actions.openLightbox(outVid)}
            >
              <Maximize2 size={12} /> 大屏预览
            </button>
            <button
              type="button"
              className="fc-btn-primary-xs"
              onClick={() => actions.saveMedia(outVid)}
            >
              <Download size={12} /> 保存成片
            </button>
          </div>
        </div>
      ) : (
        <div className="fc-empty-media">支持连入多张角色/场景参考图 + 运镜词 + 音频</div>
      )}
    </NodeFrame>
  );
};

export const BatchNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const lines = String(data.variantsText || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const activeIdx = data.activeVariantIndex ?? 0;

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#fb923c"
      icon={<Layers size={15} />}
      hideRun
      outputs={[{ id: 'text', label: '当前变体词', kind: 'text', topPct: 50 }]}
    >
      <textarea
        className="fc-textarea nodrag nowheel"
        rows={3}
        placeholder="每行写一条变体提示词..."
        value={data.variantsText || ''}
        onChange={(e) => actions.updateNodeData(id, { variantsText: e.target.value })}
      />
      <div className="fc-row-between nodrag">
        <span className="fc-muted-xs">
          当前激活：第 {(activeIdx % Math.max(1, lines.length)) + 1} / {Math.max(1, lines.length)} 条
        </span>
        <button
          type="button"
          className="fc-btn-secondary-xs"
          onClick={() =>
            actions.updateNodeData(id, {
              activeVariantIndex: (activeIdx + 1) % Math.max(1, lines.length),
            })
          }
        >
          切换下一条
        </button>
      </div>
    </NodeFrame>
  );
};

export const OutputGalleryNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const items = data.galleryItems || [];

  return (
    <NodeFrame
      id={id}
      data={data}
      selected={selected}
      accent="#f43f5e"
      icon={<Film size={15} />}
      inputs={[{ id: 'media', label: '汇总媒体', kind: 'video', topPct: 50 }]}
    >
      {items.length === 0 ? (
        <div className="fc-empty-media">运行上游流水线后，全部图片与视频成片将汇集于此</div>
      ) : (
        <div className="fc-gallery-grid nodrag nowheel">
          {items.map((item) => (
            <div key={item.id} className="fc-gallery-card">
              {item.kind === 'video' ? (
                <video controls src={item.dataUrl} className="fc-gallery-media" />
              ) : (
                <img
                  src={item.dataUrl}
                  alt={item.filename}
                  className="fc-gallery-media"
                  onClick={() => actions.openLightbox(item)}
                />
              )}
              <div className="fc-row-between fc-mt-4">
                <span className="fc-muted-xs" title={item.filename}>
                  {item.filename.slice(0, 18)}
                </span>
                <div className="fc-row-gap">
                  <button
                    type="button"
                    className="fc-icon-btn"
                    onClick={() => actions.openLightbox(item)}
                    title="大图"
                  >
                    <Maximize2 size={12} />
                  </button>
                  <button
                    type="button"
                    className="fc-icon-btn"
                    onClick={() => actions.saveMedia(item)}
                    title="保存到本地"
                  >
                    <Download size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </NodeFrame>
  );
};

export const StickyNoteNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();
  const color = data.noteColor || 'amber';

  return (
    <div className={`fc-sticky sticky-${color} ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={220} minHeight={110} isVisible={Boolean(selected)} />
      <div className="fc-sticky-header">
        <div className="fc-row-gap">
          <StickyNote size={14} />
          <input
            className="fc-node-title nodrag"
            value={data.label}
            onChange={(e) => actions.updateNodeData(id, { label: e.target.value })}
          />
        </div>
        <div className="fc-row-gap nodrag">
          {(['amber', 'blue', 'emerald', 'rose'] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={`fc-color-dot dot-${c}`}
              onClick={() => actions.updateNodeData(id, { noteColor: c })}
              title="切换便签色"
            />
          ))}
          <button
            type="button"
            className="fc-icon-btn danger"
            onClick={() => actions.deleteNode(id)}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      <textarea
        className="fc-sticky-textarea nodrag nowheel"
        value={data.noteText || ''}
        placeholder="记下分镜想法或参数笔记..."
        onChange={(e) => actions.updateNodeData(id, { noteText: e.target.value })}
      />
    </div>
  );
};

export const GroupFrameNode: React.FC<NodeProps<CanvasNode>> = ({ id, data, selected }) => {
  const actions = useCanvasActions();

  return (
    <div className={`fc-group-frame ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={320} minHeight={220} isVisible={Boolean(selected)} />
      <div className="fc-group-header">
        <input
          className="fc-group-title nodrag"
          value={data.label}
          onChange={(e) => actions.updateNodeData(id, { label: e.target.value })}
        />
        <button
          type="button"
          className="fc-btn-secondary-xs nodrag"
          onClick={() => actions.ungroup(id)}
          title="取消编组 (Ctrl+Shift+G)"
        >
          <Ungroup size={12} /> 解组
        </button>
      </div>
    </div>
  );
};

export const CANVAS_NODE_TYPES: NodeTypes = {
  prompt: PromptNode,
  scriptSplitter: ScriptSplitterNode,
  imageInput: ImageInputNode,
  audioInput: AudioInputNode,
  videoInput: VideoInputNode,
  imageGen: ImageGenNode,
  videoGen: VideoGenNode,
  batch: BatchNode,
  outputGallery: OutputGalleryNode,
  stickyNote: StickyNoteNode,
  groupFrame: GroupFrameNode,
};
