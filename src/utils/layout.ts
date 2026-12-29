import { MindMapNode } from '../types';
import { getBounds, measureTopic } from './measure';

/** Space between a topic and its children, and between topics stacked in a column */
const GAP_X = 72;
const GAP_Y = 20;
/** Space between separate trees, when a map has topics that do not hang from the root */
const TREE_GAP = 60;
/** Closest two topics may get before one is pushed away */
const CLEARANCE_X = 8;
const CLEARANCE_Y = 12;

type Direction = 1 | -1;

interface Tree {
  node: MindMapNode;
  width: number;
  /** Height of the band taken by the topic and everything that hangs from it */
  height: number;
  children: Tree[];
}

export function findRoot(nodes: MindMapNode[]): MindMapNode {
  return nodes.find(n => n.parentId === null) || nodes[0];
}

const stackHeight = (trees: Tree[]) =>
  trees.reduce((sum, t) => sum + t.height, 0) + Math.max(0, trees.length - 1) * GAP_Y;

/**
 * Organizes the map as a horizontal tree, using the real size of each topic. The root goes
 * to the centre and each side is centred on it. Every branch keeps its side and its order
 * from top to bottom. Branches that are not on a side yet (a new map, where nothing has been
 * placed) are shared between the two sides.
 */
export function autoLayoutMindMap(nodes: MindMapNode[]): MindMapNode[] {
  if (nodes.length === 0) return [];

  const root = findRoot(nodes);
  const childrenOf = new Map<string, MindMapNode[]>();
  [...nodes]
    .sort((a, b) => a.y - b.y)
    .forEach(n => {
      if (n === root || n.parentId === null) return;
      childrenOf.set(n.parentId, [...(childrenOf.get(n.parentId) ?? []), n]);
    });

  const seen = new Set<string>(); // also stops at damaged maps with cycles
  const buildTree = (node: MindMapNode): Tree => {
    seen.add(node.id);
    const { width, height } = measureTopic(node);
    const children: Tree[] = [];
    (childrenOf.get(node.id) ?? []).forEach(child => {
      if (!seen.has(child.id)) children.push(buildTree(child));
    });
    return { node, width, height: Math.max(height, stackHeight(children)), children };
  };

  const positions = new Map<string, { x: number; y: number }>();
  const placeStack = (trees: Tree[], direction: Direction, innerX: number, centreY: number) => {
    let top = centreY - stackHeight(trees) / 2;
    trees.forEach(tree => {
      const y = top + tree.height / 2;
      positions.set(tree.node.id, { x: innerX + (direction * tree.width) / 2, y });
      placeStack(tree.children, direction, innerX + direction * (tree.width + GAP_X), y);
      top += tree.height + GAP_Y;
    });
  };

  const main = buildTree(root);
  const left = main.children.filter(t => t.node.x < root.x);
  const right = main.children.filter(t => t.node.x > root.x);
  main.children
    .filter(t => t.node.x === root.x)
    .forEach(t => (stackHeight(left) < stackHeight(right) ? left : right).push(t));

  positions.set(root.id, { x: 0, y: 0 });
  placeStack(right, 1, main.width / 2 + GAP_X, 0);
  placeStack(left, -1, -main.width / 2 - GAP_X, 0);

  // Topics whose parent is missing would otherwise end up under the others
  const ids = new Set(nodes.map(n => n.id));
  let bottom = Math.max(measureTopic(root).height, stackHeight(left), stackHeight(right)) / 2;
  const isLoose = (n: MindMapNode) => n.parentId === null || !ids.has(n.parentId);
  [...nodes.filter(isLoose), ...nodes].forEach(node => {
    if (seen.has(node.id)) return;
    const tree = buildTree(node);
    placeStack([tree], 1, -tree.width / 2, bottom + TREE_GAP + tree.height / 2);
    bottom += TREE_GAP + tree.height;
  });

  return nodes.map(node => ({ ...node, ...positions.get(node.id) }));
}

interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const toBox = (node: MindMapNode): Box => {
  const { width, height } = measureTopic(node);
  return { id: node.id, x: node.x, y: node.y, width, height };
};

const collide = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + CLEARANCE_X &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + CLEARANCE_Y;

/**
 * Keeps one topic where it is and moves the ones it touches: up if their centre is above
 * `pivotY` (by default, the centre of the topic), down if it is below. Topics pushed this way push the next ones. Since the two groups only
 * move apart, this never creates a new overlap.
 */
export function makeRoom(nodes: MindMapNode[], nodeId: string, pivotY?: number): MindMapNode[] {
  const boxes = nodes.map(toBox);
  const anchor = boxes.find(b => b.id === nodeId);
  if (!anchor || !boxes.some(b => b !== anchor && collide(b, anchor))) return nodes;

  const push = (group: Box[], direction: Direction) => {
    const settled = [anchor];
    const moved = [anchor];
    group
      .sort((a, b) => direction * (a.y - b.y))
      .forEach(box => {
        if (moved.some(other => collide(box, other))) {
          let obstacle: Box | undefined;
          while ((obstacle = settled.find(other => collide(box, other)))) {
            box.y = Math.round(
              obstacle.y + direction * ((obstacle.height + box.height) / 2 + CLEARANCE_Y + 1)
            );
          }
          moved.push(box);
        }
        settled.push(box);
      });
  };

  const others = boxes.filter(b => b !== anchor);
  const pivot = pivotY ?? anchor.y;
  push(others.filter(b => b.y < pivot), -1);
  push(others.filter(b => b.y >= pivot), 1);

  return nodes.map((node, i) => (boxes[i].y === node.y ? node : { ...node, y: boxes[i].y }));
}

/**
 * Adds a topic to the map, next to its parent and below its siblings. It takes a free spot
 * if there is one right there; if not, the neighbours make room. The x and y it comes with
 * are ignored.
 */
export function insertTopic(nodes: MindMapNode[], topic: MindMapNode): MindMapNode[] {
  const parent = nodes.find(n => n.id === topic.parentId);
  if (!parent) return [...nodes, topic];

  const root = findRoot(nodes);
  const siblings = nodes.filter(n => n.parentId === parent.id);
  let direction: Direction = parent.x >= root.x ? 1 : -1;
  if (parent === root) {
    // A new branch goes to the side with fewer branches
    const onLeft = siblings.filter(s => s.x < root.x).length;
    direction = onLeft < siblings.length - onLeft ? -1 : 1;
  }

  const { width, height } = measureTopic(topic);
  const x = parent.x + direction * (measureTopic(parent).width / 2 + GAP_X + width / 2);
  const column = siblings.filter(s => (s.x - parent.x) * direction > 0);
  const preferredY = column.length > 0 ? getBounds(column).bottom + GAP_Y + height / 2 : parent.y;

  const boxes = nodes.map(toBox);
  const isFree = (y: number) => !boxes.some(b => collide(b, { id: topic.id, x, y, width, height }));
  // Only a small adjustment: further away it could end up among the topics of another branch
  let y = preferredY;
  for (let offset = 0; offset <= GAP_Y; offset += 4) {
    const free = [preferredY + offset, preferredY - offset].find(isFree);
    if (free !== undefined) {
      y = free;
      break;
    }
  }

  const placed = [...nodes, { ...topic, x: Math.round(x), y: Math.round(y) }];
  // Below its siblings, everything from its top edge down gives way downwards
  return makeRoom(placed, topic.id, column.length > 0 ? y - height / 2 : undefined);
}

/** Everything that hangs from a topic, without it */
export function getDescendants(nodes: MindMapNode[], nodeId: string): Set<string> {
  const found = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const parentId = queue.pop();
    nodes.forEach(n => {
      if (n.parentId === parentId && n.id !== nodeId && !found.has(n.id)) {
        found.add(n.id);
        queue.push(n.id);
      }
    });
  }
  return found;
}

/**
 * Changes a topic's text or style. When that changes its size, the topic grows away from
 * its parent, its branch moves along with it, and the neighbours make room.
 */
export function updateTopic(
  nodes: MindMapNode[],
  nodeId: string,
  changes: Partial<MindMapNode>
): MindMapNode[] {
  const before = nodes.find(n => n.id === nodeId);
  if (!before) return nodes;

  const updated = { ...before, ...changes };
  const oldSize = measureTopic(before);
  const newSize = measureTopic(updated);
  const growth = newSize.width - oldSize.width;
  if (growth === 0 && newSize.height === oldSize.height) {
    return nodes.map(n => (n.id === nodeId ? updated : n));
  }

  // Which way it grows: 0 is both ways (the root, or a topic above/below its parent)
  const parent = nodes.find(n => n.id === before.parentId);
  const isBeside =
    parent && Math.abs(before.x - parent.x) >= (oldSize.width + measureTopic(parent).width) / 2;
  const direction = parent && isBeside ? Math.sign(before.x - parent.x) : 0;
  updated.x += (direction * growth) / 2;

  const descendants = getDescendants(nodes, nodeId);
  const affected = [nodeId];
  let result = nodes.map(n => {
    if (n.id === nodeId) return updated;
    const side = Math.sign(n.x - before.x);
    if (!descendants.has(n.id) || side === 0 || side === -direction) return n;
    affected.push(n.id);
    return { ...n, x: n.x + side * (direction === 0 ? growth / 2 : growth) };
  });

  affected.forEach(id => {
    result = makeRoom(result, id);
  });
  return result;
}

interface Edit {
  nodeId: string;
  /** The map as it was before the first change, and everything changed in the topic since */
  start: MindMapNode[];
  changes: Partial<MindMapNode>;
}

/** For each map that came out of `editTopic`, the edit it belongs to */
const edits = new WeakMap<MindMapNode[], Edit>();

/**
 * Like `updateTopic`, for changes that arrive one after another (a slider, typing). While the
 * same topic is being changed and nothing else in the map is, positions are always worked out
 * from the ones at the start. So the steps in between leave no trace, and going back to the
 * initial value puts everything exactly where it was.
 */
export function editTopic(
  nodes: MindMapNode[],
  nodeId: string,
  changes: Partial<MindMapNode>
): MindMapNode[] {
  const last = edits.get(nodes);
  const edit: Edit =
    last?.nodeId === nodeId
      ? { ...last, changes: { ...last.changes, ...changes } }
      : { nodeId, start: nodes, changes };
  const result = updateTopic(edit.start, nodeId, edit.changes);
  if (result !== edit.start) edits.set(result, edit);
  return result;
}
