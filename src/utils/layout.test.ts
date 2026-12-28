import { describe, expect, it } from 'vitest';
import type { MindMapNode } from '../types';
import { createDefaultMindMap } from './defaultData';
import { autoLayoutMindMap, editTopic, insertTopic, updateTopic } from './layout';
import { getBounds, measureTopic } from './measure';
import { makeTopic, makeVariedMap } from './testMaps';

const get = (nodes: MindMapNode[], id: string) => nodes.find(n => n.id === id)!;

function getOverlaps(nodes: MindMapNode[]): string[] {
  const sizes = nodes.map(measureTopic);
  const found: string[] = [];
  nodes.forEach((a, i) =>
    nodes.slice(i + 1).forEach((b, k) => {
      const j = i + 1 + k;
      if (
        Math.abs(a.x - b.x) < (sizes[i].width + sizes[j].width) / 2 &&
        Math.abs(a.y - b.y) < (sizes[i].height + sizes[j].height) / 2
      ) {
        found.push(`${a.id} × ${b.id}`);
      }
    })
  );
  return found;
}

describe('autoLayoutMindMap', () => {
  it('devolve uma lista vazia para um mapa vazio', () => {
    expect(autoLayoutMindMap([])).toEqual([]);
  });

  it.each([1, 5, 50, 200])('não deixa sobreposições com %i tópicos de tamanhos variados', count => {
    const result = autoLayoutMindMap(makeVariedMap(count));
    expect(result).toHaveLength(count);
    expect(getOverlaps(result)).toEqual([]);
  });

  it('centra cada lado na raiz', () => {
    const result = autoLayoutMindMap(makeVariedMap(50));
    expect(get(result, 't0')).toMatchObject({ x: 0, y: 0 });
    for (const side of [result.filter(n => n.x < 0), result.filter(n => n.x > 0)]) {
      const { top, bottom } = getBounds(side);
      expect(side.length).toBeGreaterThan(0);
      expect(top + bottom).toBeCloseTo(0);
    }
  });

  it('mantém cada ramo no seu lado, mesmo que estejam todos no mesmo', () => {
    const nodes = [
      makeTopic('raiz', null, { x: 500 }),
      makeTopic('a', 'raiz', { x: 300 }),
      makeTopic('b', 'raiz', { x: 200, y: 90 }),
      makeTopic('c', 'raiz', { x: 100, y: 180 }),
      makeTopic('a1', 'a', { x: 900 }),
    ];
    const result = autoLayoutMindMap(nodes);
    expect(result.filter(n => n.x < 0).map(n => n.id)).toEqual(['a', 'b', 'c', 'a1']);
  });

  it('equilibra os lados quando nenhum ramo foi ainda colocado', () => {
    const result = autoLayoutMindMap([
      makeTopic('raiz', null),
      ...['a', 'b', 'c', 'd'].map(id => makeTopic(id, 'raiz')),
    ]);
    expect(result.filter(n => n.x < 0)).toHaveLength(2);
    expect(result.filter(n => n.x > 0)).toHaveLength(2);
  });

  it('respeita a ordem vertical e dá o mesmo resultado à segunda vez', () => {
    const once = autoLayoutMindMap([
      makeTopic('raiz', null),
      makeTopic('a', 'raiz', { x: 10, y: 50 }),
      makeTopic('b', 'raiz', { x: 10, y: -50 }),
    ]);
    expect(get(once, 'b').y).toBeLessThan(get(once, 'a').y);
    expect(autoLayoutMindMap(once)).toEqual(once);

    const big = autoLayoutMindMap(makeVariedMap(50));
    expect(autoLayoutMindMap(big)).toEqual(big);
  });

  it('só muda as posições e não altera os dados recebidos', () => {
    const { nodes } = createDefaultMindMap();
    const before = structuredClone(nodes);
    const result = autoLayoutMindMap(nodes);
    expect(nodes).toEqual(before);
    expect(result.map(n => ({ ...n, x: 0, y: 0 }))).toEqual(before.map(n => ({ ...n, x: 0, y: 0 })));
  });

  it('aguenta tópicos sem pai e ciclos, sem os sobrepor', () => {
    const result = autoLayoutMindMap([
      makeTopic('raiz', null),
      makeTopic('a', 'raiz'),
      makeTopic('solto', 'não-existe'),
      makeTopic('filho', 'solto'),
      makeTopic('x', 'y'),
      makeTopic('y', 'x'),
    ]);
    expect(result).toHaveLength(6);
    expect(getOverlaps(result)).toEqual([]);
  });
});

describe('mapa de exemplo', () => {
  it('abre sem sobreposições', () => {
    expect(getOverlaps(createDefaultMindMap().nodes)).toEqual([]);
  });
});

describe('insertTopic', () => {
  it('nunca cria sobreposições, em qualquer pai', () => {
    let nodes = autoLayoutMindMap(makeVariedMap(30));
    for (let i = 0; i < 60; i++) {
      const parent = nodes[(i * 17) % nodes.length];
      nodes = insertTopic(nodes, makeTopic(`novo${i}`, parent.id, { text: 'Novo Tópico' }));
      expect(getOverlaps(nodes)).toEqual([]);
    }
  });

  it('não mexe nos outros quando há espaço', () => {
    const nodes = autoLayoutMindMap([makeTopic('raiz', null), makeTopic('a', 'raiz')]);
    expect(insertTopic(nodes, makeTopic('b', 'a')).slice(0, 2)).toEqual(nodes);
  });

  it('fica junto dos irmãos, sem se meter no ramo do lado', () => {
    let nodes = autoLayoutMindMap([
      makeTopic('raiz', null),
      ...['a', 'b'].map((id, i) => makeTopic(id, 'raiz', { x: 1, y: i })),
      ...['a1', 'a2'].map((id, i) => makeTopic(id, 'a', { x: 2, y: i })),
      ...['b1', 'b2'].map((id, i) => makeTopic(id, 'b', { x: 2, y: i })),
    ]);
    for (const id of ['a3', 'a4', 'a5']) {
      nodes = insertTopic(nodes, makeTopic(id, 'a', { text: 'Um texto que ocupa mais do que uma linha' }));
      nodes = updateTopic(nodes, id, { text: 'palavra '.repeat(20) });
    }
    const column = nodes.filter(n => /\d/.test(n.id)).sort((x, y) => x.y - y.y);
    expect(column.map(n => n.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2']);
  });

  it('distribui os ramos de um mapa novo pelos dois lados', () => {
    let nodes = [makeTopic('raiz', null)];
    for (const id of ['a', 'b', 'c', 'd']) nodes = insertTopic(nodes, makeTopic(id, 'raiz'));
    expect(nodes.map(n => Math.sign(n.x))).toEqual([0, 1, -1, 1, -1]);
  });
});

describe('updateTopic', () => {
  const longText = 'palavra '.repeat(30);

  it('afasta os vizinhos quando qualquer tópico cresce', () => {
    const nodes = autoLayoutMindMap(makeVariedMap(40));
    nodes.forEach(n => {
      expect(getOverlaps(updateTopic(nodes, n.id, { text: longText, fontSize: 28 }))).toEqual([]);
    });
  });

  it('cresce para fora, sem se aproximar do pai', () => {
    const nodes = autoLayoutMindMap([
      makeTopic('raiz', null),
      makeTopic('a', 'raiz', { x: -1 }),
      makeTopic('a1', 'a', { x: -2 }),
    ]);
    const result = updateTopic(nodes, 'a', { text: longText });
    expect(getBounds([get(result, 'a')]).right).toBe(getBounds([get(nodes, 'a')]).right);
    expect(getBounds([get(result, 'a')]).left - getBounds([get(result, 'a1')]).right).toBe(72);
  });

  it('não mexe em nada quando o tamanho não muda', () => {
    const nodes = makeVariedMap(20); // tópicos empilhados, como num mapa antigo
    const result = updateTopic(nodes, 't3', { color: '#123456' });
    expect(result).toEqual(nodes.map(n => (n.id === 't3' ? { ...n, color: '#123456' } : n)));
  });
});

describe('editTopic', () => {
  const nodes = autoLayoutMindMap(makeVariedMap(40));
  const apply = (start: MindMapNode[], id: string, steps: Partial<MindMapNode>[]) =>
    steps.reduce((current, changes) => editTopic(current, id, changes), start);

  it('voltar ao valor inicial repõe as posições exatas, em qualquer tópico', () => {
    nodes.forEach(({ id, fontSize, text }) => {
      const grown = apply(nodes, id, [{ fontSize: 20 }, { fontSize: 28 }, { text: 'palavra '.repeat(30) }]);
      expect(getOverlaps(grown)).toEqual([]);
      expect(apply(grown, id, [{ text }, { fontSize: 22 }, { fontSize }])).toEqual(nodes);
    });
  });

  it('o resultado não depende do caminho feito até ao valor final', () => {
    const steps = [28, 11, 25, 19].map(fontSize => ({ fontSize }));
    expect(apply(nodes, 't2', steps)).toEqual(updateTopic(nodes, 't2', { fontSize: 19 }));
  });

  it('respeita o que foi movido entretanto', () => {
    const grown = editTopic(nodes, 't2', { fontSize: 28 });
    const moved = grown.map(n => (n.id === 't5' ? { ...n, x: 5000, y: 5000 } : n));
    const back = editTopic(moved, 't2', { fontSize: get(nodes, 't2').fontSize });
    expect(get(back, 't5')).toMatchObject({ x: 5000, y: 5000 });
  });
});
