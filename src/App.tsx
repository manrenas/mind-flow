import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { MindMapNode, ViewportState } from './types';
import { useMaps } from './hooks/useMaps';
import { useNotices } from './hooks/useNotices';
import { useShortcuts } from './hooks/useShortcuts';
import { onFontsLoaded } from './utils/fonts';
import { findRoot } from './utils/layout';
import { fitView, openingView, revealTopic, Screen, ZOOM_STEP, zoomAt } from './utils/viewport';
import BottomBar from './components/BottomBar';
import CanvasControls from './components/CanvasControls';
import EditTopicModal from './components/EditTopicModal';
import ExportMenu from './components/ExportMenu';
import Header from './components/Header';
import HelpModal from './components/HelpModal';
import LoadingScreen from './components/LoadingScreen';
import MapsSidebar from './components/MapsSidebar';
import MindMapCanvas from './components/MindMapCanvas';
import MoreMenu from './components/MoreMenu';
import NodeDetailsPanel from './components/NodeDetailsPanel';
import NoSpaceScreen from './components/NoSpaceScreen';
import Notices from './components/Notices';

export default function App() {
  const { notices, notify, dismiss } = useNotices();
  const {
    maps,
    activeMap,
    activeMapId,
    status,
    isPersistent,
    originals,
    canUndo,
    canRedo,
    undo,
    redo,
    selectMap,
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
  } = useMaps({ notify, dismiss });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<ViewportState>({ x: 0, y: 0, zoom: 1 });
  const canvasAreaRef = useRef<HTMLElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);

  // Modals & panels
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [isEditingTextModalOpen, setIsEditingTextModalOpen] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeText, setEditingNodeText] = useState('');
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearSelection = () => {
    setSelectedNodeId(null);
    setIsRightPanelOpen(false);
  };

  const handleUndo = () => {
    if (undo()) clearSelection();
  };

  const handleRedo = () => {
    if (redo()) clearSelection();
  };

  const getScreen = (): Screen => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = canvasAreaRef.current ?? {};
    const controls = controlsRef.current;
    // In a phone the controls are not there, and their height is 0
    return { width, height, coveredBottom: controls?.offsetHeight ? height - controls.offsetTop : 0 };
  };

  const showWholeMap = (nodes: MindMapNode[]) => setViewport(fitView(nodes, getScreen()));

  const zoomFromCentre = (factor: number) => {
    const { width, height } = getScreen();
    setViewport(v => zoomAt(v, { x: width / 2, y: height / 2 }, v.zoom * factor));
  };

  // Opening a map, in any way, starts from a legible view of it
  const openMapId = status === 'ready' ? activeMap?.id : undefined;
  useLayoutEffect(() => {
    if (openMapId) setViewport(openingView(activeMap.nodes, getScreen()));
  }, [openMapId]);

  // A font that arrives late changes the size of the topics: draw them again
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => onFontsLoaded(redraw), []);

  const handleSelectMap = (mapId: string) => {
    selectMap(mapId);
    clearSelection();
  };

  const handleCreateNewMap = (name?: string) => {
    createMap(name);
    clearSelection();
  };

  const handleDuplicateMap = (mapId: string) => {
    if (duplicateMap(mapId)) setSelectedNodeId(null);
  };

  const handleDeleteMap = (mapId: string) => {
    if (deleteMap(mapId)) clearSelection();
  };

  const startEditing = (nodeId: string, text: string) => {
    setEditingNodeId(nodeId);
    setEditingNodeText(text);
    setIsEditingTextModalOpen(true);
  };

  const handleAddChildNode = (parentId: string) => {
    const newChild = addChildNode(parentId);
    if (!newChild) return;

    // Keep style panel closed so the new topic (and its menu) stay reachable on mobile
    setIsRightPanelOpen(false);
    setSelectedNodeId(newChild.id);
    setViewport(v => revealTopic(v, newChild, getScreen()));
    startEditing(newChild.id, newChild.text);
  };

  const handleDeleteNode = (nodeId: string) => {
    const removedIds = deleteNode(nodeId);
    if (!removedIds) return;

    setSelectedNodeId(prev => (prev && removedIds.has(prev) ? null : prev));
    setIsRightPanelOpen(false);
  };

  const handleStartEditingText = (nodeId: string) => {
    const node = activeMap?.nodes.find(n => n.id === nodeId);
    if (node) startEditing(nodeId, node.text);
  };

  const handleSaveNodeText = () => {
    if (editingNodeId && editingNodeText.trim()) {
      updateNodeProperties(editingNodeId, { text: editingNodeText });
    }
    setIsEditingTextModalOpen(false);
    setEditingNodeId(null);
  };

  const handleAutoLayout = () => {
    const organizedNodes = organizeActiveMap();
    if (organizedNodes) showWholeMap(organizedNodes);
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
    } else if (isEditingTextModalOpen) {
      setIsEditingTextModalOpen(false);
    } else if (isExportDropdownOpen) {
      setIsExportDropdownOpen(false);
    } else if (isMoreMenuOpen) {
      setIsMoreMenuOpen(false);
    } else if (isRightPanelOpen) {
      clearSelection();
    } else if (isLeftSidebarOpen) {
      setIsLeftSidebarOpen(false);
    } else {
      setSelectedNodeId(null);
    }
  };

  useShortcuts({
    selectedNodeId,
    isModalOpen: isEditingTextModalOpen || isHelpOpen,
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

  const selectedNode = activeMap.nodes.find(n => n.id === selectedNodeId);

  const fileActions = {
    map: activeMap,
    onImport: () => fileInputRef.current?.click(),
    onExportError: () =>
      notify({ tone: 'error', text: 'Não foi possível exportar a imagem PNG. Experimenta exportar em SVG.' }),
  };
  const mapControls = {
    lineType: activeMap.lineType,
    onChangeLineType: setLineType,
    zoom: viewport.zoom,
    onZoomIn: () => zoomFromCentre(ZOOM_STEP),
    onZoomOut: () => zoomFromCentre(1 / ZOOM_STEP),
  };

  return (
    <div className="flex w-full h-dvh overflow-hidden bg-slate-50 relative antialiased">
      
      {/* 1. SIDEBAR: LIBRARY MANAGER (Left drawer) */}
      {isLeftSidebarOpen && (
        <div className="absolute inset-0 z-[100] lg:relative lg:inset-auto lg:w-80 lg:h-full shrink-0 animate-fade-in flex">
          {/* Below 1024 px it opens over the map: beside it, the top bar would have no room */}
          <div 
            className="absolute inset-0 bg-black/50 lg:hidden" 
            onClick={() => setIsLeftSidebarOpen(false)}
          />
          <div className="relative w-4/5 max-w-sm h-full lg:w-full lg:max-w-none">
            <MapsSidebar
              maps={maps}
              activeMapId={activeMapId}
              originals={originals}
              onSelectMap={handleSelectMap}
              onCreateNewMap={handleCreateNewMap}
              onDuplicateMap={handleDuplicateMap}
              onDeleteMap={handleDeleteMap}
              onClose={() => setIsLeftSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* 2. MAIN APPLICATION WORKSPACE */}
      <div className="@container flex-1 min-w-0 flex flex-col h-full overflow-hidden relative">
        
        {/* HEADER TOOLBAR (Top bar - mimicking an Android layout) */}
        <Header
          mapName={activeMap.name || ''}
          isPersistent={isPersistent}
          canUndo={canUndo}
          canRedo={canRedo}
          onOpenSidebar={() => setIsLeftSidebarOpen(true)}
          onRename={renameActiveMap}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOrganize={handleAutoLayout}
          onOpenHelp={() => setIsHelpOpen(true)}
        >
          <div className="hidden md:block">
            <ExportMenu
              {...fileActions}
              isOpen={isExportDropdownOpen}
              onToggle={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
              onClose={() => setIsExportDropdownOpen(false)}
            />
          </div>
          <MoreMenu
            {...fileActions}
            {...mapControls}
            isOpen={isMoreMenuOpen}
            onToggle={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
            onClose={() => setIsMoreMenuOpen(false)}
            onOpenHelp={() => setIsHelpOpen(true)}
          />
        </Header>

        {/* CANVAS EDITOR AREA */}
        <main ref={canvasAreaRef} className="flex-1 w-full relative overflow-hidden">
          
          {/* The interactive Mind Map canvas */}
          {activeMap && (
            <MindMapCanvas
              nodes={activeMap.nodes}
              selectedNodeId={selectedNodeId}
              viewport={viewport}
              getScreen={getScreen}
              onSelectNode={(nodeId) => {
                setSelectedNodeId(nodeId);
                // Do NOT auto-open the style panel: on mobile it covers the canvas
                // and blocks the floating +/-/delete menu.
                if (nodeId === null) {
                  setIsRightPanelOpen(false);
                }
              }}
              onUpdateNodePosition={updateNodePosition}
              onAddChildNode={handleAddChildNode}
              onDeleteNode={handleDeleteNode}
              onStartEditing={handleStartEditingText}
              onOpenStylePanel={(nodeId) => {
                setSelectedNodeId(nodeId);
                setIsRightPanelOpen(true);
              }}
              setViewport={setViewport}
              lineType={activeMap.lineType}
            />
          )}

          {/* CANVAS FLOATING OVERLAY UI CONTROLS */}
          <CanvasControls ref={controlsRef} {...mapControls} onFit={() => showWholeMap(activeMap.nodes)} />

          {/* Active node property Quick Editor drawer overlay (on select) */}
          {!selectedNodeId && (
            <div className="absolute right-4 bottom-4 pointer-events-auto z-10 animate-fade-in hidden md:flex items-center gap-2 bg-slate-900 text-slate-100 px-4 py-3 rounded-2xl shadow-xl border border-slate-800">
              <Sparkles size={16} className="text-amber-400 animate-pulse" />
              <p className="text-xs font-semibold">
                Dica: Toque duas vezes em um balão para editar seu texto!
              </p>
            </div>
          )}
        </main>

        <BottomBar
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAdd={() => handleAddChildNode((selectedNode ?? findRoot(activeMap.nodes)).id)}
          onOrganize={handleAutoLayout}
          onFit={() => showWholeMap(activeMap.nodes)}
        />
      </div>

      {/* 3. SIDEBAR: CUSTOMIZER PROPERTIES (Right drawer or panel) */}
      {isRightPanelOpen && selectedNodeId && activeMap && (
        <div className="fixed inset-x-0 bottom-0 md:relative md:inset-auto md:w-80 shrink-0 z-50 flex animate-slide-up md:animate-fade-in">
          <div
            className="fixed inset-0 bg-slate-950/30 backdrop-blur-[2px] md:hidden z-40"
            onClick={() => {
              setIsRightPanelOpen(false);
              setSelectedNodeId(null);
            }}
          />
          <div className="relative z-50 w-full h-[72vh] max-h-[72vh] bg-white rounded-t-[28px] border-t border-slate-200 shadow-[0_-16px_40px_rgba(15,23,42,0.12)] overflow-hidden md:h-full md:max-h-none md:rounded-none md:border-t-0 md:border-l md:shadow-2xl">
            <div className="flex items-center justify-center pt-3 pb-1 md:hidden">
              <div className="h-1.5 w-12 rounded-full bg-slate-300" />
            </div>
            {activeMap.nodes.find(n => n.id === selectedNodeId) && (
              <NodeDetailsPanel
                node={activeMap.nodes.find(n => n.id === selectedNodeId)!}
                onUpdateNode={(updatedProps) => updateNodeProperties(selectedNodeId, updatedProps)}
                onClose={() => {
                  setIsRightPanelOpen(false);
                  setSelectedNodeId(null);
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* 4. MODAL: DOUBLE-CLICK / QUICK RENAME TEXT EDITOR */}
      {isEditingTextModalOpen && editingNodeId && (
        <EditTopicModal
          text={editingNodeText}
          onChangeText={setEditingNodeText}
          onSave={handleSaveNodeText}
          onClose={() => setIsEditingTextModalOpen(false)}
        />
      )}

      {/* 5. DIALOG: COMO USAR (HELP GUIDE) */}
      {isHelpOpen && <HelpModal onClose={() => setIsHelpOpen(false)} />}

      {/* Outside the menus, which close before the file is chosen */}
      <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJSON} className="hidden" />

      <Notices notices={notices} onDismiss={dismiss} />
    </div>
  );
}
