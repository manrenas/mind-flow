import { MindMapNode, ViewportState } from '../types';
import { getBounds } from './measure';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 1.1;

/** Free margin around the map. The bottom one leaves space for the floating controls. */
const MARGIN = { left: 24, top: 24, right: 24, bottom: 112 };

export interface Size {
  width: number;
  height: number;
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

/** Shows the whole map, centred. It never enlarges it beyond 100%. */
export function fitView(nodes: MindMapNode[], screen: Size): ViewportState {
  if (nodes.length === 0) return { x: screen.width / 2, y: screen.height / 2, zoom: 1 };

  const { left, top, right, bottom } = getBounds(nodes);
  const freeWidth = Math.max(1, screen.width - MARGIN.left - MARGIN.right);
  const freeHeight = Math.max(1, screen.height - MARGIN.top - MARGIN.bottom);
  const zoom = Math.min(1, freeWidth / (right - left), freeHeight / (bottom - top));
  return {
    zoom,
    x: MARGIN.left + freeWidth / 2 - ((left + right) / 2) * zoom,
    y: MARGIN.top + freeHeight / 2 - ((top + bottom) / 2) * zoom,
  };
}

/** Moves the map just enough to bring a topic into the screen. */
export function revealTopic(viewport: ViewportState, topic: MindMapNode, screen: Size): ViewportState {
  const { left, top, right, bottom } = getBounds([topic]);
  const { x, y, zoom } = viewport;
  const shift = (start: number, end: number, min: number, max: number) =>
    start < min ? min - start : end > max ? Math.max(max - end, min - start) : 0;
  return {
    zoom,
    x: x + shift(left * zoom + x, right * zoom + x, MARGIN.left, screen.width - MARGIN.right),
    y: y + shift(top * zoom + y, bottom * zoom + y, MARGIN.top, screen.height - MARGIN.bottom),
  };
}
