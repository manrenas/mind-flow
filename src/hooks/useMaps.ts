import { useEffect, useRef, useState } from 'react';
import { MindMap, MindMapNode } from '../types';
import { createDefaultMindMap, COLORS } from '../utils/defaultData';
import { autoLayoutMindMap, editTopic, insertTopic } from '../utils/layout';
import { parseMap } from '../utils/parseMap';
import {
  addBackup,
  Damage,
  deleteMap as deleteStoredMap,
  KEY_PREFIX,
  listBackups,
  loadMaps,
  NoSpaceError,
  openStorage,
  Original,
  readRecord,
  saveIndex,
  saveLast,
  saveMap,
} from '../utils/mapStore';
import {
  describeBlockedStorage,
  describeDamage,
  describeImport,
  describeLegacyChanges,
  describeNewerMaps,
  describeNoSpaceForChanges,
  describeReadOnly,
  describeSaveError,
} from '../utils/messages';
import { hasLegacyChanges, importLegacyChanges, isMigrated, LEGACY_KEY, migrate, withLock } from '../utils/migration';
import { HistorySnapshot, useHistory } from './useHistory';
import type { Notice } from './useNotices';

/** An old version writes on every step of a drag: wait until it has been quiet for this long */
const LEGACY_QUIET_MS = 2000;
/** Map open in this tab, in `sessionStorage`, and one that could not be drawn. See ErrorBoundary */
export const TAB_MAP_KEY = `${KEY_PREFIX}tab`;
export const AVOID_MAP_KEY = `${KEY_PREFIX}avoid`;

interface MapsOptions {
  notify: (notice: Omit<Notice, 'id'> & { id?: string }) => void;
  dismiss: (id: string) => void;
}

// Recursive Helper to collect all descendants of a node to delete them
function getDescendantIds(nodeId: string, nodeList: MindMapNode[]): string[] {
  const children = nodeList.filter(n => n.parentId === nodeId);
  const childIds = children.map(c => c.id);
  let allIds = [...childIds];
  childIds.forEach(id => {
    allIds = [...allIds, ...getDescendantIds(id, nodeList)];
  });
  return allIds;
}

/** The user's maps: loading, saving, undo/redo and every change to their content. */
export function useMaps({ notify, dismiss }: MapsOptions) {
  const [maps, setMaps] = useState<MindMap[]>([]);
  const [activeMapId, setActiveMapId] = useState<string>('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'noSpace'>('loading');
  const [failure, setFailure] = useState<unknown>(null);
  const [originals, setOriginals] = useState<Original[]>([]);
  const [{ storage, isPersistent }] = useState(() => openStorage());
  const [tabStorage] = useState(() => openStorage('sessionStorage').storage);
  // The refs are ahead of the state: several changes may come before the next render
  const activeMapIdRef = useRef(activeMapId);
  const mapsRef = useRef(maps);
  /** Maps with changes that are not in the storage */
  const unsavedRef = useRef(new Set<string>());
  const readOnlyRef = useRef(new Set<string>());
  /** Originals that did not fit in a backup and are still in their place */
  const unkeptRef = useRef<Original[]>([]);
  const hasStartedRef = useRef(false);
  const history = useHistory();

  if (failure) throw failure; // for the ErrorBoundary

  // Active Map helper
  const savedMap = maps.find(m => m.id === activeMapId) || maps[0];
  /**
   * The map with a topic that is still being written for the first time. Until it is confirmed
   * it only exists here: it is not stored, and undo knows nothing about it.
   */
  const [draft, setDraft] = useState<{ mapId: string; nodeId: string; nodes: MindMapNode[] } | null>(null);
  const activeMap = draft && draft.mapId === savedMap?.id ? { ...savedMap, nodes: draft.nodes } : savedMap;

  const replaceMaps = (next: MindMap[]) => {
    mapsRef.current = next;
    setMaps(next);
  };

  const refreshOriginals = () => setOriginals([...unkeptRef.current, ...listBackups(storage)]);

  const openMap = (id: string) => {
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
      unsavedRef.current.add(example.id); // saved with the first change
    }
    const candidates = [tabStorage.getItem(TAB_MAP_KEY), loaded.lastId, ...loaded.maps.map(m => m.id)];
    const firstId = candidates.find(id => id !== avoidId && loaded.maps.some(m => m.id === id))!;

    replaceMaps(loaded.maps);
    openMap(firstId);
    history.reset({ activeId: firstId, maps: loaded.maps });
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
      try {
        const changes = await withLock(storage, () => importLegacyChanges(storage));
        if (changes.maps.length > 0) {
          const next = mapsRef.current.map(m => changes.maps.find(c => c.id === m.id) ?? m);
          next.push(...changes.maps.filter(c => !next.includes(c)));
          replaceMaps(next);
          // An older snapshot does not have these maps: undoing to it would delete them
          history.reset({ activeId: activeMapIdRef.current, maps: next });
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

  /** Writes only what is different between two lists of maps, plus what failed before. */
  const persist = (prev: MindMap[], next: MindMap[]) => {
    const unsaved = unsavedRef.current;
    next.forEach(m => {
      if (!prev.includes(m)) unsaved.add(m.id);
    });
    const removed = prev.filter(m => !next.some(n => n.id === m.id));

    let hasFailed = false;
    const attempt = (action: () => void) => {
      try {
        action();
        return true;
      } catch (e) {
        console.error('Failed saving to localStorage', e);
        hasFailed = true;
        return false;
      }
    };
    removed.forEach(m => {
      try {
        // So that what is kept of a deleted map is its last version, if there is room for it
        if (unsaved.delete(m.id)) saveMap(storage, m);
      } catch {
        // The version that was already stored is kept instead
      }
      attempt(() => deleteStoredMap(storage, m.id));
    });
    next
      .filter(m => unsaved.has(m.id))
      .forEach(m => attempt(() => saveMap(storage, m)) && unsaved.delete(m.id));
    attempt(() => saveIndex(storage, next));

    if (hasFailed) notify(describeSaveError());
    else dismiss(describeSaveError().id);
  };

  const applySnapshot = (snapshot: HistorySnapshot | null) => {
    if (!snapshot) return false;
    const prev = mapsRef.current;
    replaceMaps(snapshot.maps);
    openMap(snapshot.activeId);
    persist(prev, snapshot.maps);
    return true;
  };

  // Both return false when there is nothing to undo or redo
  const undo = () => applySnapshot(history.undo());
  const redo = () => applySnapshot(history.redo());

  /** A map whose original could not be kept cannot be changed: saving it would destroy it. */
  const canEdit = (mapId: string) => {
    if (!readOnlyRef.current.has(mapId)) return true;
    notify(describeReadOnly());
    return false;
  };

  const updateMapsState = (updater: (prev: MindMap[]) => MindMap[], recordSnapshot = true) => {
    const prev = mapsRef.current;
    const updated = updater(prev).map(m => {
      const old = prev.find(p => p.id === m.id);
      return old && old !== m && !canEdit(m.id) ? old : m;
    });
    replaceMaps(updated);
    persist(prev, updated);
    if (recordSnapshot) history.record({ activeId: activeMapIdRef.current, maps: updated });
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

  // Delete map. Returns true when the deleted map was the active one
  const deleteMap = (mapId: string) => {
    if (maps.length <= 1) return false;

    const remaining = maps.filter(m => m.id !== mapId);
    updateMapsState(() => remaining);

    if (activeMapId !== mapId) return false;
    openMap(remaining[0].id);
    return true;
  };

  // Rename current active map
  const renameActiveMap = (newName: string) => {
    if (!newName.trim()) return;
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? { ...m, name: newName, updatedAt: new Date().toISOString() } : m),
      false // don't record minor title edits as independent history steps
    );
  };

  // Node editing & updating
  const updateNodePosition = (nodeId: string, x: number, y: number) => {
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? {
        ...m,
        updatedAt: new Date().toISOString(),
        nodes: m.nodes.map(n => n.id === nodeId ? { ...n, x: Math.round(x), y: Math.round(y) } : n)
      } : m),
      false // we'll capture history snapshots on drag start/end to avoid cluttering undo list
    );
  };

  const updateNodeProperties = (nodeId: string, updatedProps: Partial<MindMapNode>) => {
    updateMapsState(prev => 
      prev.map(m => m.id === activeMapId ? {
        ...m,
        updatedAt: new Date().toISOString(),
        nodes: editTopic(m.nodes, nodeId, updatedProps)
      } : m)
    );
  };

  // Starts a new topic. Returns it, or null if the parent is gone. See `confirmNewNode`
  const addChildNode = (parentId: string) => {
    const mapId = activeMapIdRef.current;
    const currentMap = mapsRef.current.find(m => m.id === mapId);
    if (!currentMap) return null;

    const parentNode = currentMap.nodes.find(n => n.id === parentId);
    if (!parentNode || !canEdit(mapId)) return null;

    const parentColorKey = Object.keys(COLORS).find(
      k => COLORS[k as keyof typeof COLORS].bg === parentNode.color
    );
    let childBg = '#EFF6FF';
    let childText = '#1E40AF';
    let childBorder = '#DBEAFE';

    if (parentColorKey) {
      const lightKey = `${parentColorKey}Light` as keyof typeof COLORS;
      if (COLORS[lightKey]) {
        childBg = COLORS[lightKey].bg;
        childText = COLORS[lightKey].text;
        childBorder = COLORS[lightKey].border;
      }
    }

    const newChild: MindMapNode = {
      id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: 'Novo Tópico',
      x: 0, // insertTopic finds the place
      y: 0,
      parentId,
      color: childBg,
      textColor: childText,
      borderColor: childBorder,
      shape: 'rounded',
      fontSize: 13,
      isBold: false,
      isItalic: false,
      lineColor: parentNode.color,
      lineWidth: 2,
    };

    const nodes = insertTopic(currentMap.nodes, newChild);
    setDraft({ mapId, nodeId: newChild.id, nodes });
    return nodes.find(n => n.id === newChild.id)!;
  };

  /** Keeps the new topic, with its text, as a single step. */
  const confirmNewNode = (text: string) => {
    if (!draft) return;
    const nodes = editTopic(draft.nodes, draft.nodeId, { text });
    updateMapsState(prev =>
      prev.map(m => (m.id === draft.mapId ? { ...m, updatedAt: new Date().toISOString(), nodes } : m))
    );
    setDraft(null);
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

    const descendants = getDescendantIds(nodeId, currentMap.nodes);
    const idsToRemove = new Set([nodeId, ...descendants]);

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
    originals,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo,
    redo,
    selectMap: openMap,
    createMap,
    duplicateMap,
    deleteMap,
    renameActiveMap,
    importMap,
    updateNodePosition,
    updateNodeProperties,
    addChildNode,
    newNodeId: draft?.nodeId ?? null,
    confirmNewNode,
    cancelNewNode,
    deleteNode,
    organizeActiveMap,
    setLineType,
  };
}
