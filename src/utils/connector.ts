import { MindMap, MindMapNode } from '../types';
import { measureTopic } from './measure';

const MIN_SIDE_GAP = 16;
const MAX_CURVE = 120;
const CURVE_POINTS = 24;
/** The ends go a little under the topics, so that no gap is seen at a round border */
const UNDER_PARENT = 6;
const UNDER_CHILD = 2;

type Point = [x: number, y: number];

/**
 * The line from a topic to its child, as a list of points. It leaves from the sides, or from the
 * top/bottom when one topic is above the other.
 */
function getCentreLine(parent: MindMapNode, child: MindMapNode, lineType: MindMap['lineType']): Point[] {
  const p = measureTopic(parent);
  const c = measureTopic(child);
  const dirX = child.x >= parent.x ? 1 : -1;
  const dirY = child.y >= parent.y ? 1 : -1;
  const gapX = Math.abs(child.x - parent.x) - (p.width + c.width) / 2;
  const gapY = Math.abs(child.y - parent.y) - (p.height + c.height) / 2;
  const sideways = gapX >= MIN_SIDE_GAP || gapX >= gapY;

  // Along `u` the line advances, along `v` it changes sides: x and y, or the other way round
  const [u1, v1, u2, v2] = sideways
    ? [parent.x + dirX * (p.width / 2 - UNDER_PARENT), parent.y, child.x - dirX * (c.width / 2 - UNDER_CHILD), child.y]
    : [parent.y + dirY * (p.height / 2 - UNDER_PARENT), parent.x, child.y - dirY * (c.height / 2 - UNDER_CHILD), child.x];

  let line: Point[];
  if (lineType === 'straight') {
    line = [[u1, v1], [u2, v2]];
  } else if (lineType === 'orthogonal') {
    const middle = (u1 + u2) / 2;
    line = [[u1, v1], [middle, v1], [middle, v2], [u2, v2]];
  } else {
    const bend = (sideways ? dirX : dirY) * Math.min(Math.abs(u2 - u1) * 0.5, MAX_CURVE);
    line = Array.from({ length: CURVE_POINTS + 1 }, (_, i): Point => {
      const t = i / CURVE_POINTS;
      const [a, b, d, e] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
      return [a * u1 + b * (u1 + bend) + d * (u2 - bend) + e * u2, (a + b) * v1 + (d + e) * v2];
    });
  }
  const points = sideways ? line : line.map(([u, v]): Point => [v, u]);
  return points.filter(([x, y], i) => i === 0 || Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) > 0.01);
}

const format = (value: number) => String(Math.round(value * 100) / 100);
const point = (x: number, y: number) => `${format(x)} ${format(y)}`;

/** The outline of a piece of the ribbon, wide as `halfWidth` says at each distance from the start */
function outline(line: Point[], distances: number[], halfWidth: (distance: number) => number): string {
  const left: string[] = [];
  const right: string[] = [];
  const directions = line.slice(1).map(([x, y], i) => {
    const [dx, dy] = [x - line[i][0], y - line[i][1]];
    const length = Math.hypot(dx, dy);
    return [dx / length, dy / length];
  });
  line.forEach(([x, y], i) => {
    const [ax, ay] = directions[Math.max(0, i - 1)];
    const [bx, by] = directions[Math.min(directions.length - 1, i)];
    // In a corner the border goes out to where the two sides meet
    const stretch = halfWidth(distances[i]) / Math.max(0.5, 1 + ax * bx + ay * by);
    const [nx, ny] = [-(ay + by) * stretch, (ax + bx) * stretch];
    left.push(point(x + nx, y + ny));
    right.unshift(point(x - nx, y - ny));
  });
  return `M${left.join('L')}L${right.join('L')}Z`;
}

const circle = (x: number, y: number, r: number) =>
  `M${point(x - r, y)}a${format(r)} ${format(r)} 0 1 0 ${format(2 * r)} 0a${format(r)} ${format(r)} 0 1 0 ${format(-2 * r)} 0Z`;

/**
 * The line from a topic to its child as a ribbon: wide at the parent and thin at the child. It is
 * a filled shape, also when it is dashed or dotted, and the screen and the export draw the same.
 */
export function getConnectorPath(parent: MindMapNode, child: MindMapNode, lineType: MindMap['lineType']): string {
  const line = getCentreLine(parent, child, lineType);
  if (line.length < 2) return '';

  const distances = [0];
  for (let i = 1; i < line.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  }
  const total = distances[distances.length - 1];
  const width = child.lineWidth || 2;
  const [start, end] = [width * 1.15, Math.max(1, width * 0.32)];
  const halfWidth = (distance: number) => start + ((end - start) * distance) / total;

  if (child.lineStyle !== 'dashed' && child.lineStyle !== 'dotted') return outline(line, distances, halfWidth);

  const pointAt = (distance: number): Point => {
    const i = Math.max(1, distances.findIndex(d => d >= distance));
    const k = (distance - distances[i - 1]) / (distances[i] - distances[i - 1]);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
  };

  const pieces: string[] = [];
  for (let from = 0; from < total; ) {
    const half = halfWidth(from);
    if (child.lineStyle === 'dotted') {
      const r = Math.max(1.3, half);
      pieces.push(circle(...pointAt(from), r));
      from += 2 * r + Math.max(3, 1.2 * r);
    } else {
      const to = Math.min(total, from + Math.max(8, 3 * half));
      if (to - from > 0.5) {
        const inside = distances.map((_, i) => i).filter(i => distances[i] > from + 0.01 && distances[i] < to - 0.01);
        pieces.push(
          outline([pointAt(from), ...inside.map(i => line[i]), pointAt(to)], [from, ...inside.map(i => distances[i]), to], halfWidth)
        );
      }
      from = to + Math.max(6, 1.6 * half);
    }
  }
  return pieces.join('');
}
