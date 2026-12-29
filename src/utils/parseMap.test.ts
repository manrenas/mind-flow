import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MindMapNode } from '../types';
import { parseMap } from './parseMap';
import { makeTopic } from './testMaps';

/** O que a versão antiga da app gravou, produzido a usá-la num browser. */
const realMaps = JSON.parse(readFileSync('src/utils/fixtures/mind_flow_maps.json', 'utf8'));

const makeMap = (nodes: unknown, props = {}) => ({
  id: 'm',
  name: 'Mapa',
  nodes,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  themeColor: '#8B5CF6',
  gridType: 'dots',
  lineType: 'curved',
  ...props,
});

function repair(nodes: unknown, props = {}) {
  const result = parseMap(makeMap(nodes, props));
  if (!result.ok) throw new Error(result.error);
  expect(result.problems.length).toBeGreaterThan(0);
  // O que sai de uma reparação é sempre um mapa válido
  expect(parseMap(result.map)).toEqual({ ok: true, map: result.map, problems: [] });
  return result.map;
}
const parents = (nodes: MindMapNode[]) => Object.fromEntries(nodes.map(n => [n.id, n.parentId]));
const root = makeTopic('r', null);

describe('parseMap com mapas válidos', () => {
  it('não altera nada nos mapas gravados pela versão antiga', () => {
    expect(realMaps).toHaveLength(3);
    for (const map of realMaps) {
      const before = JSON.stringify(map);
      const result = parseMap(map);
      expect(result).toEqual({ ok: true, map, problems: [] });
      expect(result.ok && JSON.stringify(result.map)).toBe(before);
    }
  });

  it('mantém campos que não conhece', () => {
    const map = makeMap([{ ...root, nota: 'x' }], { futuro: [1] });
    expect(parseMap(map)).toEqual({ ok: true, map, problems: [] });
  });
});

describe('parseMap rejeita', () => {
  it.each([
    ['null', null],
    ['um texto', 'mapa'],
    ['uma lista', []],
    ['um mapa sem tópicos', makeMap(undefined)],
    ['nodes que não é lista', makeMap({ a: 1 })],
    ['uma lista vazia', makeMap([])],
    ['só tópicos vazios (bug 1)', makeMap([null])],
  ])('%s', (_, data) => {
    const result = parseMap(data);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/\.$/);
  });
});

describe('parseMap repara', () => {
  it('tópicos null ou que não são objetos', () => {
    expect(repair([null, root, 3, 'x', [], makeTopic('a', 'r')]).nodes.map(n => n.id)).toEqual(['r', 'a']);
  });

  it('ids repetidos: o primeiro fica com o id e os filhos, e nenhum se perde', () => {
    const { nodes } = repair([
      root,
      makeTopic('a', 'r', { text: 'um' }),
      makeTopic('a', 'r', { text: 'dois' }),
      makeTopic('a-2', 'a', { text: 'filho' }),
    ]);
    expect(nodes.map(n => n.text)).toEqual(['r', 'um', 'dois', 'filho']);
    expect(new Set(nodes.map(n => n.id)).size).toBe(4);
    expect(nodes[1].id).toBe('a');
    expect(nodes[3]).toMatchObject({ id: 'a-2', parentId: 'a' });
  });

  it('ids em falta', () => {
    const { nodes } = repair([root, { ...makeTopic('a', 'r'), id: undefined }, { ...makeTopic('b', 'r'), id: '' }]);
    expect(nodes.every(n => typeof n.id === 'string' && n.id)).toBe(true);
    expect(new Set(nodes.map(n => n.id)).size).toBe(3);
  });

  it('ids que são números, sem perder as ligações', () => {
    const { nodes } = repair([{ ...root, id: 1 }, { ...makeTopic('a', null), parentId: 1 }]);
    expect(parents(nodes)).toEqual({ '1': null, a: '1' });
  });

  it('pais inexistentes', () => {
    expect(parents(repair([root, makeTopic('a', 'fantasma'), makeTopic('b', 'a')]).nodes)).toEqual({ r: null, a: 'r', b: 'a' });
  });

  it('ciclos: só o primeiro tópico do ciclo muda de pai', () => {
    const nodes = [root, makeTopic('fora', 'b'), makeTopic('a', 'c'), makeTopic('b', 'a'), makeTopic('c', 'b'), makeTopic('eu', 'eu')];
    expect(parents(repair(nodes).nodes)).toEqual({ r: null, fora: 'b', a: 'r', b: 'a', c: 'b', eu: 'r' });
  });

  it('várias raízes: fica a primeira', () => {
    expect(parents(repair([makeTopic('a', 'r'), root, makeTopic('r2', null)]).nodes)).toEqual({ a: 'r', r: null, r2: 'r' });
  });

  it('nenhuma raiz: o primeiro sem pai válido, ou o primeiro da lista', () => {
    expect(parents(repair([makeTopic('b', 'a'), makeTopic('a', 'fantasma')]).nodes)).toEqual({ b: 'a', a: null });
    expect(parents(repair([makeTopic('a', 'b'), makeTopic('b', 'a')]).nodes)).toEqual({ a: null, b: 'a' });
  });

  it('coordenadas inválidas', () => {
    const { nodes } = repair([
      { ...root, x: null },
      { ...makeTopic('a', 'b'), x: NaN },
      { ...makeTopic('b', 'r'), y: 'abc' },
      { ...makeTopic('c', 'r'), x: '-500', y: '12' },
      { ...makeTopic('d', 'r'), x: 1e300 },
    ]);
    expect(nodes.map(n => n.id)).toEqual(['r', 'a', 'b', 'c', 'd']);
    expect(nodes.every(n => Math.abs(n.x) < 5000 && Math.abs(n.y) < 5000)).toBe(true);
    expect(nodes[0]).toMatchObject({ x: 0, y: 0 });
    expect(nodes[3]).toMatchObject({ x: -500, y: 12 });
    expect(new Set(nodes.map(n => `${n.x},${n.y}`)).size).toBe(5);
  });

  it('cores, formas, letra, linhas e texto inválidos', () => {
    const { nodes, lineType, name } = repair(
      [
        root,
        {
          ...makeTopic('a', 'r'),
          color: 'url(#x)', textColor: 7, borderColor: '#abc', shape: 'estrela', fontSize: -3, isBold: 'sim',
          text: 42, lineColor: 'azul', lineWidth: 'x', lineStyle: 'onda',
        },
      ],
      { lineType: 'espiral', name: '  ' }
    );
    expect(nodes[1]).toMatchObject({ borderColor: '#aabbcc', shape: 'rounded', isBold: false, text: '42' });
    expect(nodes[1].color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(nodes[1].fontSize).toBeGreaterThan(10);
    expect(nodes[1].lineColor).toBeUndefined();
    expect(lineType).toBe('curved');
    expect(name).toBe('Mapa sem nome');
  });

  it('diz o que corrigiu, em palavras', () => {
    const result = parseMap(makeMap([null, null, root, makeTopic('a', 'x')]));
    expect(result.ok && result.problems).toEqual(['2 tópicos vazios removidos', '1 tópico sem pai válido ligado à raiz']);
  });
});
