import { MindMap } from '../types';
import {
  addBackup,
  Damage,
  hashText,
  KEY_PREFIX,
  listMapIds,
  newRev,
  NoSpaceError,
  readJSON,
  readRecord,
  removeRecord,
  saveIndex,
  saveMap,
  STORAGE_VERSION,
  write,
} from './mapStore';
import { parseMap } from './parseMap';

/** All the maps in one list: how the app kept them until version 1. It is only read, never written. */
export const LEGACY_KEY = 'mind_flow_maps';
/** { version, doneAt, legacyHash, maps: { id: hash } }: written once everything else is in place */
const MIGRATION_KEY = `${KEY_PREFIX}migration`;
const LOCK_KEY = `${KEY_PREFIX}lock`;

/**
 * The version of a record that nobody has edited since it was copied from the old data. It
 * depends only on the content, so migrating twice writes exactly the same.
 */
const COPY_REV = 'migr-';
const isUntouchedCopy = (storage: Storage, id: string) =>
  String(readRecord(storage, id)?.rev).startsWith(COPY_REV);

interface LegacyMap {
  id: string;
  hash: string;
  data: any;
}

/** Reads the old list and gives every map its own id. The first one with an id keeps it. */
function readLegacy(text: string | null): LegacyMap[] | null {
  if (text === null) return [];
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;

  const toId = (data: any) => (['string', 'number'].includes(typeof data?.id) && data.id !== '' ? String(data.id) : null);
  const reserved = new Set(list.map(toId));
  const used = new Set<string>();
  return list.map(data => {
    const hash = hashText(JSON.stringify(data));
    const base = toId(data) ?? `mapa-${hash}`;
    let id = base;
    for (let n = 2; used.has(id) || (id !== toId(data) && reserved.has(id)); n++) id = `${base}-${n}`;
    used.add(id);
    return { id, hash, data };
  });
}

/** Keeps the original of a map, if it was damaged, and returns the map ready to be written. */
function convert(storage: Storage, { id, data }: LegacyMap, damaged: Damage[]): MindMap | null {
  const parsed = parseMap(data);
  const problems = parsed.ok ? parsed.problems : [parsed.error];
  if (problems.length > 0) {
    const name = parsed.ok ? parsed.map.name : typeof data?.name === 'string' ? data.name : 'Mapa sem nome';
    const original = { name, problems, raw: JSON.stringify(data) };
    addBackup(storage, { ...original, source: LEGACY_KEY });
    damaged.push({ ...original, kind: parsed.ok ? 'repaired' : 'rejected', createdAt: new Date().toISOString() });
  }
  if (!parsed.ok) return null;
  return parsed.map.id === id ? parsed.map : { ...parsed.map, id };
}

function keepUnreadable(storage: Storage, raw: string): Damage {
  const original = { name: 'Mapas da versão antiga', problems: ['Os dados não se conseguem ler.'], raw };
  addBackup(storage, { ...original, source: LEGACY_KEY });
  return { ...original, kind: 'rejected', createdAt: new Date().toISOString() };
}

export const isMigrated = (storage: Storage) => storage.getItem(MIGRATION_KEY) !== null;

function saveMark(storage: Storage, legacy: string | null, maps: Record<string, string>) {
  const mark = { version: STORAGE_VERSION, doneAt: new Date().toISOString(), legacyHash: hashText(legacy ?? ''), maps };
  write(storage, MIGRATION_KEY, JSON.stringify(mark));
}

/**
 * Copies the old maps to one record each, once. If it stops halfway there is no mark, and the
 * next time starts again from the old data. With no space it throws, leaving things as they were.
 */
export function migrate(storage: Storage): Damage[] {
  if (isMigrated(storage)) return [];

  const legacy = storage.getItem(LEGACY_KEY);
  const existing = new Set(Array.from({ length: storage.length }, (_, i) => storage.key(i)!));
  const damaged: Damage[] = [];
  try {
    const entries = readLegacy(legacy);
    if (entries === null) damaged.push(keepUnreadable(storage, legacy!));

    // Left by an attempt that stopped halfway
    const ids = new Set(entries?.map(e => e.id));
    listMapIds(storage)
      .filter(id => !ids.has(id) && isUntouchedCopy(storage, id))
      .forEach(id => removeRecord(storage, id));

    const maps: MindMap[] = [];
    entries?.forEach(entry => {
      const map = convert(storage, entry, damaged);
      if (!map) return;
      maps.push(map);
      // Another tab may have finished already, and the user be working there
      if (readRecord(storage, map.id) && !isUntouchedCopy(storage, map.id)) return;
      saveMap(storage, map, COPY_REV + entry.hash);
      if (JSON.stringify(readRecord(storage, map.id)?.map) !== JSON.stringify(map)) throw new NoSpaceError();
    });
    if (maps.length > 0) saveIndex(storage, maps);
    saveMark(storage, legacy, Object.fromEntries((entries ?? []).map(e => [e.id, e.hash])));
    return damaged;
  } catch (e) {
    Array.from({ length: storage.length }, (_, i) => storage.key(i)!)
      .filter(key => key.startsWith(KEY_PREFIX) && !existing.has(key))
      .forEach(key => storage.removeItem(key));
    throw e;
  }
}

/** Whether the old list is different from when it was last read. */
export function hasLegacyChanges(storage: Storage): boolean {
  const legacy = storage.getItem(LEGACY_KEY);
  return isMigrated(storage) && legacy !== null && hashText(legacy) !== readJSON(storage, MIGRATION_KEY)?.legacyHash;
}

/** A free id for the copy of a map, or the one of its last copy if it was never edited */
function getCopyId(storage: Storage, id: string, known: Record<string, string>) {
  for (let n = 1; ; n++) {
    const copyId = `${id}-anterior${n === 1 ? '' : `-${n}`}`;
    if (copyId in known) continue;
    if (!readRecord(storage, copyId) || isUntouchedCopy(storage, copyId)) return copyId;
  }
}

/**
 * An old version of the app, still open in some tab, goes on writing the old list. What changed
 * there since the last time comes in as a copy, one for each map, which is replaced by the next
 * change unless the user has edited or deleted it meanwhile.
 */
export function importLegacyChanges(storage: Storage): { maps: MindMap[]; damaged: Damage[] } {
  const result: { maps: MindMap[]; damaged: Damage[] } = { maps: [], damaged: [] };
  if (!hasLegacyChanges(storage)) return result;

  const legacy = storage.getItem(LEGACY_KEY)!;
  const known: Record<string, string> = { ...readJSON(storage, MIGRATION_KEY)?.maps };
  const seen = new Set(Object.values(known));
  const entries = readLegacy(legacy);
  if (entries === null) result.damaged.push(keepUnreadable(storage, legacy));

  entries?.forEach(entry => {
    if (!seen.has(entry.hash)) {
      const map = convert(storage, entry, result.damaged);
      if (map) {
        const copy = { ...map, id: getCopyId(storage, entry.id, known), name: `${map.name} (versão anterior)` };
        saveMap(storage, copy, COPY_REV + entry.hash);
        result.maps.push(copy);
      }
    }
  });
  entries?.forEach(entry => (known[entry.id] = entry.hash));
  saveMark(storage, legacy, known);
  return result;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Longer than a write takes to reach the other tabs */
const CLAIM_MS = 250;
/** A page that closed without letting go does not keep the others waiting longer than this */
const CLAIM_EXPIRES_MS = 5000;

/**
 * Runs a task in only one tab at a time. Web Locks only exist in https, so elsewhere each tab
 * writes its name, waits for the others to have seen it, and goes on if it is still there.
 * Even if that failed nothing would be lost: these tasks write the same content in every tab
 * and never replace a map that has been edited.
 */
export async function withLock<T>(storage: Storage, task: () => T): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request(`${KEY_PREFIX}storage`, async () => task());

  const id = newRev();
  const readHolder = (): { id: string; at: number } | null => readJSON(storage, LOCK_KEY);
  for (;;) {
    const holder = readHolder();
    if (holder && Math.abs(Date.now() - holder.at) < CLAIM_EXPIRES_MS) {
      await sleep(CLAIM_MS / 2);
      continue;
    }
    try {
      write(storage, LOCK_KEY, JSON.stringify({ id, at: Date.now() }));
    } catch {
      break; // No space even for this: the task will find out by itself
    }
    await sleep(CLAIM_MS);
    if (readHolder()?.id === id) break;
  }
  try {
    return task();
  } finally {
    if (readHolder()?.id === id) storage.removeItem(LOCK_KEY);
  }
}
