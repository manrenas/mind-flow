import { MindMapNode } from '../types';
import { contrast, luminance, MIN_CONTRAST, mix, textOn } from './color';
import { SOLID_COLORS } from './palette';

const isPale = (color: string) => luminance(color) > 0.6;

/** The colour of the topics that hang from one of this colour: the same, but pale */
const toPale = (color: string) => (isPale(color) ? color : mix(color, '#ffffff', 0.84));

/** A line must be seen over a light background, also when it comes from a pale topic */
const toLine = (color: string) => (isPale(color) ? mix(color, '#000000', 0.4) : color);

/** Changes the colour of a topic. Its text stays as the user chose it, unless it could not be read. */
function paint(node: MindMapNode, color: string): MindMapNode {
  const isAutomatic = node.textColor.toLowerCase() === textOn(node.color);
  const isLegible = !isAutomatic && contrast(node.textColor, color) >= MIN_CONTRAST;
  // The line goes along with the topic if it had its colour
  const lineColor = node.lineColor && node.lineColor.toLowerCase() === node.color.toLowerCase() ? toLine(color) : node.lineColor;
  return {
    ...node,
    color,
    borderColor: color,
    textColor: isLegible ? node.textColor : textOn(color),
    ...(lineColor && { lineColor }),
  };
}

/** Paints a topic. With its branch, the ones that hang from it get a pale version, and all the lines the colour. */
export function paintTopic(nodes: MindMapNode[], nodeId: string, color: string, withBranch: boolean): MindMapNode[] {
  if (!withBranch) return nodes.map(n => (n.id === nodeId ? paint(n, color) : n));

  const branch = new Set([nodeId]);
  // Until there are no more: a child may come before its parent in the list
  for (let size = 0; size !== branch.size; ) {
    size = branch.size;
    nodes.forEach(n => n.parentId !== null && branch.has(n.parentId) && branch.add(n.id));
  }
  return nodes.map(n => (branch.has(n.id) ? { ...paint(n, n.id === nodeId ? color : toPale(color)), lineColor: toLine(color) } : n));
}

/** Colours of a new topic: each branch has its own, and what hangs from it is a pale version. */
export function childColors(parent: MindMapNode, siblingCount: number) {
  const isBranch = parent.parentId === null;
  const color = isBranch ? SOLID_COLORS[siblingCount % 6] : toPale(parent.color);
  const lineColor = isBranch ? color : isPale(parent.color) ? parent.lineColor ?? toLine(parent.color) : parent.color;
  return { color, borderColor: color, textColor: textOn(color), lineColor };
}
