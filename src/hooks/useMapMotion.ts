import { useLayoutEffect, useRef } from 'react';
import { MindMap, MindMapNode } from '../types';
import { getConnectorPath } from '../utils/connector';
import { findRoot } from '../utils/layout';
import { fadeAway, isCalm, makeGhost, play, readDuration, settle } from '../utils/motion';

interface Point {
  x: number;
  y: number;
}

type Pace = 'glide' | 'enter' | 'grow';

interface MapMotionOptions {
  /** Undefined while there is no map on screen */
  map: MindMap | undefined;
}

/**
 * Bigger maps go straight to their final positions. In a slow phone (a processor four times slower
 * than a laptop), "Organizar" gives 60 frames per second with 50 topics and 30 with 150; with 200
 * they are 20, and it looks broken instead of smooth.
 */
const MAX_MOVING_TOPICS = 150;

const byId = (nodes: MindMapNode[]) => new Map(nodes.map(n => [n.id, n]));

/**
 * The movement of the map, which is only visual. React always has, and draws, the final positions:
 * here the topics are only shifted from them, on the page itself, by a distance that goes to zero.
 * So nothing that is saved, undone or exported can ever see a position in between, and there is no
 * render while it moves.
 */
export function useMapMotion({ map }: MapMotionOptions) {
  /** The element with the topics and the lines */
  const layerRef = useRef<HTMLDivElement>(null);
  /** For what follows a topic: it is called in every frame */
  const followRef = useRef<(() => void) | null>(null);
  const paceRef = useRef<Pace | null>(null);

  const state = useRef({
    map: undefined as MindMap | undefined,
    nodes: new Map<string, MindMapNode>(),
    topics: new Map<string, HTMLElement>(),
    lines: new Map<string, SVGPathElement>(),
    /** How far each topic that moves was from its place at the start, and is now */
    from: new Map<string, Point>(),
    offsets: new Map<string, Point>(),
    start: null as number | null,
    duration: 0,
    frame: 0,
  }).current;

  const getShown = (node: MindMapNode): MindMapNode => {
    const offset = state.offsets.get(node.id);
    return offset ? { ...node, x: node.x + offset.x, y: node.y + offset.y } : node;
  };

  /** Only positions: this is what runs in every frame */
  const draw = () => {
    for (const id of state.from.keys()) {
      const offset = state.offsets.get(id);
      const el = state.topics.get(id);
      if (el) el.style.translate = offset ? `${offset.x}px ${offset.y}px` : '';
    }
    for (const [id, line] of state.lines) {
      const node = state.nodes.get(id);
      const parent = node && state.nodes.get(node.parentId!);
      if (!parent || !(state.from.has(id) || state.from.has(parent.id))) continue;
      line.setAttribute('d', getConnectorPath(getShown(parent), getShown(node), state.map!.lineType));
    }
    followRef.current?.();
  };

  const step = (now: number) => {
    state.start ??= now; // the first frame may come late, after a big change
    const left = isCalm() ? 0 : 1 - settle((now - state.start) / state.duration);
    if (left < 0.0005) return land();
    state.from.forEach(({ x, y }, id) => state.offsets.set(id, { x: x * left, y: y * left }));
    draw();
    state.frame = requestAnimationFrame(step);
  };

  /** Everything goes at once to its place. */
  const land = () => {
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    if (state.from.size === 0) return;
    state.offsets.clear();
    draw();
    state.from.clear();
    layerRef.current?.removeAttribute('data-moving');
  };

  const start = (from: Map<string, Point>, pace: Pace) => {
    land();
    if (from.size === 0 || state.nodes.size > MAX_MOVING_TOPICS) return;
    Object.assign(state, { from, offsets: new Map(from), start: null, duration: readDuration(pace) });
    layerRef.current!.dataset.moving = '';
    draw();
    state.frame = requestAnimationFrame(step);
  };

  /** The next change to the map is seen as a movement from where the topics are now. */
  const moveNext = (pace: Pace = 'glide') => {
    paceRef.current = pace;
  };

  // After React has drawn the final positions, and before anyone sees them
  useLayoutEffect(() => {
    const pace = paceRef.current;
    paceRef.current = null;
    const last = { ...state };
    if (map === last.map && layerRef.current?.contains(state.topics.values().next().value ?? null)) return;

    const layer = layerRef.current;
    state.map = map;
    state.nodes = byId(map?.nodes ?? []);
    state.topics = new Map();
    state.lines = new Map();
    layer?.querySelectorAll<HTMLElement>('[data-topic]').forEach(el => state.topics.set(el.dataset.topic!, el));
    layer?.querySelectorAll<SVGPathElement>('[data-line]').forEach(el => state.lines.set(el.dataset.line!, el));
    if (!map || !layer) return;

    // What was on screen, where it was seen
    const seen = (node: MindMapNode): Point => {
      const offset = last.offsets.get(node.id);
      return { x: node.x + (offset?.x ?? 0), y: node.y + (offset?.y ?? 0) };
    };
    const from = new Map<string, Point>();
    const comesFrom = (node: MindMapNode, { x, y }: Point) => {
      if (Math.hypot(x - node.x, y - node.y) > 0.5) from.set(node.id, { x: x - node.x, y: y - node.y });
    };

    if (isCalm()) return land();

    // A map that opens grows from its root
    if (map.id !== last.map?.id) {
      const root = findRoot(map.nodes);
      map.nodes.forEach(node => comesFrom(node, root));
      return start(from, 'grow');
    }
    if (map.nodes === last.map.nodes) return state.from.size > 0 ? draw() : undefined;

    let hasMoved = false;
    const born: MindMapNode[] = [];
    for (const node of map.nodes) {
      const old = last.nodes.get(node.id);
      if (!old) {
        born.push(node);
        continue;
      }
      if (old.x !== node.x || old.y !== node.y) hasMoved = true;
      comesFrom(node, seen(old));
    }
    // A drag, or a neighbour that makes room for a longer text: it is seen at once
    if (hasMoved && !pace) from.clear();

    for (const node of born) {
      let parent = node;
      for (let i = 0; i < 100 && !last.nodes.has(parent.id) && parent.parentId; i++) parent = state.nodes.get(parent.parentId) ?? parent;
      const old = last.nodes.get(parent.id);
      if (old) comesFrom(node, seen(old));
      play(state.topics.get(node.id)?.firstElementChild, [{ opacity: 0, scale: 0.55 }, { scale: 1 }], 'respond', 'spring');
    }

    for (const [id, node] of last.nodes) {
      if (state.nodes.has(id)) continue;
      const topic = last.topics.get(id);
      const ghost = topic && makeGhost(topic);
      if (!ghost) continue;
      const { x, y } = seen(node);
      Object.assign(ghost.style, { left: `${x}px`, top: `${y}px`, translate: 'none' });
      ghost.classList.remove('mind-map-node');
      layer.append(ghost);
      fadeAway(ghost, ghost.firstElementChild!, { scale: 0.6 });

      const line = last.lines.get(id)?.cloneNode() as SVGPathElement | undefined;
      if (!line) continue;
      line.removeAttribute('data-line');
      line.dataset.leaving = '';
      layer.querySelector('svg')!.append(line);
      fadeAway(line, line, {});
    }

    if (pace || born.length > 0) start(from, pace ?? 'glide');
    else if (from.size === 0) land();
    else draw(); // only a colour or a text changed: the movement goes on
  });

  useLayoutEffect(() => {
    if (state.from.size > 0 && !state.frame) state.frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
    };
  }, []);

  return { layerRef, followRef, getShown, moveNext, land };
}

export type MapMotion = ReturnType<typeof useMapMotion>;
