import type {
  AppSettings,
  AspectRatio,
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  MediaOutputItem,
} from '../types/canvas';

export interface CollectedInputs {
  prompts: string[];
  negativePrompts: string[];
  refImages: string[];
  audios: string[];
  videos: string[];
  mediaItems: MediaOutputItem[];
}

export function getDimensionsForAspect(ratio: AspectRatio = '16:9'): { width: number; height: number } {
  switch (ratio) {
    case '9:16':
      return { width: 576, height: 1024 };
    case '1:1':
      return { width: 768, height: 768 };
    case '4:3':
      return { width: 896, height: 672 };
    case '16:9':
    default:
      return { width: 1024, height: 576 };
  }
}

export function topologicalSort(nodeIds: string[], edges: CanvasEdge[]): string[] {
  const subset = new Set(nodeIds);
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adj.set(id, []);
  }

  for (const edge of edges) {
    if (!subset.has(edge.source) || !subset.has(edge.target) || edge.source === edge.target) {
      continue;
    }
    adj.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of nodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  const result: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    result.push(curr);
    for (const nextId of adj.get(curr) ?? []) {
      const deg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, deg);
      if (deg === 0) {
        queue.push(nextId);
      }
    }
  }

  // Append remaining nodes if a cycle exists so execution never hangs
  for (const id of nodeIds) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export function getUpstreamSubgraph(
  targetId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[]
): string[] {
  const validIds = new Set(nodes.filter((n) => n.type !== 'groupFrame' && n.type !== 'stickyNote').map((n) => n.id));
  if (!validIds.has(targetId)) return [];

  const visited = new Set<string>([targetId]);
  const stack = [targetId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const edge of edges) {
      if (edge.target === curr && validIds.has(edge.source) && !visited.has(edge.source)) {
        visited.add(edge.source);
        stack.push(edge.source);
      }
    }
  }

  return topologicalSort(Array.from(visited), edges);
}

export function getDownstreamSubgraph(
  startId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[]
): string[] {
  const validIds = new Set(nodes.filter((n) => n.type !== 'groupFrame' && n.type !== 'stickyNote').map((n) => n.id));
  if (!validIds.has(startId)) return [];

  const visited = new Set<string>([startId]);
  const stack = [startId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const edge of edges) {
      if (edge.source === curr && validIds.has(edge.target) && !visited.has(edge.target)) {
        visited.add(edge.target);
        stack.push(edge.target);
      }
    }
  }

  return topologicalSort(Array.from(visited), edges);
}

export function collectNodeInputs(
  nodeId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[]
): CollectedInputs {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const incoming = edges.filter((e) => e.target === nodeId);

  const prompts: string[] = [];
  const negativePrompts: string[] = [];
  const refImages: string[] = [];
  const audios: string[] = [];
  const videos: string[] = [];
  const mediaItems: MediaOutputItem[] = [];

  for (const edge of incoming) {
    const src = nodeMap.get(edge.source);
    if (!src || src.data.bypassed) continue;

    if (src.type === 'prompt') {
      if (src.data.text?.trim()) prompts.push(src.data.text.trim());
      if (src.data.negativeText?.trim()) negativePrompts.push(src.data.negativeText.trim());
    } else if (src.type === 'batch') {
      const lines = String(src.data.variantsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const idx = src.data.activeVariantIndex ?? 0;
      const picked = lines[idx % Math.max(1, lines.length)];
      if (picked) prompts.push(picked);
    } else if (src.type === 'scriptSplitter') {
      const shots = src.data.shots ?? [];
      if (shots.length > 0) prompts.push(shots[0]);
    } else if (src.type === 'imageInput') {
      const img = src.data.maskDataUrl || src.data.mediaDataUrl;
      if (img) {
        refImages.push(img);
        mediaItems.push({
          id: `${src.id}-img`,
          kind: 'image',
          dataUrl: img,
          filename: src.data.mediaName || `${src.data.label}.png`,
          title: src.data.label,
          sourceNodeId: src.id,
          createdAt: Date.now(),
        });
      }
    } else if (src.type === 'audioInput') {
      if (src.data.mediaDataUrl) audios.push(src.data.mediaDataUrl);
    } else if (src.type === 'videoInput') {
      if (src.data.mediaDataUrl) {
        videos.push(src.data.mediaDataUrl);
        mediaItems.push({
          id: `${src.id}-vid`,
          kind: 'video',
          dataUrl: src.data.mediaDataUrl,
          filename: src.data.mediaName || `${src.data.label}.mp4`,
          title: src.data.label,
          sourceNodeId: src.id,
          createdAt: Date.now(),
        });
      }
    } else if (src.type === 'imageGen') {
      const imgs = src.data.outputImages ?? [];
      for (const item of imgs) {
        refImages.push(item.dataUrl);
        mediaItems.push(item);
      }
    } else if (src.type === 'videoGen') {
      if (src.data.outputVideo) {
        videos.push(src.data.outputVideo.dataUrl);
        mediaItems.push(src.data.outputVideo);
      }
    } else if (src.type === 'outputGallery') {
      for (const item of src.data.galleryItems ?? []) {
        if (item.kind === 'image') refImages.push(item.dataUrl);
        if (item.kind === 'video') videos.push(item.dataUrl);
        mediaItems.push(item);
      }
    }
  }

  return { prompts, negativePrompts, refImages, audios, videos, mediaItems };
}

export function splitScriptIntoShots(scriptText: string): string[] {
  const cleaned = String(scriptText || '').trim();
  if (!cleaned) return [];

  const rawLines = cleaned
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:镜头|分镜|Shot|#)?\s*\d+[.、:：)\]]\s*/i, '').trim())
    .filter(Boolean);

  if (rawLines.length >= 2) {
    return rawLines.slice(0, 12);
  }

  // Split single-paragraph story into visual sentence beats
  const clauses = cleaned
    .split(/[。！？；!?;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  if (clauses.length >= 2) {
    return clauses.slice(0, 12);
  }
  return [cleaned];
}

export function injectComfyPlaceholders(
  workflow: Record<string, unknown>,
  params: {
    positivePrompt: string;
    negativePrompt: string;
    seed: number;
    steps: number;
    cfg: number;
    width: number;
    height: number;
    checkpoint: string;
  }
): Record<string, unknown> {
  const replaceStr = (str: string): unknown => {
    if (str === '{{SEED}}') return params.seed;
    if (str === '{{STEPS}}') return params.steps;
    if (str === '{{CFG}}') return params.cfg;
    if (str === '{{WIDTH}}') return params.width;
    if (str === '{{HEIGHT}}') return params.height;
    return str
      .split('{{POSITIVE_PROMPT}}')
      .join(params.positivePrompt)
      .split('{{NEGATIVE_PROMPT}}')
      .join(params.negativePrompt)
      .split('{{CHECKPOINT}}')
      .join(params.checkpoint)
      .split('{{SEED}}')
      .join(String(params.seed))
      .split('{{STEPS}}')
      .join(String(params.steps))
      .split('{{CFG}}')
      .join(String(params.cfg))
      .split('{{WIDTH}}')
      .join(String(params.width))
      .split('{{HEIGHT}}')
      .join(String(params.height));
  };

  const walk = (val: unknown): unknown => {
    if (typeof val === 'string') return replaceStr(val);
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === 'object') {
      const next: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val)) {
        next[k] = walk(v);
      }
      return next;
    }
    return val;
  };

  return walk(workflow) as Record<string, unknown>;
}

export function buildDefaultComfyWorkflow(params: {
  positivePrompt: string;
  negativePrompt: string;
  seed: number;
  steps: number;
  cfg: number;
  width: number;
  height: number;
  checkpoint: string;
  hasRefImage: boolean;
}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: params.checkpoint || 'v1-5-pruned-emaonly.safetensors' },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.positivePrompt, clip: ['1', 1] },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: { text: params.negativePrompt || 'lowres, blurry, watermark', clip: ['1', 1] },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: params.seed,
        steps: params.steps,
        cfg: params.cfg,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: params.hasRefImage ? 0.65 : 1.0,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: params.hasRefImage ? ['8', 0] : ['4', 0],
      },
    },
    '6': {
      class_type: 'VAEDecode',
      inputs: { samples: ['5', 0], vae: ['1', 2] },
    },
    '7': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: 'FreeCanvas', images: ['6', 0] },
    },
  };

  if (params.hasRefImage) {
    base['9'] = {
      class_type: 'LoadImage',
      inputs: { image: '{{REF_IMAGE_1}}', upload: 'image' },
    };
    base['8'] = {
      class_type: 'VAEEncode',
      inputs: { pixels: ['9', 0], vae: ['1', 2] },
    };
  } else {
    base['4'] = {
      class_type: 'EmptyLatentImage',
      inputs: { width: params.width, height: params.height, batch_size: 1 },
    };
  }

  return base;
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const chars = Array.from(text || '');
  const lines: string[] = [];
  let line = '';
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export async function renderDemoImageDataUrl(opts: {
  prompt: string;
  preset: string;
  ratio: AspectRatio;
  seed: number;
  refImages: string[];
  variantIdx: number;
}): Promise<string> {
  const { width, height } = getDimensionsForAspect(opts.ratio);
  if (typeof document === 'undefined') {
    return `data:text/plain;base64,`;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const paletteMap: Record<string, [string, string, string]> = {
    anima: ['#1e1b4b', '#be185d', '#38bdf8'],
    moss: ['#0f172a', '#0f766e', '#f59e0b'],
    flux: ['#111827', '#4338ca', '#10b981'],
    custom_comfy: ['#18181b', '#7c3aed', '#22d3ee'],
  };
  const [c1, c2, accent] = paletteMap[opts.preset] || paletteMap.anima;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Draw decorative light orbs seeded deterministically
  const orbShift = ((opts.seed + opts.variantIdx * 71) % 100) / 100;
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(width * (0.25 + orbShift * 0.5), height * 0.35, Math.min(width, height) * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Composite connected reference images cleanly onto the canvas
  if (opts.refImages.length > 0) {
    const loaded = (await Promise.all(opts.refImages.slice(0, 4).map(loadImageElement))).filter(
      (img): img is HTMLImageElement => Boolean(img)
    );
    if (loaded.length === 1) {
      ctx.save();
      ctx.globalAlpha = 0.86;
      const img = loaded[0];
      const scale = Math.max(width / img.width, height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.restore();
    } else if (loaded.length > 1) {
      const cardW = Math.min(260, (width - 80) / loaded.length);
      const cardH = Math.round(cardW * 0.78);
      const totalW = loaded.length * cardW + (loaded.length - 1) * 16;
      const startX = (width - totalW) / 2;
      const startY = Math.max(76, (height - cardH) * 0.42);
      loaded.forEach((img, i) => {
        const x = startX + i * (cardW + 16);
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 4, startY - 4, cardW + 8, cardH + 8, 12);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(x, startY, cardW, cardH, 8);
        ctx.clip();
        ctx.drawImage(img, x, startY, cardW, cardH);
        ctx.restore();
      });
    }
  }

  // Bottom HUD bar with prompt & metadata
  const hudH = Math.min(138, Math.round(height * 0.28));
  ctx.fillStyle = 'rgba(7, 10, 18, 0.78)';
  ctx.fillRect(0, height - hudH, width, hudH);

  ctx.fillStyle = accent;
  ctx.font = '600 15px sans-serif';
  ctx.fillText(
    `FreeCanvas 本地沙盒成图 · 预设: ${opts.preset.toUpperCase()} · Seed: ${opts.seed + opts.variantIdx} · ${width}x${height}`,
    24,
    height - hudH + 28
  );

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '18px sans-serif';
  const lines = wrapTextLines(ctx, opts.prompt || '（未输入提示词，使用默认画面构图）', width - 48, 3);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 24, height - hudH + 58 + idx * 24);
  });

  return canvas.toDataURL('image/png');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Blob 转换失败'));
    reader.readAsDataURL(blob);
  });
}

export async function renderDemoVideoDataUrl(opts: {
  prompt: string;
  videoMode: string;
  ratio: AspectRatio;
  durationSec: number;
  refImages: string[];
  seed: number;
}): Promise<string> {
  const baseDims = getDimensionsForAspect(opts.ratio);
  const width = Math.round(baseDims.width * 0.75);
  const height = Math.round(baseDims.height * 0.75);

  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    // Graceful fallback when running in headless Node tests
    return renderDemoImageDataUrl({
      prompt: opts.prompt,
      preset: opts.videoMode,
      ratio: opts.ratio,
      seed: opts.seed,
      refImages: opts.refImages,
      variantIdx: 0,
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const loaded = (await Promise.all(opts.refImages.slice(0, 4).map(loadImageElement))).filter(
    (img): img is HTMLImageElement => Boolean(img)
  );

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(100);

  const totalFrames = 48; // ~2 seconds smooth animated preview representing the requested duration
  for (let frame = 0; frame < totalFrames; frame += 1) {
    const progress = frame / (totalFrames - 1);
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.5, '#3b0764');
    bgGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    if (loaded.length > 0) {
      const imgIdx = Math.min(loaded.length - 1, Math.floor(progress * loaded.length));
      const img = loaded[imgIdx];
      const zoom = 1.0 + progress * 0.14;
      const panX = Math.sin(progress * Math.PI) * 22;
      const scale = Math.max(width / img.width, height / img.height) * zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.drawImage(img, (width - dw) / 2 - panX, (height - dh) / 2, dw, dh);
      ctx.restore();
    }

    // Animated cherry/light particles
    ctx.save();
    for (let p = 0; p < 18; p += 1) {
      const px = ((p * 83 + frame * 7) % (width + 40)) - 20;
      const py = ((p * 61 + frame * 5) % (height - 80));
      ctx.fillStyle = p % 2 === 0 ? 'rgba(249, 168, 212, 0.72)' : 'rgba(125, 211, 252, 0.65)';
      ctx.beginPath();
      ctx.ellipse(px, py, 5, 3, progress * Math.PI + p, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Top timecode badge & bottom caption
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(14, 14, 340, 30);
    ctx.fillStyle = '#c084fc';
    ctx.font = '600 13px sans-serif';
    const simSec = (progress * opts.durationSec).toFixed(1);
    ctx.fillText(`Ref2VA 视频沙盒预览 · ${simSec}s / ${opts.durationSec}s · 参考图 ${loaded.length} 张`, 24, 34);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
    ctx.fillRect(0, height - 64, width, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '15px sans-serif';
    const lines = wrapTextLines(ctx, opts.prompt || '动态镜头运镜预览', width - 36, 2);
    lines.forEach((ln, idx) => ctx.fillText(ln, 18, height - 38 + idx * 20));

    await new Promise((r) => setTimeout(r, 34));
  }

  recorder.stop();
  const blob = await stopped;
  return blobToDataUrl(blob);
}

async function performHttpRequest(req: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  responseType?: 'json' | 'text' | 'dataUrl';
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  if (typeof window !== 'undefined' && window.freeCanvasDesktop?.httpRequest) {
    return window.freeCanvasDesktop.httpRequest(req);
  }
  try {
    const method = (req.method || 'GET').toUpperCase();
    const headers: Record<string, string> = { ...(req.headers || {}) };
    let body: string | undefined;
    if (req.body !== undefined && req.body !== null && method !== 'GET') {
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(req.url, { method, headers, body });
    if (req.responseType === 'dataUrl') {
      const blob = await res.blob();
      const data = await blobToDataUrl(blob);
      return { ok: res.ok, status: res.status, data };
    }
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // ignore
    }
    return { ok: res.ok, status: res.status, data: parsed, error: res.ok ? undefined : text };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function testComfyConnection(baseUrl: string): Promise<{ ok: boolean; detail: string }> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await performHttpRequest({ url: `${cleanUrl}/system_stats`, timeoutMs: 8000 });
  if (!res.ok) {
    return { ok: false, detail: res.error || `连接失败 (HTTP ${res.status})` };
  }
  const sys = res.data as { system?: { comfyui_version?: string; os?: string } } | null;
  const ver = sys?.system?.comfyui_version ? `ComfyUI v${sys.system.comfyui_version}` : 'ComfyUI 服务在线';
  return { ok: true, detail: `连接成功：${ver}` };
}

export async function polishPromptText(text: string, settings: AppSettings): Promise<string> {
  const base = text.trim() || '古装少女站在樱花纷飞的石板街上回眸微笑';
  if (settings.mode === 'openai' && settings.openaiApiKey.trim()) {
    const url = `${settings.openaiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    const res = await performHttpRequest({
      url,
      method: 'POST',
      headers: { Authorization: `Bearer ${settings.openaiApiKey.trim()}` },
      body: {
        model: settings.openaiChatModel || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: '你是专业 AI 漫剧与影视分镜提示词师。请把用户输入润色为可直接用于生图/生视频的精细中文画面与运镜描述，保留原意并补充光线、构图、景别与质感，只输出润色后的描述本身。',
          },
          { role: 'user', content: base },
        ],
      },
      timeoutMs: 30000,
    });
    const choices = (res.data as { choices?: Array<{ message?: { content?: string } }> })?.choices;
    const content = choices?.[0]?.message?.content?.trim();
    if (res.ok && content) return content;
  }

  return `${base}，电影级浅景深，柔和春日逆光，发丝与衣袂随微风轻扬，精致细节与电影胶片质感，高动态范围光影`;
}

export async function runNodeExecution(
  node: CanvasNode,
  allNodes: CanvasNode[],
  allEdges: CanvasEdge[],
  settings: AppSettings
): Promise<Partial<CanvasNodeData>> {
  if (node.data.bypassed) {
    return { status: 'idle', error: undefined };
  }

  const inputs = collectNodeInputs(node.id, allNodes, allEdges);

  if (node.type === 'prompt' || node.type === 'imageInput' || node.type === 'audioInput' || node.type === 'videoInput' || node.type === 'batch') {
    return { status: 'done', error: undefined };
  }

  if (node.type === 'scriptSplitter') {
    const raw = node.data.scriptText || inputs.prompts.join('\n');
    let shots = splitScriptIntoShots(raw);
    if (settings.mode === 'openai' && settings.openaiApiKey.trim() && raw.trim()) {
      const url = `${settings.openaiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await performHttpRequest({
        url,
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.openaiApiKey.trim()}` },
        body: {
          model: settings.openaiChatModel || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: '把剧情拆分成3到8条连续的中文分镜画面提示词，每行一条，不要编号前缀，每条包含景别、主体动作和环境光线。',
            },
            { role: 'user', content: raw },
          ],
        },
        timeoutMs: 30000,
      });
      const content = (res.data as { choices?: Array<{ message?: { content?: string } }> })?.choices?.[0]?.message?.content;
      if (res.ok && content) {
        shots = splitScriptIntoShots(content);
      }
    }
    return { status: 'done', error: undefined, shots };
  }

  if (node.type === 'outputGallery') {
    return {
      status: 'done',
      error: undefined,
      galleryItems: inputs.mediaItems,
    };
  }

  if (node.type === 'imageGen') {
    const prompt = inputs.prompts.join('，') || '电影质感二次元插画，柔和逆光';
    const negativePrompt = inputs.negativePrompts.join('，') || 'lowres, blurry';
    const ratio = node.data.aspectRatio || '16:9';
    const { width, height } = getDimensionsForAspect(ratio);
    const seed = node.data.randomSeed === false && node.data.seed ? node.data.seed : Math.floor(Math.random() * 99999999);
    const steps = node.data.steps || 20;
    const cfg = node.data.cfg || 7;
    const count = Math.min(4, Math.max(1, node.data.batchCount || 1));

    if (settings.mode === 'comfyui') {
      if (!window.freeCanvasDesktop?.comfyRunWorkflow) {
        throw new Error('ComfyUI 后端调用仅在桌面端运行时可用');
      }
      let workflowObj: Record<string, unknown>;
      if (node.data.stylePreset === 'custom_comfy' && node.data.customComfyWorkflow?.trim()) {
        workflowObj = injectComfyPlaceholders(JSON.parse(node.data.customComfyWorkflow), {
          positivePrompt: prompt,
          negativePrompt,
          seed,
          steps,
          cfg,
          width,
          height,
          checkpoint: settings.comfyCheckpoint,
        });
      } else {
        workflowObj = buildDefaultComfyWorkflow({
          positivePrompt: prompt,
          negativePrompt,
          seed,
          steps,
          cfg,
          width,
          height,
          checkpoint: settings.comfyCheckpoint,
          hasRefImage: inputs.refImages.length > 0,
        });
      }
      const uploads = inputs.refImages.slice(0, 4).map((dataUrl, i) => ({
        placeholder: `{{REF_IMAGE_${i + 1}}}`,
        dataUrl,
        filename: `freecanvas_ref_${i + 1}.png`,
      }));
      const result = await window.freeCanvasDesktop.comfyRunWorkflow({
        baseUrl: settings.comfyUrl,
        workflow: workflowObj,
        uploads,
      });
      if (!result.ok || !result.outputs?.length) {
        throw new Error(result.error || 'ComfyUI 未返回图像结果');
      }
      const outputImages: MediaOutputItem[] = result.outputs.map((out, i) => ({
        id: `${node.id}-out-${Date.now()}-${i}`,
        kind: out.kind,
        dataUrl: out.dataUrl,
        filename: out.filename,
        title: node.data.label,
        sourceNodeId: node.id,
        createdAt: Date.now(),
      }));
      return { status: 'done', error: undefined, seed, outputImages };
    }

    if (settings.mode === 'openai') {
      if (!settings.openaiApiKey.trim()) {
        throw new Error('请先在右上角「算力与 API 设置」填入 API Key，或切回本地演示沙盒模式');
      }
      const url = `${settings.openaiBaseUrl.replace(/\/+$/, '')}/images/generations`;
      const res = await performHttpRequest({
        url,
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.openaiApiKey.trim()}` },
        body: {
          model: settings.openaiImageModel || 'gpt-image-1',
          prompt,
          n: count,
          size: ratio === '9:16' ? '1024x1792' : ratio === '1:1' ? '1024x1024' : '1792x1024',
          response_format: 'b64_json',
        },
        timeoutMs: 120000,
      });
      if (!res.ok) {
        throw new Error(res.error || `图像 API 返回错误 (HTTP ${res.status})`);
      }
      const rawItems = (res.data as { data?: Array<{ b64_json?: string; url?: string }> })?.data || [];
      const outputImages: MediaOutputItem[] = [];
      for (let i = 0; i < rawItems.length; i += 1) {
        const entry = rawItems[i];
        let dataUrl = entry.b64_json ? `data:image/png;base64,${entry.b64_json}` : '';
        if (!dataUrl && entry.url) {
          const dl = await performHttpRequest({ url: entry.url, responseType: 'dataUrl', timeoutMs: 60000 });
          if (dl.ok && typeof dl.data === 'string') dataUrl = dl.data;
        }
        if (dataUrl) {
          outputImages.push({
            id: `${node.id}-api-${Date.now()}-${i}`,
            kind: 'image',
            dataUrl,
            filename: `freecanvas_img_${seed}_${i + 1}.png`,
            title: node.data.label,
            sourceNodeId: node.id,
            createdAt: Date.now(),
          });
        }
      }
      if (outputImages.length === 0) {
        throw new Error('API 响应成功但未解析到可用图像数据');
      }
      return { status: 'done', error: undefined, seed, outputImages };
    }

    // Demo sandbox mode (100% offline, instant visual output)
    const outputImages: MediaOutputItem[] = [];
    for (let i = 0; i < count; i += 1) {
      const dataUrl = await renderDemoImageDataUrl({
        prompt,
        preset: node.data.stylePreset || 'anima',
        ratio,
        seed,
        refImages: inputs.refImages,
        variantIdx: i,
      });
      outputImages.push({
        id: `${node.id}-demo-${Date.now()}-${i}`,
        kind: 'image',
        dataUrl,
        filename: `freecanvas_demo_${seed + i}.png`,
        title: node.data.label,
        sourceNodeId: node.id,
        createdAt: Date.now(),
      });
    }
    return { status: 'done', error: undefined, seed, outputImages };
  }

  if (node.type === 'videoGen') {
    const prompt = inputs.prompts.join('，') || '镜头缓慢推进，光影自然流动';
    const ratio = node.data.aspectRatio || '16:9';
    const { width, height } = getDimensionsForAspect(ratio);
    const seed = node.data.randomSeed === false && node.data.seed ? node.data.seed : Math.floor(Math.random() * 99999999);
    const durationSec = node.data.durationSec || 5;

    if (settings.mode === 'comfyui') {
      if (!node.data.customComfyWorkflow?.trim()) {
        throw new Error('ComfyUI 模式下请在右侧属性面板粘贴你的视频推理工作流（workflow_api.json），或切到本地演示沙盒体验');
      }
      if (!window.freeCanvasDesktop?.comfyRunWorkflow) {
        throw new Error('ComfyUI 后端调用仅在桌面端运行时可用');
      }
      const workflowObj = injectComfyPlaceholders(JSON.parse(node.data.customComfyWorkflow), {
        positivePrompt: prompt,
        negativePrompt: inputs.negativePrompts.join('，'),
        seed,
        steps: 20,
        cfg: 6,
        width,
        height,
        checkpoint: settings.comfyCheckpoint,
      });
      const uploads = inputs.refImages.slice(0, 4).map((dataUrl, i) => ({
        placeholder: `{{REF_IMAGE_${i + 1}}}`,
        dataUrl,
        filename: `freecanvas_vref_${i + 1}.png`,
      }));
      const result = await window.freeCanvasDesktop.comfyRunWorkflow({
        baseUrl: settings.comfyUrl,
        workflow: workflowObj,
        uploads,
        timeoutMs: 300000,
      });
      if (!result.ok || !result.outputs?.length) {
        throw new Error(result.error || 'ComfyUI 视频工作流未返回结果');
      }
      const first = result.outputs[0];
      return {
        status: 'done',
        error: undefined,
        seed,
        outputVideo: {
          id: `${node.id}-vid-${Date.now()}`,
          kind: first.kind,
          dataUrl: first.dataUrl,
          filename: first.filename,
          title: node.data.label,
          sourceNodeId: node.id,
          createdAt: Date.now(),
        },
      };
    }

    if (settings.mode === 'openai') {
      if (!settings.openaiApiKey.trim()) {
        throw new Error('请先在「算力与 API 设置」配置视频接口 Key，或切换到本地演示沙盒模式');
      }
      const url = `${settings.openaiBaseUrl.replace(/\/+$/, '')}/videos/generations`;
      const res = await performHttpRequest({
        url,
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.openaiApiKey.trim()}` },
        body: {
          model: settings.openaiVideoModel || 'sora-2',
          prompt,
          duration: durationSec,
          reference_images: inputs.refImages.slice(0, 3),
        },
        timeoutMs: 180000,
      });
      const vidUrl = (res.data as { data?: Array<{ url?: string }> })?.data?.[0]?.url;
      if (!res.ok || !vidUrl) {
        throw new Error(res.error || '当前 API 节点未返回可直接下载的视频地址（部分接口需改用 ComfyUI 或异步轮询工作流）');
      }
      const dl = await performHttpRequest({ url: vidUrl, responseType: 'dataUrl', timeoutMs: 120000 });
      if (!dl.ok || typeof dl.data !== 'string') {
        throw new Error('下载生成的视频文件失败');
      }
      return {
        status: 'done',
        error: undefined,
        seed,
        outputVideo: {
          id: `${node.id}-vid-${Date.now()}`,
          kind: 'video',
          dataUrl: dl.data,
          filename: `freecanvas_video_${seed}.mp4`,
          title: node.data.label,
          sourceNodeId: node.id,
          createdAt: Date.now(),
        },
      };
    }

    // Demo sandbox mode: real animated WebM video output
    const videoDataUrl = await renderDemoVideoDataUrl({
      prompt,
      videoMode: node.data.videoMode || 'ref2va',
      ratio,
      durationSec,
      refImages: inputs.refImages,
      seed,
    });
    return {
      status: 'done',
      error: undefined,
      seed,
      outputVideo: {
        id: `${node.id}-demo-vid-${Date.now()}`,
        kind: 'video',
        dataUrl: videoDataUrl,
        filename: `freecanvas_ref2va_${seed}.webm`,
        title: node.data.label,
        sourceNodeId: node.id,
        createdAt: Date.now(),
      },
    };
  }

  return { status: 'done', error: undefined };
}
