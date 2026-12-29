import { useEffect, useRef, useState } from 'react';
import { MindMap, MindMapNode } from '../types';
import { createDefaultMindMap } from '../utils/defaultData';
import { autoLayoutMindMap, editTopic, getDescendants, insertTopic } from '../utils/layout';
import { childColors, paintTopic } from '../utils/paint';
import { parseMap } from '../utils/parseMap';
import {
  addBackup,
  Damage,
  deleteMap as deleteStoredMap,
  DeletedMap,
  eraseDeleted,
  KEY_PREFIX,
  listBackups,
  listDeleted,
  loadMaps,
  NoSpaceError,
  openStorage,
  Original,
  readRecord,
  restoreMap as restoreStoredMap,
  saveLast,
  saveMap,
} from '../utils/mapStore';
import {
  describeBlockedStorage,
  DELETED_ID,
  describeDamage,
  describeDeleted,
  describeDeleteError,
  describeImport,
  describeLegacyChanges,
  describeNewerMaps,
  describeNoSpaceForChanges,
  describeReadOnly,
  describeRestored,
} from '../utils/messages';
import { hasLegacyChanges, importLegacyChanges, isMigrated, LEGACY_KEY, migrate, withLock } from '../utils/migration';
import { MapContent, useHistory } from './useHistory';
import type { Notice } from './useNotices';
import { useSaving } from './useSaving';

/** An old version writes on every step of a drag: wait until it has been quiet for this long */
const LEGACY_QUIET_MS = 2000;
/** Map open in this tab, in `sessionStorage`, and one that could not be drawn. See ErrorBoundary */
export const TAB_MAP_KEY = `${KEY_PREFIX}tab`;
export const AVOID_MAP_KEY = `${KEY_PREFIX}avoid`;

/** What is needed to undo the deletion of a map */
interface Deletion {
  map: MindMap;
  index: number;
  wasActive: boolean;
  /** The other maps, as they were right after it */
  remaining: MindMap[];
}

/** A map with a topic that was not confirmed yet */
interface Draft {
  mapId: string;
  nodeId: string;
  nodes: MindMapNode[];
}

interface Place {
  x: number;
  y: number;
}
/** Where each topic of a branch is seen when a drag starts, and where it is in the map */
export type TopicPositions = Map<string, { seen: Place; final: Place }>;

interface MapsOptions {
  notices: Notice[];
  notify: (notice: Omit<Notice, 'id'> & { id?: string }) => void;
  dismiss: (id: string) => void;
}

/** The user's maps: loading, saving, undo/redo and every change to their content. */
export function useMaps({ notices, notify, dismiss }: MapsOptions) {
  const [maps, setMaps] = useState<MindMap[]>([]);
  const [activeMapId, setActiveMapId] = useState<string>('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'noSpace'>('loading');
  const [failure, setFailure] = useState<unknown>(null);
  const [originals, setOriginals] = useState<Original[]>([]);
  const [deletedMaps, setDeletedMaps] = useState<DeletedMap[]>([]);
  const [lastDeletion, setLastDeletion] = useState<Deletion | null>(null);
  const [{ storage, isPersistent }] = useState(() => openStorage());
  const [tabStorage] = useState(() => openStorage('sessionStorage').storage);
  // The refs are ahead of the state: several changes may come before the next render
  const activeMapIdRef = useRef(activeMapId);
  const mapsRef = useRef(maps);
  const readOnlyRef = useRef(new Set<string>());
  /** Originals that did not fit in a backup and are still in their place */
  const unkeptRef = useRef<Original[]>([]);
  const hasStartedRef = useRef(false);
  const history = useHistory();
  const { saveState, unsaved, saveSoon, flush } = useSaving({ storage, getMaps: () => mapsRef.current, notify, dismiss });

  if (failure) throw failure; // for the ErrorBoundary

  // Active Map helper
  const savedMap = maps.find(m => m.id === activeMapId) || maps[0];
  /**
   * The map with a topic that is still being written for the first time. Until it is confirmed
   * it only exists here: it is not stored, and undo knows nothing about it.
   */
  const [draft, setDraftState] = useState<Draft | null>(null);
  const draftRef = useRef(draft);
  const setDraft = (next: Draft | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  const activeMap = draft && draft.mapId === savedMap?.id ? { ...savedMap, nodes: draft.nodes } : savedMap;

  const replaceMaps = (next: MindMap[]) => {
    mapsRef.current = next;
    setMaps(next);
  };

  const refreshOriginals = () => setOriginals([...unkeptRef.current, ...listBackups(storage)]);

  const openMap = (id: string) => {
    flush();
    activeMapIdRef.current = id;
    setActiveMapId(id);
    try {
      tabStorage.setItem(TAB_MAP_KEY, id);
      saveLast(storage, id);
    } catch {
      // Only the choice of the map to open next time is lost
    }
  };

  const reportDamage = (damaged: Damage[]) => {
    unkeptRef.current.push(...damaged.filter(d => !d.createdAt));
    describeDamage(damaged).forEach(notify);
    refreshOriginals();
  };

  const start = async () => {
    const damaged: Damage[] = [];
    if (!isMigrated(storage)) {
      try {
        damaged.push(...(await withLock(storage, () => migrate(storage))));
      } catch (e) {
        if (!(e instanceof NoSpaceError)) throw e;
        setStatus('noSpace');
        return;
      }
    }

    const loaded = loadMaps(storage);
    damaged.push(...loaded.damaged);
    readOnlyRef.current = loaded.readOnly;

    const avoidId = tabStorage.getItem(AVOID_MAP_KEY);
    tabStorage.removeItem(AVOID_MAP_KEY);
    if (!loaded.maps.some(m => m.id !== avoidId)) {
      const example = createDefaultMindMap();
      if (readRecord(storage, example.id)) example.id = `map-${Date.now()}`;
      loaded.maps.unshift(example);
      unsaved.add(example.id); // saved with the first change
    }
    const candidates = [tabStorage.getItem(TAB_MAP_KEY), loaded.lastId, ...loaded.maps.map(m => m.id)];
    const firstId = candidates.find(id => id !== avoidId && loaded.maps.some(m => m.id === id))!;

    replaceMaps(loaded.maps);
    refreshDeleted();
    openMap(firstId);
    if (!isPersistent) notify(describeBlockedStorage());
    if (loaded.newer > 0) notify(describeNewerMaps(loaded.newer));
    reportDamage(damaged);
    setStatus('ready');
  };

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    start().catch(setFailure);
  }, []);

  // What an old version of the app, open in another tab, goes on writing
  useEffect(() => {
    if (status !== 'ready' || !isPersistent) return;

    const importChanges = async () => {
      if (!hasLegacyChanges(storage)) return;
      flush(); // it looks at the stored maps to know which ones were edited
      try {
        const changes = await withLock(storage, () => importLegacyChanges(storage));
        if (changes.maps.length > 0) {
          const next = mapsRef.current.map(m => changes.maps.find(c => c.id === m.id) ?? m);
          next.push(...changes.maps.filter(c => !next.includes(c)));
          replaceMaps(next);
          changes.maps.forEach(m => history.forget(m.id));
          notify(describeLegacyChanges(changes.maps));
        }
        reportDamage(changes.damaged);
      } catch (e) {
        if (!(e instanceof NoSpaceError)) throw e;
        notify(describeNoSpaceForChanges());
      }
    };

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => importChanges().catch(setFailure), LEGACY_QUIET_MS);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LEGACY_KEY) schedule();
    };
    schedule();
    window.addEventListener('storage', handleStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('storage', handleStorage);
    };
  }, [status]);

  const saveChanges = (prev: MindMap[], next: MindMap[]) =>
    saveSoon(next.filter(m => !prev.includes(m)).map(m => m.id));

  /** A map whose original could not be kept cannot be changed: saving it would destroy it. */
  const canEdit = (mapId: string) => {
    if (!readOnlyRef.current.has(mapId)) return true;
    notify(describeReadOnly());
    return false;
  };

  /** Every change to the maps. `interaction` joins the steps of a drag or a slider: see useHistory. */
  const updateMapsState = (updater: (prev: MindMap[]) => MindMap[], interaction?: string) => {
    const prev = mapsRef.current;
    const updated = updater(prev).map(m => {
      const old = prev.find(p => p.id === m.id);
      if (!old || old === m) return m;
      if (!canEdit(m.id)) return old;
      if (old.nodes !== m.nodes || old.lineType !== m.lineType) history.record(m.id, old, m, interaction);
      return m;
    });
    replaceMaps(updated);
    saveChanges(prev, updated);
  };

  /** While its notice is open and nothing else changed, undo is for the map that was just deleted. */
  const canUndoDelete = () =>
    lastDeletion?.remaining === mapsRef.current && notices.some(n => n.id === DELETED_ID);

  /** Undo or redo in the open map. Returns false when there is nothing to do. */
  const moveInHistory = (by: 1 | -1) => {
    if (by === -1 && canUndoDelete()) {
      undoDelete(lastDeletion!);
      return true;
    }
    const mapId = activeMapIdRef.current;
    const content = history.move(mapId, by);
    if (!content) return false;
    replaceContent(mapId, content);
    return true;
  };

  /** Puts back something that came from the history, which already knows about it. */
  const replaceContent = (mapId: string, content: MapContent) => {
    const prev = mapsRef.current;
    const next = prev.map(m => (m.id === mapId ? { ...m, ...content, updatedAt: new Date().toISOString() } : m));
    replaceMaps(next);
    saveChanges(prev, next);
  };

  /** Gives a topic the text it had before what is being written now, without a step to undo. */
  const restoreText = (nodeId: string) => {
    const mapId = activeMapIdRef.current;
    const content = history.abandon(mapId, `${nodeId}:text`);
    if (content) replaceContent(mapId, content);
    return content !== null;
  };

  // Create a new empty mind map
  const createMap = (name = 'Novo Mapa Mental') => {
    const id = `map-${Date.now()}`;
    const newMap: MindMap = {
      id,
      name,
      nodes: [
        {
          id: `node-${Date.now()}-root`,
          text: 'Tópico Central 🧠',
          x: 0,
          y: 0,
          parentId: null,
          color: '#8B5CF6',
          textColor: '#FFFFFF',
          borderColor: '#7C3AED',
          shape: 'pill',
          fontSize: 18,
          isBold: true,
          isItalic: false,
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      themeColor: '#8B5CF6',
      gridType: 'dots',
      lineType: 'curved'
    };

    updateMapsState(prev => [newMap, ...prev]);
    openMap(id);
    return newMap;
  };

  // Duplicate map
  const duplicateMap = (mapId: string) => {
    const target = maps.find(m => m.id === mapId);
    if (!target) return false;

    const newId = `map-copy-${Date.now()}`;
    const duplicate: MindMap = {
      ...target,
      id: newId,
      name: `${target.name} (Cópia)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nodes: target.nodes.map(node => ({ ...node })),
    };

    updateMapsState(prev => [duplicate, ...prev]);
    openMap(newId);
    return true;
  };

  const refreshDeleted = () => setDeletedMaps(listDeleted(storage));

  /** Puts a map that was just deleted back in its place, with its undo history. */
  const undoDelete = ({ map, index, wasActive }: Deletion) => {
    dismiss(DELETED_ID);
    setLastDeletion(null);
    if (mapsRef.current.some(m => m.id === map.id)) return;
    restoreStoredMap(storage, map.id);
    const next = [...mapsRef.current];
    next.splice(index, 0, map);
    replaceMaps(next);
    saveSoon([map.id]); // changes that did not fit before are only here
    flush();
    refreshDeleted();
    if (wasActive) openMap(map.id);
  };

  /** Moves a map to «Eliminados». Returns true when it was the open one. */
  const deleteMap = (mapId: string) => {
    const prev = mapsRef.current;
    const index = prev.findIndex(m => m.id === mapId);
    if (index < 0 || prev.length <= 1) return false;

    const map = prev[index];
    try {
      if (unsaved.has(mapId)) saveMap(storage, map); // what is kept is its last version
    } catch {
      // The version that was already stored is kept instead
    }
    try {
      deleteStoredMap(storage, mapId);
    } catch {
      notify(describeDeleteError(map.name));
      return false;
    }
    unsaved.delete(mapId);

    const remaining = prev.filter(m => m !== map);
    replaceMaps(remaining);
    saveSoon([]); // the index
    flush();
    refreshDeleted();

    const wasActive = activeMapIdRef.current === mapId;
    const deletion = { map, index, wasActive, remaining };
    setLastDeletion(deletion);
    notify(describeDeleted(map.name, !!readRecord(storage, mapId)?.deletedAt, () => undoDelete(deletion)));
    if (wasActive) openMap(remaining[0].id);
    return wasActive;
  };

  /** Brings a map back from «Eliminados», to the start of the list. */
  const restoreMap = (mapId: string) => {
    restoreStoredMap(storage, mapId);
    // It may be damaged, or have been erased or recovered in another tab
    const { maps: [map], damaged, readOnly } = loadMaps(storage, mapId);
    reportDamage(damaged);
    readOnly.forEach(id => readOnlyRef.current.add(id));
    if (map && !mapsRef.current.some(m => m.id === mapId)) {
      replaceMaps([map, ...mapsRef.current]);
      saveSoon([]);
      flush();
      notify(describeRestored(map.name));
    }
    if (lastDeletion?.map.id === mapId) dismiss(DELETED_ID);
    refreshDeleted();
  };

  /** Erases maps of «Eliminados» for good. The interface has already asked for a confirmation. */
  const eraseMaps = (mapIds: string[]) => {
    mapIds.forEach(id => {
      eraseDeleted(storage, id);
      history.forget(id);
    });
    if (lastDeletion && mapIds.includes(lastDeletion.map.id)) dismiss(DELETED_ID);
    refreshDeleted();
  };

  // Rename current active map
  const renameActiveMap = (newName: string) => {
    if (!newName.trim()) return;
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? { ...m, name: newName, updatedAt: new Date().toISOString() } : m)
    );
  };

  /**
   * Moves a topic, in a drag, by a distance from where it started. Its branch goes along, unless
   * `isAlone`: then it goes back to where it was at the start.
   */
  const moveTopic = (nodeId: string, start: TopicPositions, dx: number, dy: number, isAlone: boolean) => {
    const from = start.get(nodeId)?.seen;
    if (!from) return;
    // The same distance for all of the branch, so that nothing changes inside it
    const [stepX, stepY] = [Math.round(from.x + dx) - Math.round(from.x), Math.round(from.y + dy) - Math.round(from.y)];
    updateMapsState(prev =>
      prev.map(m => m.id === activeMapId ? {
        ...m,
        updatedAt: new Date().toISOString(),
        nodes: m.nodes.map(n => {
          const place = start.get(n.id);
          if (!place) return n;
          const { seen, final } = place;
          if (isAlone && n.id !== nodeId) return { ...n, x: final.x, y: final.y };
          // Caught on its way, a topic is not in a whole number of pixels
          const [x, y] = [seen.x === final.x ? seen.x : Math.round(seen.x), seen.y === final.y ? seen.y : Math.round(seen.y)];
          return { ...n, x: x + stepX, y: y + stepY };
        })
      } : m),
      `drag:${nodeId}`
    );
  };

  const updateNodeProperties = (nodeId: string, updatedProps: Partial<MindMapNode>) => {
    const node = activeMap?.nodes.find(n => n.id === nodeId);
    const keys = Object.keys(updatedProps) as (keyof MindMapNode)[];
    if (!node || keys.every(key => node[key] === updatedProps[key])) return;

    const draft = draftRef.current;
    if (draft?.nodeId === nodeId) {
      setDraft({ ...draft, nodes: editTopic(draft.nodes, nodeId, updatedProps) });
      return;
    }

    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? {
        ...m,
        updatedAt: new Date().toISOString(),
        nodes: editTopic(m.nodes, nodeId, updatedProps)
      } : m),
      `${nodeId}:${keys}`
    );
  };

  /** Colour of a topic and, if asked, of everything that hangs from it, as a single step. */
  const paintNode = (nodeId: string, color: string, withBranch: boolean) => {
    updateMapsState(
      prev =>
        prev.map(m =>
          m.id === activeMapId
            ? { ...m, updatedAt: new Date().toISOString(), nodes: paintTopic(m.nodes, nodeId, color, withBranch) }
            : m
        ),
      `${nodeId}:paint`
    );
  };

  // Starts a new topic. Returns it, or null if the parent is gone. See `confirmNewNode`
  const addChildNode = (parentId: string) => {
    const mapId = activeMapIdRef.current;
    const currentMap = mapsRef.current.find(m => m.id === mapId);
    if (!currentMap) return null;

    const parentNode = currentMap.nodes.find(n => n.id === parentId);
    if (!parentNode || !canEdit(mapId)) return null;

    const newChild: MindMapNode = {
      id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: 'Novo Tópico',
      x: 0, // insertTopic finds the place
      y: 0,
      parentId,
      ...childColors(parentNode, currentMap.nodes.filter(n => n.parentId === parentId).length),
      shape: 'rounded',
      fontSize: 13,
      isBold: false,
      isItalic: false,
      lineWidth: 2,
    };

    const nodes = insertTopic(currentMap.nodes, newChild);
    setDraft({ mapId, nodeId: newChild.id, nodes });
    return nodes.find(n => n.id === newChild.id)!;
  };

  /** Keeps the new topic as a single step. Returns false when it has no text to be kept. */
  const confirmNewNode = () => {
    const draft = draftRef.current;
    if (!draft) return true;
    if (!draft.nodes.find(n => n.id === draft.nodeId)?.text.trim()) return false;
    setDraft(null);
    updateMapsState(prev =>
      prev.map(m => (m.id === draft.mapId ? { ...m, updatedAt: new Date().toISOString(), nodes: draft.nodes } : m))
    );
    return true;
  };

  /** The map goes back to exactly what it was: it never changed. */
  const cancelNewNode = () => setDraft(null);

  // Delete node and its branches. Returns the removed ids, or null if nothing was deleted
  const deleteNode = (nodeId: string) => {
    const mapId = activeMapIdRef.current;
    const currentMap = mapsRef.current.find(m => m.id === mapId);
    if (!currentMap) return null;

    const nodeToDelete = currentMap.nodes.find(n => n.id === nodeId);
    if (!nodeToDelete || nodeToDelete.parentId === null || !canEdit(mapId)) return null; // cannot delete root

    const idsToRemove = getDescendants(currentMap.nodes, nodeId).add(nodeId);

    updateMapsState(prev =>
      prev.map(m =>
        m.id === mapId
          ? {
              ...m,
              updatedAt: new Date().toISOString(),
              nodes: m.nodes.filter(n => !idsToRemove.has(n.id)),
            }
          : m
      )
    );

    return idsToRemove;
  };

  // Organizes current mind map
  const organizeActiveMap = () => {
    if (!activeMap) return null;
    const organizedNodes = autoLayoutMindMap(activeMap.nodes);
    
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? {
        ...m,
        updatedAt: new Date().toISOString(),
        nodes: organizedNodes
      } : m)
    );

    return organizedNodes;
  };

  // Add a map read from a backup file, as a new one. Nothing changes if it is not a map
  const importMap = (data: unknown) => {
    const parsed = parseMap(data);
    if (!parsed.ok) {
      notify(describeImport(parsed));
      return false;
    }

    const { map, problems } = parsed;
    let original: Original | undefined;
    if (problems.length > 0) {
      original = { name: map.name, problems, raw: JSON.stringify(data) };
      try {
        addBackup(storage, { ...original, source: 'import' });
        refreshOriginals();
      } catch {
        original = undefined; // The user still has the file
      }
    }
    const importedMap = { ...map, id: `map-imported-${Date.now()}`, updatedAt: new Date().toISOString() };
    updateMapsState(prev => [importedMap, ...prev]);
    openMap(importedMap.id);
    notify(describeImport(parsed, original));
    return true;
  };

  // Theme Line toggler
  const setLineType = (type: MindMap['lineType']) => {
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? { ...m, lineType: type } : m)
    );
  };

  return {
    maps,
    activeMap,
    activeMapId,
    status,
    isPersistent,
    saveState,
    originals,
    canUndo: canUndoDelete() || history.canMove(activeMapId, -1),
    canRedo: history.canMove(activeMapId, 1),
    undo: () => moveInHistory(-1),
    redo: () => moveInHistory(1),
    endInteraction: history.endInteraction,
    selectMap: openMap,
    createMap,
    duplicateMap,
    deleteMap,
    deletedMaps,
    restoreMap,
    eraseMaps,
    renameActiveMap,
    importMap,
    moveTopic,
    updateNodeProperties,
    paintNode,
    addChildNode,
    newNodeId: draft?.nodeId ?? null,
    confirmNewNode,
    cancelNewNode,
    restoreText,
    deleteNode,
    organizeActiveMap,
    setLineType,
  };
}
