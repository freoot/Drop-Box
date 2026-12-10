import type { CanvasNode } from '../types/canvas';

const DEFAULT_NODE_WIDTH = 300;
const DEFAULT_NODE_HEIGHT = 240;
const GROUP_PADDING_X = 36;
const GROUP_PADDING_TOP = 54;
const GROUP_PADDING_BOTTOM = 36;

export function getNodeDimensions(node: CanvasNode): { width: number; height: number } {
  const styleWidth = typeof node.style?.width === 'number' ? node.style.width : undefined;
  const styleHeight = typeof node.style?.height === 'number' ? node.style.height : undefined;
  return {
    width: node.measured?.width ?? node.width ?? styleWidth ?? DEFAULT_NODE_WIDTH,
    height: node.measured?.height ?? node.height ?? styleHeight ?? DEFAULT_NODE_HEIGHT,
  };
}

export function getAbsolutePosition(node: CanvasNode, allNodes: CanvasNode[]): { x: number; y: number } {
  if (!node.parentId) {
    return { x: node.position.x, y: node.position.y };
  }
  const parent = allNodes.find((n) => n.id === node.parentId);
  if (!parent) {
    return { x: node.position.x, y: node.position.y };
  }
  const parentAbs = getAbsolutePosition(parent, allNodes);
  return {
    x: parentAbs.x + node.position.x,
    y: parentAbs.y + node.position.y,
  };
}

/**
 * Ensures parent nodes appear before child nodes in the array, as required by React Flow v12.
 */
export function sortNodesParentsFirst(nodes: CanvasNode[]): CanvasNode[] {
  const groups = nodes.filter((n) => n.type === 'groupFrame');
  const others = nodes.filter((n) => n.type !== 'groupFrame');
  return [...groups, ...others];
}

export function createGroupFromSelection(
  nodes: CanvasNode[],
  selectedIds: string[],
  groupTitle = '镜头工作组'
): { nodes: CanvasNode[]; groupId: string | null } {
  const selectedSet = new Set(selectedIds);
  const candidates = nodes.filter(
    (n) => selectedSet.has(n.id) && n.type !== 'groupFrame' && !n.parentId
  );
  if (candidates.length < 2) {
    return { nodes, groupId: null };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const absPositions = new Map<string, { x: number; y: number }>();
  for (const node of candidates) {
    const abs = getAbsolutePosition(node, nodes);
    absPositions.set(node.id, abs);
    const dims = getNodeDimensions(node);
    minX = Math.min(minX, abs.x);
    minY = Math.min(minY, abs.y);
    maxX = Math.max(maxX, abs.x + dims.width);
    maxY = Math.max(maxY, abs.y + dims.height);
  }

  const groupX = minX - GROUP_PADDING_X;
  const groupY = minY - GROUP_PADDING_TOP;
  const groupWidth = Math.max(360, maxX - minX + GROUP_PADDING_X * 2);
  const groupHeight = Math.max(260, maxY - minY + GROUP_PADDING_TOP + GROUP_PADDING_BOTTOM);
  const groupId = `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const groupNode: CanvasNode = {
    id: groupId,
    type: 'groupFrame',
    position: { x: groupX, y: groupY },
    style: { width: groupWidth, height: groupHeight },
    zIndex: -1,
    data: {
      label: groupTitle,
      groupColor: '#38bdf8',
    },
  };

  const updatedNodes = nodes.map((node) => {
    if (!absPositions.has(node.id)) return node;
    const abs = absPositions.get(node.id)!;
    return {
      ...node,
      parentId: groupId,
      extent: 'parent' as const,
      selected: false,
      position: {
        x: abs.x - groupX,
        y: abs.y - groupY,
      },
    };
  });

  return {
    nodes: sortNodesParentsFirst([groupNode, ...updatedNodes]),
    groupId,
  };
}

export function ungroupNode(nodes: CanvasNode[], groupId: string): CanvasNode[] {
  const groupNode = nodes.find((n) => n.id === groupId && n.type === 'groupFrame');
  if (!groupNode) return nodes;

  const next = nodes
    .filter((n) => n.id !== groupId)
    .map((node) => {
      if (node.parentId !== groupId) return node;
      const { parentId: _p, extent: _e, ...rest } = node;
      return {
        ...rest,
        position: {
          x: groupNode.position.x + node.position.x,
          y: groupNode.position.y + node.position.y,
        },
      };
    });

  return sortNodesParentsFirst(next);
}
