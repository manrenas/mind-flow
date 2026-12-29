import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { MindMapNode } from './types';
import { useKeyboard } from './hooks/useKeyboard';
import { useLook } from './hooks/useLook';
import { useMapMotion } from './hooks/useMapMotion';
import { useMaps } from './hooks/useMaps';
import { useNotices } from './hooks/useNotices';
import { useShortcuts } from './hooks/useShortcuts';
import { onFontsLoaded } from './utils/fonts';
import { findRoot } from './utils/layout';
import { measureTopic } from './utils/measure';
import { fitView, getFreeArea, openingView, revealTopic, Screen, ZOOM_STEP, zoomAt } from './utils/viewport';
import BottomBar from './components/BottomBar';
import CanvasControls from './components/CanvasControls';
import Glass from './components/Glass';
import Header, { PanelName } from './components/Header';
import HelpModal from './components/HelpModal';
import LoadingScreen from './components/LoadingScreen';
import LookPanel from './components/LookPanel';
import MapsPanel from './components/MapsPanel';
import MindMapCanvas from './components/MindMapCanvas';
import MorePanel from './components/MorePanel';
import NodeDetailsPanel from './components/NodeDetailsPanel';
import NoSpaceScreen from './components/NoSpaceScreen';
import Notices from './components/Notices';

export default function App() {
  const { notices, notify, dismiss } = useNotices();
  const { look, changeLook } = useLook();
  const {
    maps,
    activeMap,
    activeMapId,
    status,
    isPersistent,
    saveState,
    originals,
    canUndo,
    canRedo,
    undo,
    redo,
    endInteraction,
    selectMap,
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
    newNodeId,
    confirmNewNode,
    cancelNewNode,
    restoreText,
    deleteNode,
    organizeActiveMap,
    setLineType,
  } = useMaps({ notices, notify, dismiss });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const motion = useMapMotion({ map: status === 'ready' ? activeMap : undefined });
  const { viewport, setViewport, glideViewport } = motion;

  // Modals & panels
  const [withBranch, setWithBranch] = useState(true);
  const [openPanel, setOpenPanel] = useState<PanelName | null>(null);
  /** The next time the style panel is drawn, its text takes the focus */
  const isTextAskedRef = useRef(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const closePanel = () => {
    setOpenPanel(null);
    finishText();
  };
  /** The style panel is of the selected topic, and closes with it. The others stay as they are. */
  const closeStyle = () => setOpenPanel(panel => (panel === 'style' ? null : panel));
  const clearSelection = () => {
    setSelectedNodeId(null);
    closeStyle();
  };

  const handleUndo = () => {
    if (newNodeId) finishText();
    if (!undo()) return;
    motion.moveNext('medio');
    clearSelection();
  };

  const handleRedo = () => {
    if (newNodeId) finishText();
    if (!redo()) return;
    motion.moveNext('medio');
    clearSelection();
  };

  /** What the menus cover is read from the page: it has just been changed when this is needed. */
  const getScreen = (): Screen => {
    const root = rootRef.current;
    const [width, height] = [root?.clientWidth ?? 0, root?.clientHeight ?? 0];
    const covered = { top: 0, right: 0, bottom: 0, left: 0 };
    // `offset…` does not count the animations
    root?.querySelectorAll<HTMLElement>('[data-covers]').forEach(el => {
      const { offsetLeft: left, offsetWidth, offsetHeight } = el;
      if (offsetHeight === 0 || getComputedStyle(el).getPropertyValue('--covers')) return;
      // A panel that is changing its height says which one it will have. In a phone it grows upwards
      const top = el.offsetTop + offsetHeight - Number(el.dataset.height ?? offsetHeight);
      if (el.dataset.covers === 'top') covered.top = Math.max(covered.top, top + offsetHeight);
      else if (el.dataset.covers === 'bottom' || offsetWidth > width * 0.7) covered.bottom = Math.max(covered.bottom, height - top);
      else if (left < width - left - offsetWidth) covered.left = left + offsetWidth;
      else covered.right = width - left;
    });
    return { width, height, covered };
  };

  const showWholeMap = (nodes: MindMapNode[]) => glideViewport(() => fitView(nodes, getScreen()));

  const zoomFromCentre = (factor: number) => {
    const { centreX, centreY } = getFreeArea(getScreen());
    setViewport(v => zoomAt(v, { x: centreX, y: centreY }, v.zoom * factor));
  };

  // Opening a map, in any way, starts from a legible view of it
  const openMapId = status === 'ready' ? activeMap?.id : undefined;
  useLayoutEffect(() => {
    if (!openMapId) return;
    setViewport(() => openingView(activeMap.nodes, getScreen()));
    clearSelection(); // two maps can have topics with the same id
  }, [openMapId]);

  // A font that arrives late changes the size of the topics: draw them again
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => onFontsLoaded(redraw), []);

  const selectedNode = activeMap?.nodes.find(n => n.id === selectedNodeId);
  const isStyling = openPanel === 'style' && selectedNode !== undefined;
  /** The root is not a branch: painting all the map at once is not what is expected */
  const hasBranch = !!selectedNode?.parentId && activeMap.nodes.some(n => n.parentId === selectedNode.id);
  /** The panel that is really on screen */
  const visiblePanel = openPanel === 'style' && !isStyling ? null : openPanel;

  // The style panel covers part of the canvas, and the keyboard of a phone makes it smaller. The
  // topic stays in sight, also when a change of style makes it grow
  const selectedNodeRef = useRef(selectedNode);
  selectedNodeRef.current = selectedNode;
  const topicSize = selectedNode && measureTopic(selectedNode);
  useLayoutEffect(() => {
    if (!isStyling) return;
    const reveal = () => {
      const topic = selectedNodeRef.current;
      if (topic) glideViewport(v => revealTopic(v, topic, getScreen()), 'medio');
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(rootRef.current!);
    observer.observe(rootRef.current!.querySelector('[data-covers="panel"]')!); // each tab has its height
    return () => observer.disconnect();
  }, [isStyling, selectedNodeId, topicSize?.width, topicSize?.height]);

  const handleSelectMap = (mapId: string) => {
    selectMap(mapId);
    clearSelection();
  };

  const handleCreateNewMap = () => {
    createMap();
    clearSelection();
  };

  const handleDuplicateMap = (mapId: string) => {
    if (duplicateMap(mapId)) setSelectedNodeId(null);
  };

  const handleDeleteMap = (mapId: string) => {
    if (deleteMap(mapId)) clearSelection();
  };

  /** The style panel opens where the text is, ready to write over it. */
  const openText = (nodeId: string) => {
    isTextAskedRef.current = true;
    setSelectedNodeId(nodeId);
    setOpenPanel('style');
    redraw(); // it may already be open
  };

  /** What was on screen before a new topic, to go back to it if it is cancelled */
  const beforeNewRef = useRef({ selectedNodeId, viewport });

  const handleAddChildNode = (parentId: string) => {
    finishText();
    const newChild = addChildNode(parentId);
    if (!newChild) return;
    motion.moveNext();
    beforeNewRef.current = { selectedNodeId, viewport };

    openText(newChild.id); // which also brings it into sight
  };

  const handleDeleteNode = (nodeId: string) => {
    const removedIds = deleteNode(nodeId);
    if (!removedIds) return;

    setSelectedNodeId(prev => (prev && removedIds.has(prev) ? null : prev));
    closeStyle();
  };

  /** The new topic disappears, and everything goes back to what it was. */
  const cancelNewTopic = () => {
    cancelNewNode();
    motion.moveNext();
    setSelectedNodeId(beforeNewRef.current.selectedNodeId);
    glideViewport(() => beforeNewRef.current.viewport);
    setOpenPanel(null);
  };

  /** A topic is never left without text: it gets back the one it had. */
  const endStep = () => {
    if (newNodeId) return;
    if (selectedNode && !selectedNode.text.trim() && restoreText(selectedNode.id)) motion.moveNext();
    endInteraction();
  };

  /** What was being written is done. A new topic is kept, if it has any text. */
  const finishText = () => {
    if (newNodeId && !confirmNewNode()) cancelNewTopic();
    endStep();
  };

  // A new topic is confirmed before anything else is done, anywhere out of its panel
  const finishTextRef = useRef(finishText);
  finishTextRef.current = finishText;
  useEffect(() => {
    if (!newNodeId) return;
    const handleLeave = (e: Event) => {
      const isInPanel = e.target instanceof Element && e.target.closest('[data-covers="panel"]');
      if (!isInPanel) finishTextRef.current();
    };
    document.addEventListener('pointerdown', handleLeave, true);
    document.addEventListener('focusin', handleLeave);
    return () => {
      document.removeEventListener('pointerdown', handleLeave, true);
      document.removeEventListener('focusin', handleLeave);
    };
  }, [newNodeId]);

  const handleAutoLayout = () => {
    const organizedNodes = organizeActiveMap();
    if (!organizedNodes) return;
    motion.moveNext();
    showWholeMap(organizedNodes);
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      data = null; // Not a map either
    }
    input.value = ''; // so that the same file can be chosen again

    if (importMap(data)) setSelectedNodeId(null);
  };

  // Escape closes one thing at a time, from the top layer down
  const handleEscape = () => {
    if (isHelpOpen) {
      setIsHelpOpen(false);
    } else if (newNodeId) {
      cancelNewTopic();
    } else if (visiblePanel) {
      closePanel();
    } else {
      setSelectedNodeId(null);
    }
  };

  useKeyboard(rootRef, status === 'ready');
  useShortcuts({
    selectedNodeId,
    isModalOpen: isHelpOpen,
    isWritingNew: newNodeId !== null,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onEscape: handleEscape,
    onAddChild: handleAddChildNode,
    onDelete: handleDeleteNode,
  });

  if (status === 'noSpace') {
    return <NoSpaceScreen />;
  }

  if (status !== 'ready' || !activeMap) {
    return <LoadingScreen />;
  }

  const mapControls = {
    lineType: activeMap.lineType,
    onChangeLineType: setLineType,
    zoom: viewport.zoom,
    onZoomIn: () => zoomFromCentre(ZOOM_STEP),
    onZoomOut: () => zoomFromCentre(1 / ZOOM_STEP),
  };
  const isInPhoneWithPanel = visiblePanel
    ? 'phone:invisible phone:opacity-0 phone:translate-y-[130%] phone:[--covers:nothing]'
    : '';

  return (
    <div ref={rootRef} className="fixed inset-0 overflow-hidden antialiased">
      {/* The map takes the whole screen, and everything else floats over it */}
      <main className="absolute inset-0">
        <MindMapCanvas
          nodes={activeMap.nodes}
          selectedNodeId={selectedNodeId}
          viewport={viewport}
          getScreen={getScreen}
          motion={motion}
          onSelectNode={nodeId => {
            setSelectedNodeId(nodeId);
            if (nodeId === null) closePanel();
          }}
          onMoveTopic={moveTopic}
          onDragEnd={endInteraction}
          onAddChildNode={handleAddChildNode}
          onDeleteNode={handleDeleteNode}
          onStartEditing={openText}
          onOpenStylePanel={nodeId => {
            setSelectedNodeId(nodeId);
            setOpenPanel('style');
          }}
          lineType={activeMap.lineType}
          isPanelOpen={visiblePanel !== null}
        />
      </main>

      <Header
        mapName={activeMap.name || ''}
        isPersistent={isPersistent}
        saveState={saveState}
        openPanel={visiblePanel}
        onTogglePanel={panel => setOpenPanel(visiblePanel === panel ? null : panel)}
        onRename={renameActiveMap}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      {/* In a computer it moves to what the panel leaves free; in a phone the panel takes its place */}
      <div
        data-covers="bottom"
        className={`absolute z-20 bottom-[max(.75rem,env(safe-area-inset-bottom))] left-[max(.75rem,env(safe-area-inset-left))] right-[max(.75rem,env(safe-area-inset-right))] @container pointer-events-none transition-[translate,opacity,visibility,left,right] duration-(--medio) ease-(--sai) ${isInPhoneWithPanel} ${
          visiblePanel === 'maps' ? 'desk:left-[22.5rem]' : visiblePanel ? 'desk:right-[22.5rem]' : ''
        }`}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] phone:grid-cols-[0_minmax(0,1fr)_0] phone:justify-items-center items-end">
          <CanvasControls {...mapControls} />
          <BottomBar
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onAdd={() => handleAddChildNode((selectedNode ?? findRoot(activeMap.nodes)).id)}
            onOrganize={handleAutoLayout}
            onFit={() => showWholeMap(activeMap.nodes)}
          />
          {!selectedNodeId && (
            <Glass className="col-start-3 justify-self-end ml-3 hidden desk:@min-[62rem]:flex items-center gap-2 px-4 py-3 enter-fade">
              <Sparkles size={16} className="shrink-0" />
              <p className="text-xs font-semibold">Dica: faz duplo clique num tópico para editar o texto.</p>
            </Glass>
          )}
        </div>
      </div>

      {visiblePanel === 'maps' && (
        <MapsPanel
          maps={maps}
          activeMapId={activeMapId}
          originals={originals}
          onSelectMap={handleSelectMap}
          onCreateNewMap={handleCreateNewMap}
          onDuplicateMap={handleDuplicateMap}
          onDeleteMap={handleDeleteMap}
          deletedMaps={deletedMaps}
          onRestoreMap={restoreMap}
          onEraseMaps={eraseMaps}
          onClose={closePanel}
        />
      )}
      {isStyling && (
        <NodeDetailsPanel
          node={selectedNode}
          withBranch={hasBranch ? withBranch : null}
          onChangeWithBranch={setWithBranch}
          onPaint={color => {
            motion.startWave(selectedNode.id);
            paintNode(selectedNode.id, color, hasBranch && withBranch);
          }}
          onUpdateNode={updatedProps => {
            motion.moveNext('mapa', selectedNode.id);
            updateNodeProperties(selectedNode.id, updatedProps);
          }}
          isTextAskedRef={isTextAskedRef}
          onInteractionEnd={endStep}
          onFinishText={finishText}
          onClose={closePanel}
        />
      )}
      {visiblePanel === 'look' && <LookPanel look={look} onChange={changeLook} onClose={closePanel} />}
      {visiblePanel === 'more' && (
        <MorePanel
          {...mapControls}
          map={activeMap}
          onImport={() => fileInputRef.current?.click()}
          onExportError={() =>
            notify({ tone: 'error', text: 'Não foi possível exportar a imagem PNG. Experimenta exportar em SVG.' })
          }
          onOpenHelp={() => setIsHelpOpen(true)}
          onClose={closePanel}
        />
      )}

      {isHelpOpen && <HelpModal onClose={() => setIsHelpOpen(false)} />}

      {/* Outside the panels, which close before the file is chosen */}
      <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJSON} className="hidden" />

      <Notices notices={notices} onDismiss={dismiss} />
    </div>
  );
}
