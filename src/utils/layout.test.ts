import { describe, expect, it } from 'vitest';
import type { MindMapNode } from '../types';
import { createDefaultMindMap } from './defaultData';
import { autoLayoutMindMap } from './layout';

function topic(id: string, parentId: string | null, x = 7, y = 9): MindMapNode {
  return {
    id,
    parentId,
    x,
    y,
    text: id,
    color: '#FFFFFF',
    textColor: '#000000',
    borderColor: '#000000',
    shape: 'rounded',
    fontSize: 13,
    isBold: false,
    isItalic: false,
  };
}

// "+ 0" transforma -0 em 0, que são a mesma posição
const positions = (nodes: MindMapNode[]) =>
  Object.fromEntries(nodes.map(n => [n.id, [n.x + 0, n.y + 0]]));

describe('autoLayoutMindMap', () => {
  it('devolve uma lista vazia para um mapa vazio', () => {
    expect(autoLayoutMindMap([])).toEqual([]);
  });

  it('põe a raiz no centro', () => {
    expect(positions(autoLayoutMindMap([topic('raiz', null, 50, -30)]))).toEqual({ raiz: [0, 0] });
  });

  it('põe a primeira metade dos ramos à direita e o resto à esquerda', () => {
    const result = autoLayoutMindMap([
      topic('raiz', null),
      topic('a', 'raiz'),
      topic('b', 'raiz'),
      topic('c', 'raiz'),
    ]);
    expect(positions(result)).toEqual({
      raiz: [0, 0],
      a: [220, -60],
      b: [220, 60],
      c: [-220, 0],
    });
  });

  it('afasta cada nível da raiz e centra o pai nos filhos', () => {
    const result = autoLayoutMindMap([
      topic('raiz', null),
      topic('a', 'raiz'),
      topic('b', 'raiz'),
      topic('a1', 'a'),
      topic('a2', 'a'),
      topic('b1', 'b'),
    ]);
    expect(positions(result)).toEqual({
      raiz: [0, 0],
      a: [220, 60],
      a1: [440, 0],
      a2: [440, 120],
      b: [-220, 0],
      b1: [-440, 0],
    });
  });

  it('só muda as posições e não altera os dados recebidos', () => {
    const { nodes } = createDefaultMindMap();
    const before = structuredClone(nodes);
    const result = autoLayoutMindMap(nodes);

    expect(nodes).toEqual(before);
    expect(result.map(n => ({ ...n, x: 0, y: 0 }))).toEqual(before.map(n => ({ ...n, x: 0, y: 0 })));
  });

  it('não põe dois tópicos na mesma posição', () => {
    const result = autoLayoutMindMap(createDefaultMindMap().nodes);
    expect(new Set(result.map(n => `${n.x},${n.y}`)).size).toBe(result.length);
  });

  it('deixa no sítio um tópico cujo pai não existe', () => {
    const result = autoLayoutMindMap([topic('raiz', null), topic('a', 'raiz'), topic('solto', 'x')]);
    expect(positions(result).solto).toEqual([7, 9]);
  });
});
