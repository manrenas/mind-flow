import { useEffect, useRef, useState } from 'react';
import { MindMap, MindMapNode } from '../types';
import { createDefaultMindMap, COLORS } from '../utils/defaultData';
import { autoLayoutMindMap } from '../utils/layout';
import { HistorySnapshot, useHistory } from './useHistory';

const STORAGE_KEY = 'mind_flow_maps';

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
export function useMaps() {
  const [maps, setMaps] = useState<MindMap[]>([]);
  const [activeMapId, setActiveMapId] = useState<string>('');
  const [isReady, setIsReady] = useState(false);
  const activeMapIdRef = useRef(activeMapId);
  const mapsRef = useRef(maps);
  const history = useHistory();

  useEffect(() => {
    activeMapIdRef.current = activeMapId;
  }, [activeMapId]);

  useEffect(() => {
    mapsRef.current = maps;
  }, [maps]);

  // Active Map helper
  const activeMap = maps.find(m => m.id === activeMapId) || maps[0];

  // Load maps from localStorage on startup
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as MindMap[];
        if (parsed.length > 0) {
          setMaps(parsed);
          setActiveMapId(parsed[0].id);
          history.reset({ activeId: parsed[0].id, maps: parsed });
          setIsReady(true);
          return;
        }
      } catch (e) {
        console.error('Failed parsing saved mindmaps', e);
      }
    }

    const defaultMap = createDefaultMindMap();
    const initialMapsList = [defaultMap];
    setMaps(initialMapsList);
    setActiveMapId(defaultMap.id);
    history.reset({ activeId: defaultMap.id, maps: initialMapsList });
    setIsReady(true);
  }, []);

  // Sync to localStorage
  const saveToStorage = (updatedMaps: MindMap[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedMaps));
    } catch (e) {
      console.error('Failed saving mindmaps to localStorage', e);
    }
  };

  const applySnapshot = (snapshot: HistorySnapshot | null) => {
    if (!snapshot) return false;
    setMaps(snapshot.maps);
    setActiveMapId(snapshot.activeId);
    saveToStorage(snapshot.maps);
    return true;
  };

  // Both return false when there is nothing to undo or redo
  const undo = () => applySnapshot(history.undo());
  const redo = () => applySnapshot(history.redo());

  // Update complete maps state — never call other setStates inside the maps updater
  const updateMapsState = (updater: (prev: MindMap[]) => MindMap[], recordSnapshot = true) => {
    setMaps(prev => {
      const updated = updater(prev);
      mapsRef.current = updated; // keep ref in sync for rapid successive edits
      saveToStorage(updated);
      if (recordSnapshot) {
        // Defer history write so it is not a nested setState side-effect
        queueMicrotask(() => history.record({ activeId: activeMapIdRef.current, maps: updated }));
      }
      return updated;
    });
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
    setActiveMapId(id);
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
    setActiveMapId(newId);
    return true;
  };

  // Delete map. Returns true when the deleted map was the active one
  const deleteMap = (mapId: string) => {
    if (maps.length <= 1) return false;

    const remaining = maps.filter(m => m.id !== mapId);
    updateMapsState(() => remaining);

    if (activeMapId !== mapId) return false;
    setActiveMapId(remaining[0].id);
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
        nodes: m.nodes.map(n => n.id === nodeId ? { ...n, ...updatedProps } : n)
      } : m)
    );
  };

  // Add child node. Returns the new node, or null if the parent is gone
  const addChildNode = (parentId: string) => {
    const mapId = activeMapIdRef.current;
    const currentMap = mapsRef.current.find(m => m.id === mapId);
    if (!currentMap) return null;

    const parentNode = currentMap.nodes.find(n => n.id === parentId);
    if (!parentNode) return null;

    const existingChildren = currentMap.nodes.filter(n => n.parentId === parentId);
    const direction = parentNode.x >= 0 ? 1 : -1;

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
      x: Math.round(parentNode.x + 180 * direction),
      y: Math.round(parentNode.y + existingChildren.length * 64),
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

    updateMapsState(prev =>
      prev.map(m =>
        m.id === mapId
          ? {
              ...m,
              updatedAt: new Date().toISOString(),
              nodes: [...m.nodes, newChild],
            }
          : m
      )
    );

    return newChild;
  };

  // Delete node and its branches. Returns the removed ids, or null if nothing was deleted
  const deleteNode = (nodeId: string) => {
    const mapId = activeMapIdRef.current;
    const currentMap = mapsRef.current.find(m => m.id === mapId);
    if (!currentMap) return null;

    const nodeToDelete = currentMap.nodes.find(n => n.id === nodeId);
    if (!nodeToDelete || nodeToDelete.parentId === null) return null; // cannot delete root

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

  // Add a map read from a backup file. Returns false if it does not look like a map
  const importMap = (parsed: any) => {
    // Validate keys briefly
    if (!(parsed && typeof parsed === 'object' && parsed.name && Array.isArray(parsed.nodes))) {
      return false;
    }

    const importedMap: MindMap = {
      id: `map-imported-${Date.now()}`,
      name: parsed.name,
      nodes: parsed.nodes,
      createdAt: parsed.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      themeColor: parsed.themeColor || '#8B5CF6',
      gridType: parsed.gridType || 'dots',
      lineType: parsed.lineType || 'curved'
    };

    updateMapsState(prev => [importedMap, ...prev]);
    setActiveMapId(importedMap.id);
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
    isReady,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo,
    redo,
    selectMap: setActiveMapId,
    createMap,
    duplicateMap,
    deleteMap,
    renameActiveMap,
    importMap,
    updateNodePosition,
    updateNodeProperties,
    addChildNode,
    deleteNode,
    organizeActiveMap,
    setLineType,
  };
}
