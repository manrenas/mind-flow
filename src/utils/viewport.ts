import { MindMapNode, ViewportState } from '../types';
import { findRoot } from './layout';
import { getBounds } from './measure';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 1.1;
/** Below this the text is too small to read, so a map never opens smaller */
const MIN_OPENING_ZOOM = 0.6;

/** Free margin around the map */
const MARGIN = 20;

export interface Size {
  width: number;
  height: number;
}

/** The canvas, which takes the whole screen, and how much of each side is under the floating menus */
export interface Screen extends Size {
  covered: { top: number; right: number; bottom: number; left: number };
}

/** The part of the canvas that nothing covers */
export function getFreeArea({ width, height, covered }: Screen) {
  const [left, top] = [covered.left, covered.top];
  const right = Math.max(left + 1, width - covered.right);
  const bottom = Math.max(top + 1, height - covered.bottom);
  return { left, top, right, bottom, centreX: (left + right) / 2, centreY: (top + bottom) / 2 };
}

/** Changes the zoom and keeps the given point of the screen over the same point of the map. */
export function zoomAt(viewport: ViewportState, point: { x: number; y: number }, zoom: number): ViewportState {
  // fitView may have gone below the minimum to show a very big map: do not jump back up
  const nextZoom = Math.min(MAX_ZOOM, Math.max(Math.min(MIN_ZOOM, viewport.zoom), zoom));
  const ratio = nextZoom / viewport.zoom;
  return {
    zoom: nextZoom,
    x: point.x - (point.x - viewport.x) * ratio,
    y: point.y - (point.y - viewport.y) * ratio,
  };
}

/** Places a point of the map at the centre of the space that the controls leave free. */
function centreOn(point: { x: number; y: number }, zoom: number, screen: Screen): ViewportState {
  const { centreX, centreY } = getFreeArea(screen);
  return { zoom, x: centreX - point.x * zoom, y: centreY - point.y * zoom };
}

/** Shows the whole map, centred. It never enlarges it beyond 100%. */
export function fitView(nodes: MindMapNode[], screen: Screen): ViewportState {
  if (nodes.length === 0) return centreOn({ x: 0, y: 0 }, 1, screen);

  const { left, top, right, bottom } = getBounds(nodes);
  const free = getFreeArea(screen);
  const freeWidth = Math.max(1, free.right - free.left - 2 * MARGIN);
  const freeHeight = Math.max(1, free.bottom - free.top - 2 * MARGIN);
  const zoom = Math.min(1, freeWidth / (right - left), freeHeight / (bottom - top));
  return centreOn({ x: (left + right) / 2, y: (top + bottom) / 2 }, zoom, screen);
}

/** What a map shows when it opens: all of it if it stays legible, or else its root at the centre. */
export function openingView(nodes: MindMapNode[], screen: Screen): ViewportState {
  const whole = fitView(nodes, screen);
  return whole.zoom >= MIN_OPENING_ZOOM ? whole : centreOn(findRoot(nodes), MIN_OPENING_ZOOM, screen);
}

/** Moves the map just enough to bring a topic into the screen. */
export function revealTopic(viewport: ViewportState, topic: MindMapNode, screen: Screen): ViewportState {
  const { left, top, right, bottom } = getBounds([topic]);
  const { x, y, zoom } = viewport;
  const free = getFreeArea(screen);
  const shift = (start: number, end: number, min: number, max: number) =>
    start < min ? min - start : end > max ? Math.max(max - end, min - start) : 0;
  return {
    zoom,
    x: x + shift(left * zoom + x, right * zoom + x, free.left + MARGIN, free.right - MARGIN),
    y: y + shift(top * zoom + y, bottom * zoom + y, free.top + MARGIN, free.bottom - MARGIN),
  };
}

const MENU_GAP = 12;
const MENU_MARGIN = 8;

/**
 * Top left corner, on screen, of the menu of a topic: below it, or above if there is no space
 * below. It never leaves the screen nor goes under the floating menus.
 */
export function placeMenu(topic: MindMapNode, viewport: ViewportState, menu: Size, screen: Screen) {
  const { top, bottom } = getBounds([topic]);
  const free = getFreeArea(screen);
  const maxX = free.right - menu.width - MENU_MARGIN;
  const minY = free.top + MENU_MARGIN;
  const maxY = free.bottom - menu.height - MENU_MARGIN;
  const below = bottom * viewport.zoom + viewport.y + MENU_GAP;
  const above = top * viewport.zoom + viewport.y - MENU_GAP - menu.height;
  const y = below > maxY && above >= minY ? above : below;
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  return {
    x: clamp(topic.x * viewport.zoom + viewport.x - menu.width / 2, free.left + MENU_MARGIN, maxX),
    y: clamp(y, minY, maxY),
  };
}
