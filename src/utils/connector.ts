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

  const line: Point[] = [];
  const add = (u: number, v: number) => {
    const [x, y] = sideways ? [u, v] : [v, u];
    const last = line[line.length - 1];
    // Two points in the same place have no direction between them
    if (!last || Math.hypot(x - last[0], y - last[1]) > 0.01) line.push([x, y]);
  };
  if (lineType === 'straight') {
    add(u1, v1);
    add(u2, v2);
  } else if (lineType === 'orthogonal') {
    const middle = (u1 + u2) / 2;
    add(u1, v1);
    add(middle, v1);
    add(middle, v2);
    add(u2, v2);
  } else {
    const bend = (sideways ? dirX : dirY) * Math.min(Math.abs(u2 - u1) * 0.5, MAX_CURVE);
    for (let i = 0; i <= CURVE_POINTS; i++) {
      const t = i / CURVE_POINTS;
      const s = 1 - t;
      const [a, b, d, e] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      add(a * u1 + b * (u1 + bend) + d * (u2 - bend) + e * u2, (a + b) * v1 + (d + e) * v2);
    }
  }
  return line;
}

/** With two decimals at most. Made from whole numbers, which is much faster: it runs in every frame. */
function format(value: number): string {
  const cents = Math.round(Math.abs(value) * 100);
  const sign = value < 0 && cents > 0 ? '-' : '';
  const decimals = cents % 100;
  const whole = sign + (cents - decimals) / 100;
  if (decimals === 0) return whole;
  return whole + (decimals % 10 === 0 ? `.${decimals / 10}` : decimals < 10 ? `.0${decimals}` : `.${decimals}`);
}
const point = (x: number, y: number) => `${format(x)} ${format(y)}`;

/** The outline of a piece of the ribbon, wide as `halfWidth` says at each distance from the start */
function outline(line: Point[], distances: number[], halfWidth: (distance: number) => number): string {
  let left = '';
  let right = '';
  let [ax, ay] = [0, 0];
  for (let i = 0; i < line.length; i++) {
    const [x, y] = line[i];
    let [bx, by] = [ax, ay];
    if (i < line.length - 1) {
      const [dx, dy] = [line[i + 1][0] - x, line[i + 1][1] - y];
      const length = Math.hypot(dx, dy);
      [bx, by] = [dx / length, dy / length];
      if (i === 0) [ax, ay] = [bx, by];
    }
    // In a corner the border goes out to where the two sides meet
    const stretch = halfWidth(distances[i]) / Math.max(0.5, 1 + ax * bx + ay * by);
    const nx = -(ay + by) * stretch;
    const ny = (ax + bx) * stretch;
    left += (i === 0 ? 'M' : 'L') + point(x + nx, y + ny);
    right = 'L' + point(x - nx, y - ny) + right;
    [ax, ay] = [bx, by];
  }
  return `${left}${right}Z`;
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

  let segment = 1; // the pieces are asked for in order, so it only goes forward
  const pointAt = (distance: number): Point => {
    while (segment < line.length - 1 && distances[segment] < distance) segment++;
    const [[x1, y1], [x2, y2]] = [line[segment - 1], line[segment]];
    const k = (distance - distances[segment - 1]) / (distances[segment] - distances[segment - 1]);
    return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
  };

  let path = '';
  for (let from = 0; from < total; ) {
    const half = halfWidth(from);
    if (child.lineStyle === 'dotted') {
      const r = Math.max(1.3, half);
      path += circle(...pointAt(from), r);
      from += 2 * r + Math.max(3, 1.2 * r);
    } else {
      const to = Math.min(total, from + Math.max(8, 3 * half));
      if (to - from > 0.5) {
        const piece = [pointAt(from)];
        const at = [from];
        for (let i = segment; i < line.length && distances[i] < to - 0.01; i++) {
          if (distances[i] <= from + 0.01) continue;
          piece.push(line[i]);
          at.push(distances[i]);
        }
        piece.push(pointAt(to));
        at.push(to);
        path += outline(piece, at, halfWidth);
      }
      from = to + Math.max(6, 1.6 * half);
    }
  }
  return path;
}
