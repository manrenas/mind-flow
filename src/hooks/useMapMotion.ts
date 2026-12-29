import { useLayoutEffect, useRef, useState } from 'react';
import { MindMap, MindMapNode, ViewportState } from '../types';
import { getConnectorPath } from '../utils/connector';
import { findRoot } from '../utils/layout';
import { fadeAway, isCalm, makeGhost, play, readDuration, settle } from '../utils/motion';

interface Point {
  x: number;
  y: number;
}

type Pace = 'mapa' | 'medio' | 'abertura';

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

export const toTransform = ({ x, y, zoom }: ViewportState) => `translate(${x}px, ${y}px) scale(${zoom})`;

const byId = (nodes: MindMapNode[]) => new Map(nodes.map(n => [n.id, n]));

/**
 * The movement of the map and of the camera, which is only visual. React always has, and draws, the
 * final positions and the final view: here the topics are only shifted from them, on the page itself,
 * by a distance that goes to zero, and the camera is shown on its way. So nothing that is saved, undone or exported can ever see a
 * position in between, and there is no render while it moves.
 */
export function useMapMotion({ map }: MapMotionOptions) {
  /** The element with the topics and the lines */
  const layerRef = useRef<HTMLDivElement>(null);
  /** For what follows a topic: it is called in every frame */
  const followRef = useRef<(() => void) | null>(null);
  const nextRef = useRef<{ pace: Pace; exceptId?: string } | null>(null);
  const [viewport, setViewportState] = useState<ViewportState>({ x: 0, y: 0, zoom: 1 });

  const state = useRef({
    map: undefined as MindMap | undefined,
    nodes: new Map<string, MindMapNode>(),
    topics: new Map<string, HTMLElement>(),
    lines: new Map<string, SVGPathElement>(),
    /** How far each topic that moves was from its place at the start, and is now */
    from: new Map<string, Point>(),
    offsets: new Map<string, Point>(),
    /** Under the finger: they wait where they are */
    held: new Set<string>(),
    start: null as number | null,
    duration: 0,
    frame: 0,
    /** The last view that was asked for: ahead of the state, until the next render */
    viewport,
    camera: null as { from: ViewportState; shown: ViewportState; start: number | null; duration: number } | null,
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

  const getShownViewport = () => state.camera?.shown ?? state.viewport;

  const drawCamera = () => {
    if (layerRef.current) layerRef.current.style.transform = toTransform(getShownViewport());
    followRef.current?.();
  };

  const step = (now: number) => {
    state.frame = 0;
    // The first frame may come late, after a big change: the time counts from it
    const readLeft = (start: number, duration: number) => (isCalm() ? 0 : 1 - settle((now - start) / duration));

    const { camera, viewport: to } = state;
    if (camera) {
      const left = readLeft((camera.start ??= now), camera.duration);
      const between = (a: number, b: number) => b + (a - b) * left;
      const { from } = camera;
      if (left < 0.0005) state.camera = null;
      else camera.shown = { x: between(from.x, to.x), y: between(from.y, to.y), zoom: between(from.zoom, to.zoom) };
      drawCamera();
    }
    if (state.from.size > 0) {
      const left = readLeft((state.start ??= now), state.duration);
      if (left < 0.0005 && state.held.size === 0) return land();
      state.from.forEach(({ x, y }, id) => {
        if (!state.held.has(id)) state.offsets.set(id, { x: x * left, y: y * left });
      });
      draw();
    }
    keepMoving();
  };

  /** Asks for the next frame, while there is something to move */
  const keepMoving = () => {
    if (state.from.size > 0 || state.camera) {
      if (layerRef.current) layerRef.current.dataset.moving = '';
      state.frame ||= requestAnimationFrame(step);
    } else {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      layerRef.current?.removeAttribute('data-moving');
    }
  };

  /** At once, from what is seen now: it is what the hand does, and nothing may take it away from it. */
  const setViewport = (update: (shown: ViewportState) => ViewportState) => {
    state.viewport = update(getShownViewport());
    state.camera = null;
    setViewportState(state.viewport);
    keepMoving();
  };

  /** The same, but the camera slides there. */
  const glideViewport = (update: (last: ViewportState) => ViewportState, pace: Pace = 'mapa') => {
    const last = state.viewport;
    const next = update(last);
    if (next.x === last.x && next.y === last.y && next.zoom === last.zoom) return;
    if (isCalm() || state.nodes.size > MAX_MOVING_TOPICS) return setViewport(() => next);
    const from = getShownViewport();
    state.viewport = next;
    state.camera = { from, shown: from, start: null, duration: readDuration(pace) };
    setViewportState(next);
    keepMoving();
  };

  /** The hand takes over the camera. The topics may finish their way. */
  const stopCamera = () => {
    if (state.camera) setViewport(shown => shown);
  };

  /** A finger is on these topics: if they were moving, they wait for it. */
  const hold = (ids: Set<string>) => {
    state.held = new Set([...ids].filter(id => state.from.has(id)));
  };

  /** The finger is gone, or starts to drag: what is not dragged goes on from where it is. */
  const release = () => {
    if (state.held.size === 0) return;
    state.held = new Set();
    start(new Map(state.offsets), 'mapa');
  };

  /** All the topics go at once to their places. */
  const land = () => {
    if (state.from.size > 0) {
      state.offsets.clear();
      draw();
      state.from.clear();
    }
    keepMoving();
  };

  const start = (from: Map<string, Point>, pace: Pace) => {
    land();
    if (from.size === 0 || state.nodes.size > MAX_MOVING_TOPICS) return;
    Object.assign(state, { from, offsets: new Map(from), start: null, duration: readDuration(pace) });
    draw();
    keepMoving();
  };

  /**
   * The next change to the map is seen as a movement from where the topics are now. One of them can
   * go at once to its place: the one that is being changed, while its neighbours make room.
   */
  const moveNext = (pace: Pace = 'mapa', exceptId?: string) => {
    nextRef.current = { pace, exceptId };
  };

  /** The next colour of a topic goes on to the ones that hang from it, level by level. */
  const startWave = (nodeId: string) => {
    const level = readDuration('onda');
    const seen = new Set<string>(); // also stops at damaged maps with cycles
    const pass = (id: string, depth: number) => {
      if (seen.has(id)) return;
      seen.add(id);
      const painted = [state.topics.get(id)?.firstElementChild, state.lines.get(id)] as (HTMLElement | undefined)[];
      painted.forEach(el => {
        el?.style.setProperty('--wave', `${depth * level}ms`);
        // Once the change has started, the delay is no longer read
        requestAnimationFrame(() => requestAnimationFrame(() => el?.style.removeProperty('--wave')));
      });
      [...state.nodes.values()].filter(n => n.parentId === id).forEach(n => pass(n.id, depth + 1));
    };
    pass(nodeId, 0);
  };

  // After React has drawn the final positions, and before anyone sees them
  useLayoutEffect(() => {
    const next = nextRef.current;
    nextRef.current = null;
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
      return start(from, 'abertura');
    }
    if (map.nodes === last.map.nodes) return state.from.size > 0 ? draw() : undefined;

    const born: MindMapNode[] = [];
    for (const node of map.nodes) {
      const old = last.nodes.get(node.id);
      if (!old) {
        born.push(node);
        continue;
      }
      if (node.id !== next?.exceptId) comesFrom(node, seen(old));
    }

    for (const node of born) {
      let parent = node;
      for (let i = 0; i < 100 && !last.nodes.has(parent.id) && parent.parentId; i++) parent = state.nodes.get(parent.parentId) ?? parent;
      const old = last.nodes.get(parent.id);
      if (old) comesFrom(node, seen(old));
      play(state.topics.get(node.id)?.firstElementChild, [{ opacity: 0, scale: 0.55 }, { scale: 1 }], 'medio', 'mola');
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

    if (next || born.length > 0) return start(from, next?.pace ?? 'mapa');

    // A drag, for example: what it moves is seen there at once, and the rest goes on moving
    for (const id of state.from.keys()) {
      const [old, node] = [last.nodes.get(id), state.nodes.get(id)];
      if (old && node && old.x === node.x && old.y === node.y) continue;
      const el = state.topics.get(id);
      if (el) el.style.translate = '';
      state.from.delete(id);
      state.offsets.delete(id);
    }
    draw();
    keepMoving();
  });

  useLayoutEffect(drawCamera, [viewport]);

  useLayoutEffect(() => {
    keepMoving();
    return () => {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
    };
  }, []);

  return { layerRef, followRef, viewport, setViewport, glideViewport, getShown, getShownViewport, moveNext, startWave, stopCamera, hold, release };
}

export type MapMotion = ReturnType<typeof useMapMotion>;
