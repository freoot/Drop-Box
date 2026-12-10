import type { CanvasEdge, CanvasNode } from '../types/canvas';
import { getNodeDimensions, sortNodesParentsFirst } from './grouping';

/**
 * Clean left-to-right layered DAG layout for ungrouped nodes and groups.
 */
export function autoLayoutNodes(nodes: CanvasNode[], edges: CanvasEdge[]): CanvasNode[] {
  const topLevel = nodes.filter((n) => !n.parentId);
  if (topLevel.length === 0) return nodes;

  const topIds = new Set(topLevel.map((n) => n.id));

  // Map any grouped node ID to its parent groupFrame ID so inter-group edges shape layout
  const ownerMap = new Map<string, string>();
  for (const n of nodes) {
    ownerMap.set(n.id, n.parentId && topIds.has(n.parentId) ? n.parentId : n.id);
  }

  const adj = new Map<string, Set<string>>();
  const inDegree = new Map<string, number>();
  for (const n of topLevel) {
    adj.set(n.id, new Set());
    inDegree.set(n.id, 0);
  }

  for (const edge of edges) {
    const src = ownerMap.get(edge.source);
    const dst = ownerMap.get(edge.target);
    if (!src || !dst || src === dst) continue;
    if (!adj.get(src)?.has(dst)) {
      adj.get(src)?.add(dst);
      inDegree.set(dst, (inDegree.get(dst) ?? 0) + 1);
    }
  }

  const depth = new Map<string, number>();
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      queue.push(id);
      depth.set(id, 0);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currDepth = depth.get(curr) ?? 0;
    for (const nextId of adj.get(curr) ?? []) {
      depth.set(nextId, Math.max(depth.get(nextId) ?? 0, currDepth + 1));
      const nextDeg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) {
        queue.push(nextId);
      }
    }
  }

  // Fallback for any disconnected/cyclic nodes
  for (const n of topLevel) {
    if (!depth.has(n.id)) depth.set(n.id, 0);
  }

  const columns = new Map<number, CanvasNode[]>();
  for (const n of topLevel) {
    const col = depth.get(n.id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(n);
    columns.set(col, list);
  }

  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  const newPositions = new Map<string, { x: number; y: number }>();

  let cursorX = 60;
  const colGap = 110;
  const rowGap = 44;

  for (const colIdx of sortedCols) {
    const colNodes = columns.get(colIdx)!;
    colNodes.sort((a, b) => a.position.y - b.position.y);
    let cursorY = 60;
    let maxColWidth = 300;
    for (const node of colNodes) {
      const dims = getNodeDimensions(node);
      maxColWidth = Math.max(maxColWidth, dims.width);
      newPositions.set(node.id, { x: cursorX, y: cursorY });
      cursorY += dims.height + rowGap;
    }
    cursorX += maxColWidth + colGap;
  }

  const updated = nodes.map((n) => {
    const pos = newPositions.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });

  return sortNodesParentsFirst(updated);
}
