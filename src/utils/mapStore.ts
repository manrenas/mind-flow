import { MindMap } from '../types';
import { parseMap } from './parseMap';

/**
 * Where the maps live. Each one has its own record, and those records are what counts: the
 * index only keeps their order, and is rebuilt from them when it is wrong or missing.
 *
 *   mind_flow:map:<id>       { version, rev, base, map }, or { version, rev, deletedAt, map }
 *   mind_flow:index          { version, maps: [{ id, name, updatedAt }] }
 *   mind_flow:last           { version, id }
 *   mind_flow:backup:<hash>  { version, name, createdAt, source, problems, raw }
 */
export const STORAGE_VERSION = 2;
export const KEY_PREFIX = 'mind_flow:';
const MAP_KEY = `${KEY_PREFIX}map:`;
const BACKUP_KEY = `${KEY_PREFIX}backup:`;
const INDEX_KEY = `${KEY_PREFIX}index`;
const LAST_KEY = `${KEY_PREFIX}last`;

/** `rev` and `base` always have this length. See `deleteMap`. */
const REV_LENGTH = 16;
const NO_BASE = '0'.repeat(REV_LENGTH);

export interface MapRecord {
  version: number;
  rev: string;
  base?: string;
  deletedAt?: number;
  map: MindMap;
}

/** The text of a map that had to be repaired or could not be opened */
export interface Original {
  name: string;
  problems: string[];
  raw: string;
  /** Missing when there was no space for a copy, and the original is still in its place */
  createdAt?: string;
}

export interface Damage extends Original {
  kind: 'repaired' | 'rejected';
}

export class NoSpaceError extends Error {
  constructor() {
    super('Não há espaço no armazenamento do navegador.');
  }
}

export class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  clear() {
    this.items.clear();
  }
}

/** The browser's storage or, if it is blocked, one in memory that is lost with the page. */
export function openStorage(kind: 'localStorage' | 'sessionStorage' = 'localStorage'): { storage: Storage; isPersistent: boolean } {
  try {
    const storage = window[kind];
    const probe = `${KEY_PREFIX}probe`;
    try {
      storage.setItem(probe, '1');
      storage.removeItem(probe);
    } catch (e) {
      // Full is not the same as blocked: what is in there can still be read
      if (storage.length === 0) throw e;
    }
    return { storage, isPersistent: true };
  } catch {
    return { storage: new MemoryStorage(), isPersistent: false };
  }
}

/** Signature of a text (cyrb53). `crypto.subtle` does not exist outside https. */
export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}

export const newRev = () =>
  (Date.now().toString(36) + Math.random().toString(36).slice(2)).padEnd(REV_LENGTH, '0').slice(0, REV_LENGTH);

export function readJSON(storage: Storage, key: string): any {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function write(storage: Storage, key: string, value: string) {
  if (storage.getItem(key) === value) return;
  try {
    storage.setItem(key, value);
  } catch {
    throw new NoSpaceError();
  }
}

const keysWith = (storage: Storage, prefix: string) =>
  Array.from({ length: storage.length }, (_, i) => storage.key(i)!).filter(key => key.startsWith(prefix));

export const listMapIds = (storage: Storage) => keysWith(storage, MAP_KEY).map(key => key.slice(MAP_KEY.length));

export const readRecord = (storage: Storage, id: string): MapRecord | null => readJSON(storage, MAP_KEY + id);

export const removeRecord = (storage: Storage, id: string) => storage.removeItem(MAP_KEY + id);

/** Writes a map. Doing it to a deleted map brings it back. A `copyRev` is for copies of old data. */
export function saveMap(storage: Storage, map: MindMap, copyRev?: string) {
  const rev = copyRev ?? newRev();
  const base = (!copyRev && readRecord(storage, map.id)?.rev) || NO_BASE;
  write(storage, MAP_KEY + map.id, JSON.stringify({ version: STORAGE_VERSION, rev, base, map }));
}

/**
 * Marks a map as deleted, in its own record: `deletedAt` takes exactly the space of `base`, so
 * this works even when the storage is full, and there is no moment in which the map is lost.
 */
export function deleteMap(storage: Storage, id: string) {
  const record = readRecord(storage, id);
  if (!record || record.deletedAt) return;
  write(
    storage,
    MAP_KEY + id,
    JSON.stringify({ version: STORAGE_VERSION, rev: newRev(), deletedAt: Date.now(), map: record.map })
  );
}

/** Brings a deleted map back. `base` takes the place of `deletedAt`, so this never needs space either. */
export function restoreMap(storage: Storage, id: string) {
  const record = readRecord(storage, id);
  if (!record?.deletedAt) return;
  write(storage, MAP_KEY + id, JSON.stringify({ version: STORAGE_VERSION, rev: newRev(), base: record.rev, map: record.map }));
}

/** Erases a deleted map for good. Not if it was recovered in the meantime, in another tab. */
export function eraseDeleted(storage: Storage, id: string) {
  const record = readRecord(storage, id);
  if (record?.deletedAt && record.version <= STORAGE_VERSION) removeRecord(storage, id);
}

export interface DeletedMap {
  id: string;
  name: string;
  deletedAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_KEPT = 30;

/** How many days a deleted map can still be recovered. Zero or less: its time has passed. */
export const daysLeft = (deletedAt: number) =>
  Math.min(DAYS_KEPT, Math.ceil(DAYS_KEPT - (Date.now() - deletedAt) / DAY_MS));

/** The maps that can still be recovered, the last deleted first. Those with more than 30 days are erased. */
export function listDeleted(storage: Storage): DeletedMap[] {
  const deleted: DeletedMap[] = [];
  listMapIds(storage).forEach(id => {
    const record = readRecord(storage, id);
    if (typeof record?.deletedAt !== 'number' || record.version > STORAGE_VERSION) return;
    if (daysLeft(record.deletedAt) <= 0) eraseDeleted(storage, id);
    else deleted.push({ id, name: String(record.map?.name || 'Mapa sem nome'), deletedAt: record.deletedAt });
  });
  return deleted.sort((a, b) => b.deletedAt - a.deletedAt);
}

export function saveIndex(storage: Storage, maps: MindMap[]) {
  const entries = maps.map(({ id, name, updatedAt }) => ({ id, name, updatedAt }));
  write(storage, INDEX_KEY, JSON.stringify({ version: STORAGE_VERSION, maps: entries }));
}

export function saveLast(storage: Storage, id: string) {
  write(storage, LAST_KEY, JSON.stringify({ version: STORAGE_VERSION, id }));
}

export const readLast = (storage: Storage): string | null => readJSON(storage, LAST_KEY)?.id ?? null;

/** Keeps an original. The key comes from its text, so the same one is never kept twice. */
export function addBackup(
  storage: Storage,
  { name, source, problems, raw }: { name: string; source: string; problems: string[]; raw: string }
): string {
  const base = BACKUP_KEY + hashText(raw);
  let key = base;
  for (let n = 2; storage.getItem(key) !== null; n++) {
    if (readJSON(storage, key)?.raw === raw) return key;
    key = `${base}-${n}`;
  }
  const createdAt = new Date().toISOString();
  write(storage, key, JSON.stringify({ version: STORAGE_VERSION, name, createdAt, source, problems, raw }));
  return key;
}

/** The originals that were kept, the most recent first */
export function listBackups(storage: Storage): (Original & { key: string; createdAt: string })[] {
  return keysWith(storage, BACKUP_KEY)
    .map(key => ({ ...readJSON(storage, key), key }))
    .filter(backup => typeof backup.raw === 'string')
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export interface LoadedMaps {
  maps: MindMap[];
  lastId: string | null;
  damaged: Damage[];
  /** Maps that cannot be saved without destroying an original that has no copy */
  readOnly: Set<string>;
  /** How many were written by a newer version of the app, and were left alone */
  newer: number;
}

/** Reads all the maps, or only one. One that is damaged never stops the others from opening. */
export function loadMaps(storage: Storage, onlyId?: string): LoadedMaps {
  const result: LoadedMaps = { maps: [], lastId: readLast(storage), damaged: [], readOnly: new Set(), newer: 0 };
  const index = readJSON(storage, INDEX_KEY)?.maps;
  const entries: { id: string; name?: string }[] = Array.isArray(index) ? index.filter(e => typeof e?.id === 'string') : [];
  const names = new Map(entries.map(e => [e.id, e.name]));

  new Set(onlyId ? [onlyId] : [...names.keys(), ...listMapIds(storage)]).forEach(id => {
    const text = storage.getItem(MAP_KEY + id);
    if (text === null) return;
    const record = readRecord(storage, id);
    if (typeof record?.version === 'number' && record.version > STORAGE_VERSION) {
      result.newer++;
      return;
    }
    if (record?.deletedAt) return;

    const parsed = parseMap(record?.map);
    if (parsed.ok && parsed.problems.length === 0) {
      result.maps.push(parsed.map.id === id ? parsed.map : { ...parsed.map, id });
      return;
    }

    const original = {
      name: parsed.ok ? parsed.map.name : String((record?.map as any)?.name ?? names.get(id) ?? 'Mapa sem nome'),
      problems: parsed.ok ? parsed.problems : [parsed.error],
      raw: record?.map ? JSON.stringify(record.map) : text,
    };
    let isKept = true;
    try {
      addBackup(storage, { ...original, source: MAP_KEY + id });
    } catch {
      isKept = false;
    }
    result.damaged.push({
      ...original,
      kind: parsed.ok ? 'repaired' : 'rejected',
      createdAt: isKept ? new Date().toISOString() : undefined,
    });

    if (parsed.ok) {
      const map = { ...parsed.map, id };
      result.maps.push(map);
      if (!isKept) result.readOnly.add(id);
      else {
        try {
          saveMap(storage, map);
        } catch {
          // The damaged one stays there and is repaired again next time
        }
      }
    } else if (isKept) {
      removeRecord(storage, id);
    }
  });
  return result;
}
