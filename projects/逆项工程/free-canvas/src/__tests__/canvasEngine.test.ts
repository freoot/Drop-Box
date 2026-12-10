import { describe, expect, it } from 'vitest';
import {
  collectNodeInputs,
  getDownstreamSubgraph,
  getUpstreamSubgraph,
  injectComfyPlaceholders,
  splitScriptIntoShots,
  topologicalSort,
} from '../services/executionEngine';
import {
  createGroupFromSelection,
  getAbsolutePosition,
  ungroupNode,
} from '../utils/grouping';
import {
  createInitialWorkspace,
  DEFAULT_COMFY_WORKFLOW_TEMPLATE,
} from '../templates/starterWorkflows';
import type { CanvasEdge, CanvasNode } from '../types/canvas';

describe('FreeCanvas DAG & Execution Engine', () => {
  it('sorts DAG topologically and safely handles cycles without hanging', () => {
    const edges: CanvasEdge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
      { id: 'e3', source: 'x', target: 'c' },
    ];
    const order = topologicalSort(['c', 'b', 'a', 'x'], edges);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
    expect(order.indexOf('x')).toBeLessThan(order.indexOf('c'));

    // Cycle safety
    const cyclicOrder = topologicalSort(['n1', 'n2'], [
      { id: 'c1', source: 'n1', target: 'n2' },
      { id: 'c2', source: 'n2', target: 'n1' },
    ]);
    expect(cyclicOrder).toHaveLength(2);
  });

  it('computes upstream and downstream subgraphs accurately', () => {
    const nodes: CanvasNode[] = [
      { id: 'p1', type: 'prompt', position: { x: 0, y: 0 }, data: { label: 'P1', text: 'hello' } },
      { id: 'i1', type: 'imageInput', position: { x: 0, y: 100 }, data: { label: 'I1', mediaDataUrl: 'data:image/png;base64,AAA' } },
      { id: 'g1', type: 'imageGen', position: { x: 200, y: 0 }, data: { label: 'G1' } },
      { id: 'v1', type: 'videoGen', position: { x: 400, y: 0 }, data: { label: 'V1' } },
      { id: 'unrelated', type: 'prompt', position: { x: 0, y: 400 }, data: { label: 'U' } },
    ];
    const edges: CanvasEdge[] = [
      { id: 'e1', source: 'p1', target: 'g1' },
      { id: 'e2', source: 'i1', target: 'g1' },
      { id: 'e3', source: 'g1', target: 'v1' },
    ];

    const up = getUpstreamSubgraph('g1', nodes, edges);
    expect(up).toContain('p1');
    expect(up).toContain('i1');
    expect(up).toContain('g1');
    expect(up).not.toContain('v1');
    expect(up).not.toContain('unrelated');

    const down = getDownstreamSubgraph('g1', nodes, edges);
    expect(down).toEqual(['g1', 'v1']);
  });

  it('collects multiple reference images, prompt, and audio for videoGen', () => {
    const nodes: CanvasNode[] = [
      { id: 'char', type: 'imageInput', position: { x: 0, y: 0 }, data: { label: 'Char', mediaDataUrl: 'data:image/png;base64,CHAR', maskDataUrl: 'data:image/png;base64,MASKED' } },
      { id: 'bg', type: 'imageGen', position: { x: 0, y: 120 }, data: { label: 'BG', outputImages: [{ id: 'o1', kind: 'image', dataUrl: 'data:image/png;base64,SCENE', filename: 'scene.png', createdAt: 1 }] } },
      { id: 'prm', type: 'prompt', position: { x: 0, y: 240 }, data: { label: 'P', text: '少女回眸', negativeText: 'blurry' } },
      { id: 'aud', type: 'audioInput', position: { x: 0, y: 360 }, data: { label: 'A', mediaDataUrl: 'data:audio/wav;base64,UklGRg==' } },
      { id: 'vid', type: 'videoGen', position: { x: 300, y: 120 }, data: { label: 'V' } },
    ];
    const edges: CanvasEdge[] = [
      { id: 'e1', source: 'char', target: 'vid' },
      { id: 'e2', source: 'bg', target: 'vid' },
      { id: 'e3', source: 'prm', target: 'vid' },
      { id: 'e4', source: 'aud', target: 'vid' },
    ];

    const inputs = collectNodeInputs('vid', nodes, edges);
    // Annotated mask takes priority over raw imageInput mediaDataUrl
    expect(inputs.refImages).toEqual([
      'data:image/png;base64,MASKED',
      'data:image/png;base64,SCENE',
    ]);
    expect(inputs.prompts).toEqual(['少女回眸']);
    expect(inputs.negativePrompts).toEqual(['blurry']);
    expect(inputs.audios).toEqual(['data:audio/wav;base64,UklGRg==']);
  });

  it('preserves exact absolute coordinates across group and ungroup', () => {
    const nodes: CanvasNode[] = [
      { id: 'n1', type: 'prompt', position: { x: 200, y: 150 }, style: { width: 300, height: 200 }, data: { label: 'N1' } },
      { id: 'n2', type: 'imageGen', position: { x: 600, y: 260 }, style: { width: 300, height: 220 }, data: { label: 'N2' } },
    ];

    const { nodes: grouped, groupId } = createGroupFromSelection(nodes, ['n1', 'n2'], '测试组');
    expect(groupId).toBeTruthy();
    expect(grouped[0].type).toBe('groupFrame'); // Parents-first order for React Flow v12

    const gN1 = grouped.find((n) => n.id === 'n1')!;
    const gN2 = grouped.find((n) => n.id === 'n2')!;
    expect(gN1.parentId).toBe(groupId);
    expect(getAbsolutePosition(gN1, grouped)).toEqual({ x: 200, y: 150 });
    expect(getAbsolutePosition(gN2, grouped)).toEqual({ x: 600, y: 260 });

    const ungrouped = ungroupNode(grouped, groupId!);
    expect(ungrouped.find((n) => n.id === groupId)).toBeUndefined();
    const uN1 = ungrouped.find((n) => n.id === 'n1')!;
    const uN2 = ungrouped.find((n) => n.id === 'n2')!;
    expect(uN1.parentId).toBeUndefined();
    expect(uN1.position).toEqual({ x: 200, y: 150 });
    expect(uN2.position).toEqual({ x: 600, y: 260 });
  });

  it('substitutes ComfyUI workflow JSON placeholders with typed values', () => {
    const parsed = JSON.parse(DEFAULT_COMFY_WORKFLOW_TEMPLATE) as Record<string, unknown>;
    const injected = injectComfyPlaceholders(parsed, {
      positivePrompt: '樱花大道少女',
      negativePrompt: 'lowres',
      seed: 123456,
      steps: 28,
      cfg: 6.5,
      width: 1024,
      height: 576,
      checkpoint: 'animagine.safetensors',
    });

    const node1 = injected['1'] as { inputs: { ckpt_name: string } };
    const node2 = injected['2'] as { inputs: { text: string } };
    const node4 = injected['4'] as { inputs: { width: number; height: number } };
    const node5 = injected['5'] as { inputs: { seed: number; steps: number; cfg: number } };

    expect(node1.inputs.ckpt_name).toBe('animagine.safetensors');
    expect(node2.inputs.text).toBe('樱花大道少女');
    expect(node4.inputs.width).toBe(1024);
    expect(node4.inputs.height).toBe(576);
    expect(node5.inputs.seed).toBe(123456);
    expect(node5.inputs.steps).toBe(28);
    expect(node5.inputs.cfg).toBe(6.5);
  });

  it('parses Chinese scripts into storyboard shots cleanly', () => {
    const shots = splitScriptIntoShots(
      '镜头1：古装少女推开木门。\n镜头2：雨滴落在青石板上。\n镜头3：少女抬头望向远方楼阁。'
    );
    expect(shots).toEqual([
      '古装少女推开木门。',
      '雨滴落在青石板上。',
      '少女抬头望向远方楼阁。',
    ]);

    const paragraphShots = splitScriptIntoShots('月色洒在屋檐。黑猫跃过灯笼。风铃轻轻作响。');
    expect(paragraphShots).toEqual(['月色洒在屋檐', '黑猫跃过灯笼', '风铃轻轻作响']);
  });

  it('validates starter workflow templates integrity', () => {
    const ws = createInitialWorkspace();
    expect(ws.tabs.length).toBe(3);
    for (const tab of ws.tabs) {
      const ids = new Set(tab.nodes.map((n) => n.id));
      for (const edge of tab.edges) {
        expect(ids.has(edge.source)).toBe(true);
        expect(ids.has(edge.target)).toBe(true);
      }
    }
  });
});
