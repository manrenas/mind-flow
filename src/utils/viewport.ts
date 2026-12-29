import { MindMapNode, ViewportState } from '../types';
import { findRoot } from './layout';
import { getBounds } from './measure';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 1.1;
/** Below this the text is too small to read, so a map never opens smaller */
const MIN_OPENING_ZOOM = 0.6;

/** Free margin around the map */
const MARGIN = 24;

export interface Size {
  width: number;
  height: number;
}

/** The canvas, as it is on screen */
export interface Screen extends Size {
  /**
   * Height at the bottom that is covered by the floating controls, in a computer. In a phone it
   * is 0: the bottom bar is not on top of the canvas, which ends where the bar starts.
   */
  coveredBottom: number;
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
  return {
    zoom,
    x: screen.width / 2 - point.x * zoom,
    y: (screen.height - screen.coveredBottom) / 2 - point.y * zoom,
  };
}

/** Shows the whole map, centred. It never enlarges it beyond 100%. */
export function fitView(nodes: MindMapNode[], screen: Screen): ViewportState {
  if (nodes.length === 0) return { x: screen.width / 2, y: screen.height / 2, zoom: 1 };

  const { left, top, right, bottom } = getBounds(nodes);
  const freeWidth = Math.max(1, screen.width - 2 * MARGIN);
  const freeHeight = Math.max(1, screen.height - screen.coveredBottom - 2 * MARGIN);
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
  const shift = (start: number, end: number, min: number, max: number) =>
    start < min ? min - start : end > max ? Math.max(max - end, min - start) : 0;
  return {
    zoom,
    x: x + shift(left * zoom + x, right * zoom + x, MARGIN, screen.width - MARGIN),
    y: y + shift(top * zoom + y, bottom * zoom + y, MARGIN, screen.height - screen.coveredBottom - MARGIN),
  };
}

const MENU_GAP = 12;
const MENU_MARGIN = 8;

/**
 * Top left corner, on screen, of the menu of a topic: below it, or above if there is no space
 * below. It never leaves the screen nor goes under the floating controls.
 */
export function placeMenu(topic: MindMapNode, viewport: ViewportState, menu: Size, screen: Screen) {
  const { top, bottom } = getBounds([topic]);
  const maxX = screen.width - menu.width - MENU_MARGIN;
  const maxY = screen.height - screen.coveredBottom - menu.height - MENU_MARGIN;
  const below = bottom * viewport.zoom + viewport.y + MENU_GAP;
  const above = top * viewport.zoom + viewport.y - MENU_GAP - menu.height;
  const y = below > maxY && above >= MENU_MARGIN ? above : below;
  const clamp = (value: number, max: number) => Math.max(MENU_MARGIN, Math.min(max, value));
  return {
    x: clamp(topic.x * viewport.zoom + viewport.x - menu.width / 2, maxX),
    y: clamp(y, maxY),
  };
}
