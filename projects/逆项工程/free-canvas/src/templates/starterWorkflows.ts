import type {
  AppSettings,
  CanvasEdge,
  CanvasNode,
  CanvasNodeData,
  CanvasNodeType,
  CanvasTab,
  PortKind,
  WorkspaceSnapshot,
} from '../types/canvas';
import {
  SAMPLE_CHARACTER_SVG,
  SAMPLE_SCENE_SVG,
  generateDemoWavDataUrl,
} from '../utils/mediaSamples';

export interface NodeCatalogEntry {
  type: CanvasNodeType;
  category: '输入与剧本' | 'AI 生成引擎' | '编排与输出';
  title: string;
  subtitle: string;
  accent: string;
  acceptsInputs: PortKind[];
  producesOutput?: PortKind;
  defaultData: CanvasNodeData;
}

export const DEFAULT_COMFY_WORKFLOW_TEMPLATE = JSON.stringify(
  {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: '{{CHECKPOINT}}' },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: { text: '{{POSITIVE_PROMPT}}', clip: ['1', 1] },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: { text: '{{NEGATIVE_PROMPT}}', clip: ['1', 1] },
    },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: { width: '{{WIDTH}}', height: '{{HEIGHT}}', batch_size: 1 },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: '{{SEED}}',
        steps: '{{STEPS}}',
        cfg: '{{CFG}}',
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1.0,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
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
  },
  null,
  2
);

export const NODE_CATALOG: NodeCatalogEntry[] = [
  {
    type: 'prompt',
    category: '输入与剧本',
    title: '提示词 / 文本节点',
    subtitle: '正/负向描述、快捷运镜标签与 AI 润色',
    accent: '#38bdf8',
    acceptsInputs: ['text'],
    producesOutput: 'text',
    defaultData: {
      label: '提示词节点',
      status: 'idle',
      text: '古装少女在樱花纷飞的石板路缓步前行，微微回眸微笑，春日柔和逆光',
      negativeText: 'lowres, blurry, deformed hands, watermark',
    },
  },
  {
    type: 'scriptSplitter',
    category: '输入与剧本',
    title: '剧本拆解分镜节点',
    subtitle: '粘贴剧情文本，一键拆出多条连续分镜铺上画布',
    accent: '#60a5fa',
    acceptsInputs: ['text'],
    producesOutput: 'text',
    defaultData: {
      label: '剧本拆解分镜',
      status: 'idle',
      scriptText:
        '镜头1：清晨薄雾中，古装少女站在樱花大道起点远眺。\n镜头2：微风吹起花瓣，她提裙沿石板路缓缓向前走去。\n镜头3：近景特写，少女听到身后呼唤，轻巧回头温柔微笑。',
      shots: [],
    },
  },
  {
    type: 'imageInput',
    category: '输入与剧本',
    title: '参考图 / 角色素材',
    subtitle: '本地传图、拖拽粘贴、支持画笔标注与蒙版',
    accent: '#10b981',
    acceptsInputs: [],
    producesOutput: 'image',
    defaultData: {
      label: '参考图节点',
      status: 'idle',
      mediaDataUrl: SAMPLE_CHARACTER_SVG,
      mediaName: 'character_ref.svg',
    },
  },
  {
    type: 'audioInput',
    category: '输入与剧本',
    title: '配音 / 音频参考',
    subtitle: '上传配音或生成合成音轨用于音画同步生视频',
    accent: '#f59e0b',
    acceptsInputs: [],
    producesOutput: 'audio',
    defaultData: {
      label: '音频 / 配音节点',
      status: 'idle',
      mediaDataUrl: '',
      mediaName: '未加载音频',
    },
  },
  {
    type: 'videoInput',
    category: '输入与剧本',
    title: '参考视频输入',
    subtitle: '导入参考视频用于动作迁移或成片对比',
    accent: '#a78bfa',
    acceptsInputs: [],
    producesOutput: 'video',
    defaultData: {
      label: '参考视频节点',
      status: 'idle',
      mediaDataUrl: '',
      mediaName: '未加载视频',
    },
  },
  {
    type: 'imageGen',
    category: 'AI 生成引擎',
    title: 'AI 图像生成节点',
    subtitle: '支持 Anima 插画 / MOSS 写实文字 / 参考图一致性 / ComfyUI',
    accent: '#34d399',
    acceptsInputs: ['text', 'image'],
    producesOutput: 'image',
    defaultData: {
      label: 'AI 图像生成',
      status: 'idle',
      stylePreset: 'anima',
      aspectRatio: '16:9',
      steps: 24,
      cfg: 7,
      seed: 428109,
      randomSeed: true,
      batchCount: 1,
      customComfyWorkflow: DEFAULT_COMFY_WORKFLOW_TEMPLATE,
      outputImages: [],
    },
  },
  {
    type: 'videoGen',
    category: 'AI 生成引擎',
    title: '多参考图生视频 (Ref2VA)',
    subtitle: '多角色/场景参考图 + 运镜提示词 + 音频驱动生视频',
    accent: '#c084fc',
    acceptsInputs: ['image', 'text', 'audio'],
    producesOutput: 'video',
    defaultData: {
      label: '多参考图生视频 (Ref2VA)',
      status: 'idle',
      videoMode: 'ref2va',
      aspectRatio: '16:9',
      durationSec: 5,
      motionStrength: 0.72,
      fps: 24,
      seed: 774210,
      randomSeed: true,
      customComfyWorkflow: '',
      outputVideo: null,
    },
  },
  {
    type: 'batch',
    category: '编排与输出',
    title: '批量变体节点',
    subtitle: '按多行描述词切换不同镜头批次喂给生成节点',
    accent: '#fb923c',
    acceptsInputs: [],
    producesOutput: 'text',
    defaultData: {
      label: '批量变体节点',
      status: 'idle',
      variantsText: '日出暖光侧逆光镜头\n赛博雨夜霓虹反射镜头\n水墨丹青古风长卷镜头',
      activeVariantIndex: 0,
    },
  },
  {
    type: 'outputGallery',
    category: '编排与输出',
    title: '成片输出与预览画廊',
    subtitle: '汇总上游图片与视频结果，支持大图对比与保存本地',
    accent: '#f43f5e',
    acceptsInputs: ['image', 'video'],
    producesOutput: undefined,
    defaultData: {
      label: '成片输出画廊',
      status: 'idle',
      galleryItems: [],
    },
  },
  {
    type: 'stickyNote',
    category: '编排与输出',
    title: '自由便签卡片',
    subtitle: '在无限画布任意位置记录镜头备注与灵感',
    accent: '#fbbf24',
    acceptsInputs: [],
    producesOutput: undefined,
    defaultData: {
      label: '导演备注便签',
      noteText: '提示：拖出任意节点右侧圆点到空白处即可快速创建并自动连线；框选多个节点按 Ctrl+G 可编组管理。',
      noteColor: 'amber',
    },
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  mode: 'demo',
  comfyUrl: 'http://127.0.0.1:8188',
  comfyCheckpoint: 'v1-5-pruned-emaonly.safetensors',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiApiKey: '',
  openaiChatModel: 'gpt-4o-mini',
  openaiImageModel: 'gpt-image-1',
  openaiVideoModel: 'sora-2',
};

export function createNodeInstance(
  type: CanvasNodeType,
  position: { x: number; y: number },
  overrides?: Partial<CanvasNodeData>
): CanvasNode {
  const entry = NODE_CATALOG.find((item) => item.type === type);
  const id = `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const baseData: CanvasNodeData = entry
    ? JSON.parse(JSON.stringify(entry.defaultData))
    : { label: '画布节点' };

  return {
    id,
    type,
    position,
    data: {
      ...baseData,
      ...(overrides || {}),
    },
  };
}

export function createRef2VATemplateTab(): CanvasTab {
  const wavUrl = generateDemoWavDataUrl(1.5);
  const nodes: CanvasNode[] = [
    {
      id: 'ref-char-1',
      type: 'imageInput',
      position: { x: 60, y: 60 },
      data: {
        label: '角色参考图 · 古装少女',
        status: 'done',
        mediaDataUrl: SAMPLE_CHARACTER_SVG,
        mediaName: 'character_girl.svg',
      },
    },
    {
      id: 'ref-scene-1',
      type: 'imageInput',
      position: { x: 60, y: 400 },
      data: {
        label: '场景参考图 · 樱花古街',
        status: 'done',
        mediaDataUrl: SAMPLE_SCENE_SVG,
        mediaName: 'sakura_street.svg',
      },
    },
    {
      id: 'prompt-ref2va-1',
      type: 'prompt',
      position: { x: 430, y: 70 },
      data: {
        label: '镜头运镜提示词',
        status: 'done',
        text: '古装少女沿着樱花飞舞的古街石板路缓步前行，微风吹起衣袂与发丝，偶尔回头温柔微笑，柔和春日逆光电影镜头',
        negativeText: 'flicker, deformed face, lowres, watermark',
      },
    },
    {
      id: 'audio-ref2va-1',
      type: 'audioInput',
      position: { x: 430, y: 420 },
      data: {
        label: '环境音 / 角色配音',
        status: 'done',
        mediaDataUrl: wavUrl,
        mediaName: 'sakura_chime_demo.wav',
      },
    },
    {
      id: 'videogen-ref2va-1',
      type: 'videoGen',
      position: { x: 840, y: 170 },
      data: {
        label: '多参考图生视频 (Ref2VA)',
        status: 'idle',
        videoMode: 'ref2va',
        aspectRatio: '16:9',
        durationSec: 5,
        motionStrength: 0.72,
        fps: 24,
        seed: 882410,
        randomSeed: true,
        customComfyWorkflow: '',
        outputVideo: null,
      },
    },
    {
      id: 'gallery-ref2va-1',
      type: 'outputGallery',
      position: { x: 1260, y: 185 },
      data: {
        label: '成片输出画廊',
        status: 'idle',
        galleryItems: [],
      },
    },
    {
      id: 'note-ref2va-1',
      type: 'stickyNote',
      position: { x: 840, y: 540 },
      style: { width: 360, height: 145 },
      data: {
        label: '工作流指南（本地免会员运行）',
        noteText:
          '点击顶部「▶ 运行整条工作流」即可直接体验多参考图+提示词+音频生成可播放视频！如需接真算力，点右上角「算力与 API 设置」接入本地/AutoDL ComfyUI 或自有 API Key。',
        noteColor: 'blue',
      },
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: 'e-char-video',
      source: 'ref-char-1',
      sourceHandle: 'image',
      target: 'videogen-ref2va-1',
      targetHandle: 'refImages',
      animated: true,
    },
    {
      id: 'e-scene-video',
      source: 'ref-scene-1',
      sourceHandle: 'image',
      target: 'videogen-ref2va-1',
      targetHandle: 'refImages',
      animated: true,
    },
    {
      id: 'e-prompt-video',
      source: 'prompt-ref2va-1',
      sourceHandle: 'text',
      target: 'videogen-ref2va-1',
      targetHandle: 'prompt',
      animated: true,
    },
    {
      id: 'e-audio-video',
      source: 'audio-ref2va-1',
      sourceHandle: 'audio',
      target: 'videogen-ref2va-1',
      targetHandle: 'audio',
      animated: true,
    },
    {
      id: 'e-video-gallery',
      source: 'videogen-ref2va-1',
      sourceHandle: 'video',
      target: 'gallery-ref2va-1',
      targetHandle: 'media',
      animated: true,
    },
  ];

  return {
    id: 'tab-ref2va',
    name: '漫剧多参考图生视频 (Ref2VA)',
    nodes,
    edges,
    updatedAt: Date.now(),
  };
}

export function createIllustrationTemplateTab(): CanvasTab {
  const nodes: CanvasNode[] = [
    {
      id: 'script-ill-1',
      type: 'scriptSplitter',
      position: { x: 60, y: 80 },
      data: {
        label: '剧本拆解分镜',
        status: 'idle',
        scriptText:
          '镜头1：霓虹细雨中的赛博茶馆外景，中文招牌「青蛙茶舍」在夜色中微光闪烁。\n镜头2：茶馆内景，穿着机能风披风的少女端起热茶，水汽与全息投影交织。\n镜头3：屋檐特写，雨滴沿琉璃瓦滑落，倒映远处悬浮列车的光轨。',
        shots: [],
      },
    },
    {
      id: 'prompt-ill-1',
      type: 'prompt',
      position: { x: 460, y: 80 },
      data: {
        label: '主视觉提示词',
        status: 'done',
        text: '赛博新中式茶馆「青蛙茶舍」雨夜霓虹海报，高精度中文招牌渲染，电影构图，Anima 二次元精绘光影',
        negativeText: 'blurry text, low quality, cropped',
      },
    },
    {
      id: 'imggen-ill-1',
      type: 'imageGen',
      position: { x: 860, y: 80 },
      data: {
        label: 'AI 插画 / 海报生成',
        status: 'idle',
        stylePreset: 'moss',
        aspectRatio: '16:9',
        steps: 24,
        cfg: 7,
        seed: 512088,
        randomSeed: true,
        batchCount: 2,
        customComfyWorkflow: DEFAULT_COMFY_WORKFLOW_TEMPLATE,
        outputImages: [],
      },
    },
    {
      id: 'gallery-ill-1',
      type: 'outputGallery',
      position: { x: 1270, y: 100 },
      data: {
        label: '成片输出画廊',
        status: 'idle',
        galleryItems: [],
      },
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: 'e-script-prompt',
      source: 'script-ill-1',
      sourceHandle: 'text',
      target: 'prompt-ill-1',
      targetHandle: 'text',
      animated: true,
    },
    {
      id: 'e-prompt-imggen',
      source: 'prompt-ill-1',
      sourceHandle: 'text',
      target: 'imggen-ill-1',
      targetHandle: 'prompt',
      animated: true,
    },
    {
      id: 'e-imggen-gallery',
      source: 'imggen-ill-1',
      sourceHandle: 'image',
      target: 'gallery-ill-1',
      targetHandle: 'media',
      animated: true,
    },
  ];

  return {
    id: 'tab-illustration',
    name: 'AI 插画与中文海报生图',
    nodes,
    edges,
    updatedAt: Date.now(),
  };
}

export function createBlankTab(name = '空白自由画布'): CanvasTab {
  return {
    id: `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    nodes: [
      {
        id: `note-blank-${Date.now().toString(36)}`,
        type: 'stickyNote',
        position: { x: 160, y: 140 },
        style: { width: 340, height: 150 },
        data: {
          label: '空白自由画布',
          noteText:
            '在画布空白处「双击」可立即添加节点，或把本地图片/视频直接拖进来。框选多个节点后按 Ctrl+G 即可成组。',
          noteColor: 'emerald',
        },
      },
    ],
    edges: [],
    updatedAt: Date.now(),
  };
}

export function createInitialWorkspace(): WorkspaceSnapshot {
  const ref2va = createRef2VATemplateTab();
  const ill = createIllustrationTemplateTab();
  const blank = createBlankTab('空白自由画布');
  return {
    version: 1,
    activeTabId: ref2va.id,
    tabs: [ref2va, ill, blank],
  };
}
