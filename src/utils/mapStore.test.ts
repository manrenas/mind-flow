import { describe, expect, it } from 'vitest';
import { FakeStorage } from './fakeStorage';
import { addBackup, deleteMap, eraseDeleted, listBackups, listDeleted, restoreMap, loadMaps, saveIndex, saveLast, saveMap } from './mapStore';
import type { MindMap } from '../types';
import { makeTopic } from './testMaps';

const makeMap = (id: string, props: Partial<MindMap> = {}): MindMap => ({
  id, name: `Mapa ${id}`, nodes: [makeTopic('r', null), makeTopic('a', 'r', { x: 100 })],
  createdAt: '2026-01-01', updatedAt: '2026-01-01', themeColor: '#8B5CF6', gridType: 'dots', lineType: 'curved', ...props,
});
const [a, b, c] = ['a', 'b', 'c'].map(id => makeMap(id));

function makeStore(maps: MindMap[]) {
  const storage = new FakeStorage();
  maps.forEach(m => saveMap(storage, m));
  saveIndex(storage, maps);
  return storage;
}
const ids = (storage: Storage) => loadMaps(storage).maps.map(m => m.id);

describe('registos por mapa', () => {
  it('devolve os mapas iguais, pela ordem do índice, e o último aberto', () => {
    const storage = makeStore([c, a, b]);
    saveLast(storage, 'a');
    expect(loadMaps(storage)).toMatchObject({ maps: [c, a, b], lastId: 'a', damaged: [] });
  });

  it('refaz o índice a partir dos registos', () => {
    const storage = makeStore([a, b]);
    saveMap(storage, c); // fora do índice
    expect(ids(storage)).toEqual(['a', 'b', 'c']);
    storage.setItem('mind_flow:index', '{estragado');
    expect(ids(storage).sort()).toEqual(['a', 'b', 'c']);
    storage.removeItem('mind_flow:map:a'); // no índice, sem registo
    expect(ids(storage)).not.toContain('a');
  });

  it('cada gravação tem uma versão nova e diz de qual partiu', () => {
    const storage = makeStore([a]);
    const read = () => JSON.parse(storage.getItem('mind_flow:map:a')!);
    const first = read();
    saveMap(storage, { ...a, name: 'outro' });
    expect(read()).toMatchObject({ version: 2, base: first.rev });
    expect(read().rev).not.toBe(first.rev);
  });

  it('não abre nem altera um registo de uma versão mais recente da app', () => {
    const storage = makeStore([a]);
    storage.setItem('mind_flow:map:z', '{"version":3,"novo":true}');
    const before = storage.dump();
    expect(loadMaps(storage)).toMatchObject({ maps: [a], newer: 1 });
    expect(storage.dump()).toEqual(before);
  });
});

describe('eliminar', () => {
  it('recuperar também não precisa de espaço, e o mapa volta igual', () => {
    const storage = makeStore([a, b]);
    deleteMap(storage, 'a');
    storage.limit = storage.used;
    restoreMap(storage, 'a');
    expect(loadMaps(storage).maps).toEqual([a, b]);
    expect(listDeleted(storage)).toEqual([]);
  });

  it('só apaga de vez um mapa que ainda esteja eliminado', () => {
    const storage = makeStore([a, b]);
    deleteMap(storage, 'b');
    expect(listDeleted(storage)).toMatchObject([{ id: 'b', name: 'Mapa b' }]);
    eraseDeleted(storage, 'a');
    eraseDeleted(storage, 'b');
    expect(ids(storage)).toEqual(['a']);
    expect(storage.getItem('mind_flow:map:b')).toBeNull();
  });

  it('funciona com o armazenamento cheio, sem perder o mapa', () => {
    const storage = makeStore([a, b, c]);
    storage.limit = storage.used;
    expect(() => saveMap(storage, { ...a, name: 'um nome mais comprido' })).toThrow();
    deleteMap(storage, 'b');
    deleteMap(storage, 'a');
    saveIndex(storage, [c]);
    expect(ids(storage)).toEqual(['c']);
    expect(JSON.parse(storage.getItem('mind_flow:map:b')!)).toMatchObject({ deletedAt: expect.any(Number), map: b });

    // Ainda cheio, também dá para voltar atrás
    saveMap(storage, b);
    expect(ids(storage)).toEqual(['c', 'b']);
  });

  it('um mapa eliminado não volta por causa de um índice antigo', () => {
    const storage = makeStore([a, b]);
    deleteMap(storage, 'a');
    saveIndex(storage, [a, b]);
    expect(ids(storage)).toEqual(['b']);
  });
});

describe('mapas estragados', () => {
  const damage = (storage: FakeStorage, id: string, map: unknown) =>
    storage.setItem(`mind_flow:map:${id}`, JSON.stringify({ version: 2, rev: 'x', base: 'y', map }));

  it('abre os outros, repara o que dá e guarda os originais', () => {
    const storage = makeStore([a, b, c]);
    const broken = { ...a, nodes: [null, ...a.nodes] };
    damage(storage, 'a', broken);
    storage.setItem('mind_flow:map:b', '{"version":2,"map":{"nod');
    const { maps, damaged } = loadMaps(storage);
    expect(maps).toEqual([a, c]);
    expect(damaged).toMatchObject([
      { kind: 'repaired', name: 'Mapa a', problems: ['1 tópico vazio removido'] },
      { kind: 'rejected', name: 'Mapa b' },
    ]);
    expect(listBackups(storage).map(x => x.raw).sort()).toEqual([JSON.stringify(broken), '{"version":2,"map":{"nod'].sort());
  });

  it('nunca guarda o mesmo original duas vezes, mesmo após vários arranques', () => {
    const storage = makeStore([a, b]);
    for (let i = 0; i < 3; i++) {
      damage(storage, 'a', { ...a, nodes: [null, ...a.nodes] }); // volta a estragar-se da mesma forma
      storage.setItem('mind_flow:map:b', '{');
      loadMaps(storage);
      loadMaps(storage);
    }
    expect(listBackups(storage)).toHaveLength(2);
    const raw = 'original';
    const add = () => addBackup(storage, { name: 'x', source: 'import', problems: [], raw });
    expect(add()).toBe(add());
    expect(listBackups(storage)).toHaveLength(3);
  });

  it('sem espaço para o original, não lhe toca e abre só para leitura', () => {
    const storage = makeStore([a, b]);
    damage(storage, 'a', { ...a, nodes: [null, ...a.nodes] });
    storage.setItem('mind_flow:map:b', '{');
    storage.limit = storage.used;
    const before = storage.dump();
    const { maps, readOnly, damaged } = loadMaps(storage);
    expect(maps).toEqual([a]);
    expect([...readOnly]).toEqual(['a']);
    expect(damaged.map(d => d.raw)).toEqual([JSON.stringify({ ...a, nodes: [null, ...a.nodes] }), '{']);
    expect(storage.dump()).toEqual(before);
  });
});
