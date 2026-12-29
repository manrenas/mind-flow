import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from './fakeStorage';
import { deleteMap, listBackups, loadMaps, NoSpaceError, saveMap } from './mapStore';
import { importLegacyChanges, migrate, withLock } from './migration';
import { makeTopic } from './testMaps';

const LEGACY = 'mind_flow_maps';
const real = readFileSync('src/utils/fixtures/mind_flow_maps.json', 'utf8');
const realMaps = JSON.parse(real);

const migrated = (legacy = real) => {
  const storage = new FakeStorage({ [LEGACY]: legacy });
  migrate(storage);
  return storage;
};
const ids = (storage: Storage) => loadMaps(storage).maps.map(m => m.id);
/** Tudo menos a hora da migração */
const content = (storage: FakeStorage) =>
  Object.fromEntries(Object.entries(storage.dump()).map(([k, v]) => [k, v.replace(/"(doneAt|createdAt)":"2[^"]*Z","/g, '"')]));
const setLegacy = (storage: Storage, maps: unknown[]) => storage.setItem(LEGACY, JSON.stringify(maps));
const map = (id: unknown, name: string, props = {}) => ({ ...realMaps[0], id, name, ...props });

describe('migração dos dados reais', () => {
  it('passa todos os mapas sem diferenças e deixa a chave antiga igual', () => {
    const storage = migrated();
    const { maps, damaged } = loadMaps(storage);
    expect(JSON.stringify(maps)).toBe(real);
    expect(damaged).toEqual([]);
    expect(storage.getItem(LEGACY)).toBe(real);
    expect(listBackups(storage)).toEqual([]);
  });

  it('só corre uma vez, e um mapa apagado depois não volta', () => {
    const storage = migrated();
    deleteMap(storage, 'demo-map');
    const before = storage.dump();
    migrate(storage);
    importLegacyChanges(storage);
    expect(storage.dump()).toEqual(before);
    expect(ids(storage)).toEqual(realMaps.slice(0, 2).map((m: { id: string }) => m.id));
  });

  it('sem dados antigos, fica marcada como feita', () => {
    const storage = new FakeStorage();
    expect(migrate(storage)).toEqual([]);
    expect(loadMaps(storage).maps).toEqual([]);
    setLegacy(storage, realMaps);
    migrate(storage);
    expect(loadMaps(storage).maps).toEqual([]);
  });
});

describe('migração interrompida', () => {
  /** O conteúdo do armazenamento antes de cada escrita, como ficaria se a página morresse ali */
  const crashes = (legacy: string) => {
    const storage = new FakeStorage({ [LEGACY]: legacy });
    const states: Record<string, string>[] = [];
    storage.onWrite = () => states.push(storage.dump());
    migrate(storage);
    return states;
  };

  it('recomeça bem depois de parar em qualquer escrita', () => {
    const legacy = JSON.stringify([...realMaps, map('mau', 'Mau', { nodes: [null] }), map('m', 'M', { nodes: [null, makeTopic('r', null)] })]);
    const states = crashes(legacy);
    expect(states.length).toBeGreaterThan(6);
    const expected = content(migrated(legacy));
    for (const state of states) {
      const storage = new FakeStorage(state);
      migrate(storage);
      expect(content(storage)).toEqual(expected);
    }
  });

  it('usa os dados atuais se a versão antiga os mudou entretanto', () => {
    const states = crashes(real);
    const now = [{ ...realMaps[0], name: 'Mudou' }, realMaps[1]]; // e apagou o terceiro
    for (const state of states) {
      const storage = new FakeStorage(state);
      setLegacy(storage, now);
      migrate(storage);
      expect(loadMaps(storage).maps).toEqual(now);
    }
  });

  it('sem espaço, para qualquer limite, não deixa nada a meio', () => {
    const full = migrated().used;
    const initial = { [LEGACY]: real };
    let failures = 0;
    for (let limit = real.length + LEGACY.length; limit <= full; limit += 97) {
      const storage = new FakeStorage(initial);
      storage.limit = limit;
      try {
        migrate(storage);
      } catch (e) {
        failures++;
        expect(e).toBeInstanceOf(NoSpaceError);
        expect(storage.dump()).toEqual(initial);
        // Com espaço, volta a tentar e consegue
        storage.limit = Infinity;
        migrate(storage);
      }
      expect(JSON.stringify(loadMaps(storage).maps)).toBe(real);
    }
    expect(failures).toBeGreaterThan(50);
  });
});

describe('migração de dados estragados', () => {
  it('ids repetidos ou em falta: nenhum mapa se perde', () => {
    const legacy = [
      map('x', 'um'), map('x', 'dois'), map('x-2', 'três'), map(undefined, 'quatro'), map('', 'cinco'), map(undefined, 'quatro'), map(7, 'seis'), map('x', 'sete'),
    ];
    const { maps } = loadMaps(migrated(JSON.stringify(legacy)));
    expect(maps.map(m => m.name)).toEqual(['um', 'dois', 'três', 'quatro', 'cinco', 'quatro', 'seis', 'sete']);
    expect(new Set(maps.map(m => m.id)).size).toBe(8);
    expect(maps[0].id).toBe('x');
    expect(maps[2].id).toBe('x-2');
    expect(maps.every(m => typeof m.id === 'string' && m.id !== '')).toBe(true);
  });

  it('um mapa estragado não impede os outros, e o original fica guardado uma só vez', () => {
    const bad = map('mau', 'Mau', { nodes: [null] });
    const legacy = JSON.stringify([realMaps[0], bad, null, realMaps[1]]);
    const storage = new FakeStorage({ [LEGACY]: legacy });
    expect(migrate(storage)).toMatchObject([{ kind: 'rejected', name: 'Mau' }, { kind: 'rejected' }]);
    for (let i = 0; i < 3; i++) {
      migrate(storage);
      importLegacyChanges(storage);
      expect(loadMaps(storage)).toMatchObject({ maps: [realMaps[0], realMaps[1]], damaged: [] });
    }
    expect(listBackups(storage).map(b => b.raw).sort()).toEqual([JSON.stringify(bad), 'null'].sort());
  });

  it.each(['{estragado', '{"a":1}', '"texto"'])('chave antiga ilegível: %s', legacy => {
    const storage = new FakeStorage({ [LEGACY]: legacy });
    expect(migrate(storage)).toMatchObject([{ kind: 'rejected' }]);
    expect(listBackups(storage)).toMatchObject([{ raw: legacy }]);
    expect(storage.getItem(LEGACY)).toBe(legacy);
  });
});

describe('alterações da versão antiga depois da migração', () => {
  const change = (name: string) => [{ ...realMaps[0], name }, ...realMaps.slice(1)];
  const copies = (storage: Storage) => loadMaps(storage).maps.slice(3).map(m => m.name);

  it('entram numa única cópia por mapa, que não se repete em cada arranque', () => {
    const storage = migrated();
    for (const name of ['A', 'B', 'C']) {
      setLegacy(storage, change(name));
      expect(importLegacyChanges(storage).maps).toHaveLength(1);
      expect(importLegacyChanges(storage).maps).toHaveLength(0);
      expect(copies(storage)).toEqual([`${name} (versão anterior)`]);
    }
    expect(loadMaps(storage).maps.slice(0, 3)).toEqual(realMaps); // os meus não mudam
    expect(storage.getItem(LEGACY)).toBe(JSON.stringify(change('C')));
  });

  it('uma cópia já editada não é substituída', () => {
    const storage = migrated();
    setLegacy(storage, change('A'));
    const [copy] = importLegacyChanges(storage).maps;
    saveMap(storage, { ...copy, name: 'Editada por mim' });
    setLegacy(storage, change('B'));
    importLegacyChanges(storage);
    setLegacy(storage, change('C'));
    importLegacyChanges(storage);
    expect(copies(storage)).toEqual(['Editada por mim', 'C (versão anterior)']);
  });

  it('uma cópia eliminada não volta, a não ser que haja alterações novas', () => {
    const storage = migrated();
    setLegacy(storage, change('A'));
    deleteMap(storage, importLegacyChanges(storage).maps[0].id);
    importLegacyChanges(storage);
    expect(copies(storage)).toEqual([]);
    setLegacy(storage, change('B'));
    importLegacyChanges(storage);
    expect(copies(storage)).toEqual(['B (versão anterior)']);
  });

  it('mapas novos entram e mapas apagados lá não desaparecem aqui', () => {
    const storage = migrated();
    setLegacy(storage, [map('novo', 'Novo'), realMaps[1]]);
    importLegacyChanges(storage);
    expect(ids(storage).slice(0, 3)).toEqual(realMaps.map((m: { id: string }) => m.id));
    expect(copies(storage)).toEqual(['Novo (versão anterior)']);
  });

  it('sem espaço para a cópia, volta a tentar depois', () => {
    const storage = migrated();
    setLegacy(storage, change('A'));
    storage.limit = storage.used;
    expect(() => importLegacyChanges(storage)).toThrow(NoSpaceError);
    storage.limit = Infinity;
    expect(importLegacyChanges(storage).maps).toHaveLength(1);
  });
});

describe('sem Web Locks (http://IP:3000)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('dois separadores nunca trabalham ao mesmo tempo, e quem chega depois não apaga nada', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('crypto', undefined);
    const storage = new FakeStorage({ [LEGACY]: real });
    let runs = 0;
    const tab = async () => {
      await withLock(storage, () => {
        runs++;
        migrate(storage);
        if (runs === 1) saveMap(storage, { ...realMaps[0], name: 'Editado logo a seguir' });
      });
    };
    await Promise.all([tab(), tab(), tab()]);
    expect(runs).toBe(3);
    expect(loadMaps(storage).maps.map(m => m.name)[0]).toBe('Editado logo a seguir');
    expect(Object.keys(storage.dump()).filter(k => k.includes('lock'))).toEqual([]);
  });

  it('uma página que morreu com o lock não bloqueia as outras', async () => {
    vi.stubGlobal('navigator', {});
    const storage = new FakeStorage({ [LEGACY]: real, 'mind_flow:lock': JSON.stringify({ id: 'morto', at: Date.now() - 60_000 }) });
    await withLock(storage, () => migrate(storage));
    expect(loadMaps(storage).maps).toHaveLength(3);
  });

  it('mesmo sem lock nenhum, repetir a migração não substitui o que já foi editado', () => {
    const storage = migrated();
    saveMap(storage, { ...realMaps[0], name: 'Editado' });
    storage.removeItem('mind_flow:migration');
    migrate(storage);
    expect(loadMaps(storage).maps[0].name).toBe('Editado');
  });
});
