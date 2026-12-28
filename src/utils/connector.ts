import { MindMap, MindMapNode } from '../types';
import { measureTopic } from './measure';

const MIN_SIDE_GAP = 16;
const MAX_CURVE = 120;

/**
 * SVG path from the border of the parent to the border of the child. It leaves from the
 * sides, or from the top/bottom when one topic is above the other.
 */
export function getConnectorPath(parent: MindMapNode, child: MindMapNode, lineType: MindMap['lineType']): string {
  const p = measureTopic(parent);
  const c = measureTopic(child);
  const dirX = child.x >= parent.x ? 1 : -1;
  const dirY = child.y >= parent.y ? 1 : -1;
  const gapX = Math.abs(child.x - parent.x) - (p.width + c.width) / 2;
  const gapY = Math.abs(child.y - parent.y) - (p.height + c.height) / 2;
  const sideways = gapX >= MIN_SIDE_GAP || gapX >= gapY;

  const x1 = sideways ? parent.x + (dirX * p.width) / 2 : parent.x;
  const y1 = sideways ? parent.y : parent.y + (dirY * p.height) / 2;
  const x2 = sideways ? child.x - (dirX * c.width) / 2 : child.x;
  const y2 = sideways ? child.y : child.y - (dirY * c.height) / 2;

  if (lineType === 'straight') {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }

  if (lineType === 'orthogonal') {
    return sideways
      ? `M ${x1} ${y1} H ${(x1 + x2) / 2} V ${y2} H ${x2}`
      : `M ${x1} ${y1} V ${(y1 + y2) / 2} H ${x2} V ${y2}`;
  }

  if (sideways) {
    const curve = dirX * Math.min(Math.abs(x2 - x1) * 0.5, MAX_CURVE);
    return `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`;
  }
  const curve = dirY * Math.min(Math.abs(y2 - y1) * 0.5, MAX_CURVE);
  return `M ${x1} ${y1} C ${x1} ${y1 + curve}, ${x2} ${y2 - curve}, ${x2} ${y2}`;
}
