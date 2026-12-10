import React, { useEffect, useRef, useState } from 'react';
import { Brush, Check, Eraser, RotateCcw, X } from 'lucide-react';

interface ImageAnnotatorModalProps {
  imageSrc: string;
  nodeLabel: string;
  onSave: (annotatedDataUrl: string) => void;
  onClose: () => void;
}

export const ImageAnnotatorModal: React.FC<ImageAnnotatorModalProps> = ({
  imageSrc,
  nodeLabel,
  onSave,
  onClose,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [brushColor, setBrushColor] = useState('#ef4444');
  const [brushSize, setBrushSize] = useState(14);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [drawing, setDrawing] = useState(false);
  const historyRef = useRef<ImageData[]>([]);
  const [dims, setDims] = useState({ width: 720, height: 480 });

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxW = 760;
      const maxH = 500;
      const scale = Math.min(1, maxW / img.width, maxH / img.height);
      const w = Math.max(320, Math.round(img.width * scale));
      const h = Math.max(240, Math.round(img.height * scale));
      setDims({ width: w, height: h });

      requestAnimationFrame(() => {
        const bg = bgCanvasRef.current;
        const draw = drawCanvasRef.current;
        if (!bg || !draw) return;
        bg.width = w;
        bg.height = h;
        draw.width = w;
        draw.height = h;
        const bctx = bg.getContext('2d')!;
        bctx.clearRect(0, 0, w, h);
        bctx.drawImage(img, 0, 0, w, h);
        const dctx = draw.getContext('2d')!;
        dctx.clearRect(0, 0, w, h);
        historyRef.current = [dctx.getImageData(0, 0, w, h)];
      });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * dims.width,
      y: ((e.clientY - rect.top) / rect.height) * dims.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const draw = drawCanvasRef.current;
    if (!draw) return;
    const ctx = draw.getContext('2d')!;
    historyRef.current.push(ctx.getImageData(0, 0, dims.width, dims.height));
    if (historyRef.current.length > 25) historyRef.current.shift();

    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = brushColor;
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setDrawing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext('2d')!;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setDrawing(false);
  };

  const handleUndo = () => {
    const draw = drawCanvasRef.current;
    if (!draw || historyRef.current.length === 0) return;
    const ctx = draw.getContext('2d')!;
    const prev = historyRef.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
  };

  const handleSave = () => {
    const bg = bgCanvasRef.current;
    const draw = drawCanvasRef.current;
    if (!bg || !draw) return;
    const merged = document.createElement('canvas');
    merged.width = dims.width;
    merged.height = dims.height;
    const ctx = merged.getContext('2d')!;
    ctx.drawImage(bg, 0, 0);
    ctx.drawImage(draw, 0, 0);
    onSave(merged.toDataURL('image/png'));
  };

  return (
    <div className="fc-modal-backdrop" onClick={onClose}>
      <div className="fc-modal fc-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="fc-modal-header">
          <div className="fc-row-gap">
            <Brush size={16} />
            <span>画笔标注 / 局改蒙版：{nodeLabel}</span>
          </div>
          <button type="button" className="fc-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="fc-annotator-toolbar">
          <button
            type="button"
            className={`fc-btn-secondary-xs ${tool === 'brush' ? 'active' : ''}`}
            onClick={() => setTool('brush')}
          >
            <Brush size={13} /> 画笔
          </button>
          <button
            type="button"
            className={`fc-btn-secondary-xs ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
          >
            <Eraser size={13} /> 橡皮擦
          </button>
          <div className="fc-row-gap">
            {['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ffffff'].map((c) => (
              <button
                key={c}
                type="button"
                className={`fc-swatch ${brushColor === c ? 'active' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => {
                  setBrushColor(c);
                  setTool('brush');
                }}
              />
            ))}
          </div>
          <label className="fc-row-gap fc-muted-xs">
            <span>粗细 {brushSize}px</span>
            <input
              type="range"
              min={4}
              max={48}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
          </label>
          <button type="button" className="fc-btn-secondary-xs" onClick={handleUndo}>
            <RotateCcw size={13} /> 撤销笔迹
          </button>
        </div>

        <div className="fc-annotator-stage">
          <div
            className="fc-annotator-layers"
            style={{ width: dims.width, height: dims.height }}
          >
            <canvas ref={bgCanvasRef} className="fc-annotator-canvas" />
            <canvas
              ref={drawCanvasRef}
              className="fc-annotator-canvas fc-annotator-draw"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            />
          </div>
        </div>

        <div className="fc-modal-footer">
          <button type="button" className="fc-btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="button" className="fc-btn-primary" onClick={handleSave}>
            <Check size={14} /> 保存标注到参考图节点
          </button>
        </div>
      </div>
    </div>
  );
};
