import React, { useState } from 'react';
import { CheckCircle2, Cpu, PlugZap, Server, Sparkles, X, XCircle } from 'lucide-react';
import type { AppSettings, ExecutionMode } from '../types/canvas';
import { testComfyConnection } from '../services/executionEngine';

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<AppSettings>({ ...settings });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  const handleTestComfy = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testComfyConnection(draft.comfyUrl);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="fc-modal-backdrop" onClick={onClose}>
      <div className="fc-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fc-modal-header">
          <div className="fc-row-gap">
            <Cpu size={16} />
            <span>算力后端与 API 设置（本地永久免登录）</span>
          </div>
          <button type="button" className="fc-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="fc-modal-body">
          <div className="fc-section-label">选择执行引擎模式</div>
          <div className="fc-mode-cards">
            {(
              [
                {
                  id: 'demo',
                  title: '本地演示沙盒',
                  desc: '零配置离线可用，即时渲染分镜图与可播放视频流',
                  icon: <Sparkles size={16} />,
                },
                {
                  id: 'comfyui',
                  title: 'ComfyUI 推理后端',
                  desc: '直连本机 127.0.0.1:8188 或 AutoDL/优云智算远端镜像',
                  icon: <Server size={16} />,
                },
                {
                  id: 'openai',
                  title: 'OpenAI 兼容 API',
                  desc: '支持 OpenAI、硅基流动、火山方舟、MiniMax、OpenRouter 等',
                  icon: <PlugZap size={16} />,
                },
              ] as Array<{ id: ExecutionMode; title: string; desc: string; icon: React.ReactNode }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`fc-mode-card ${draft.mode === opt.id ? 'active' : ''}`}
                onClick={() => setDraft({ ...draft, mode: opt.id })}
              >
                <div className="fc-row-gap">
                  {opt.icon}
                  <strong>{opt.title}</strong>
                </div>
                <p>{opt.desc}</p>
              </button>
            ))}
          </div>

          {draft.mode === 'comfyui' && (
            <div className="fc-form-box">
              <label className="fc-field">
                <span>ComfyUI 服务地址（本机或 AutoDL 端口转发地址）</span>
                <div className="fc-row-gap">
                  <input
                    className="fc-input"
                    value={draft.comfyUrl}
                    placeholder="http://127.0.0.1:8188"
                    onChange={(e) => setDraft({ ...draft, comfyUrl: e.target.value })}
                  />
                  <button
                    type="button"
                    className="fc-btn-secondary"
                    onClick={handleTestComfy}
                    disabled={testing}
                  >
                    {testing ? '检测中...' : '测试连接'}
                  </button>
                </div>
              </label>

              {testResult && (
                <div className={`fc-alert ${testResult.ok ? 'ok' : 'err'}`}>
                  {testResult.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                  <span>{testResult.detail}</span>
                </div>
              )}

              <label className="fc-field">
                <span>默认大模型 Checkpoint 文件名</span>
                <input
                  className="fc-input"
                  value={draft.comfyCheckpoint}
                  placeholder="v1-5-pruned-emaonly.safetensors"
                  onChange={(e) => setDraft({ ...draft, comfyCheckpoint: e.target.value })}
                />
              </label>
            </div>
          )}

          {draft.mode === 'openai' && (
            <div className="fc-form-box">
              <label className="fc-field">
                <span>API Base URL</span>
                <input
                  className="fc-input"
                  value={draft.openaiBaseUrl}
                  placeholder="https://api.openai.com/v1"
                  onChange={(e) => setDraft({ ...draft, openaiBaseUrl: e.target.value })}
                />
              </label>
              <label className="fc-field">
                <span>API Key（仅存本机配置目录，不上传任何服务器）</span>
                <input
                  type="password"
                  className="fc-input"
                  value={draft.openaiApiKey}
                  placeholder="sk-..."
                  onChange={(e) => setDraft({ ...draft, openaiApiKey: e.target.value })}
                />
              </label>
              <div className="fc-grid-3">
                <label className="fc-field">
                  <span>对话/剧本模型</span>
                  <input
                    className="fc-input"
                    value={draft.openaiChatModel}
                    onChange={(e) => setDraft({ ...draft, openaiChatModel: e.target.value })}
                  />
                </label>
                <label className="fc-field">
                  <span>生图模型</span>
                  <input
                    className="fc-input"
                    value={draft.openaiImageModel}
                    onChange={(e) => setDraft({ ...draft, openaiImageModel: e.target.value })}
                  />
                </label>
                <label className="fc-field">
                  <span>视频模型</span>
                  <input
                    className="fc-input"
                    value={draft.openaiVideoModel}
                    onChange={(e) => setDraft({ ...draft, openaiVideoModel: e.target.value })}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="fc-modal-footer">
          <button type="button" className="fc-btn-secondary" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="fc-btn-primary"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
};
