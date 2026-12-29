import { describe, expect, it } from 'vitest';
import { getConnectorPath } from './connector';
import { measureTopic } from './measure';
import { makeTopic } from './testMaps';

const parent = makeTopic('a', null);
const { width, height } = measureTopic(parent);
const LINE_TYPES = ['curved', 'straight', 'orthogonal'] as const;
const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;

/** Os pontos do contorno (só do traço contínuo, que não tem curvas) */
const readPoints = (path: string) =>
  path.replace(/[MZ]/g, '').split('L').map(p => p.split(' ').map(Number) as [number, number]);
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('ligações em fita', () => {
  for (const lineType of LINE_TYPES) {
    it(`${lineType}: larga junto ao pai e fina junto ao filho, dos dois lados e para cima e para baixo`, () => {
      for (const [x, y] of [[400, 90], [-400, 90], [10, 300], [10, -300], [400, 0]]) {
        const child = makeTopic('b', 'a', { x, y, lineWidth: 6 });
        const points = readPoints(getConnectorPath(parent, child, lineType));
        const half = points.length / 2;
        expect(distance(points[0], points.at(-1)!)).toBeCloseTo(2 * 6 * 1.15, 1);
        expect(distance(points[half - 1], points[half])).toBeCloseTo(2 * 6 * 0.32, 1);
        // Começa debaixo da borda do pai e acaba debaixo da borda do filho
        const start = [(points[0][0] + points.at(-1)![0]) / 2, (points[0][1] + points.at(-1)![1]) / 2];
        const isAbove = Math.abs(y) > 200;
        expect(Math.abs(start[isAbove ? 1 : 0])).toBeCloseTo((isAbove ? height : width) / 2 - 6, 1);
      }
    });
  }

  it('cada tipo de linha e de traço tem o seu desenho', () => {
    const paths = LINE_TYPES.flatMap(type =>
      LINE_STYLES.map(lineStyle => getConnectorPath(parent, makeTopic('b', 'a', { x: 400, y: 90, lineStyle }), type))
    );
    expect(new Set(paths).size).toBe(9);
    LINE_STYLES.forEach((style, i) => {
      const pieces = paths[i].match(/M/g)!.length;
      if (style === 'solid') expect(pieces).toBe(1);
      else expect(pieces).toBeGreaterThan(8);
    });
  });

  it('nunca dá valores inválidos, nem com tópicos sobrepostos', () => {
    for (const type of LINE_TYPES) {
      for (const lineStyle of LINE_STYLES) {
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [width, 0], [width - 8, 0], [0, height - 8], [60, 20], [-3000, 5000]]) {
          const path = getConnectorPath(parent, makeTopic('b', 'a', { x, y, lineStyle, lineWidth: 8 }), type);
          expect(path).not.toMatch(/NaN|Infinity|undefined/);
        }
      }
    }
  });
});
