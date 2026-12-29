import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MindMapNode, ViewportState } from '../types';
import { MapMotion, toTransform } from '../hooks/useMapMotion';
import type { TopicPositions } from '../hooks/useMaps';
import { getDescendants } from '../utils/layout';
import { measureTopic } from '../utils/measure';
import { Screen, zoomAt } from '../utils/viewport';
import { Connector, Topic } from './Topic';
import TopicMenu from './TopicMenu';

interface MindMapCanvasProps {
  nodes: MindMapNode[];
  selectedNodeId: string | null;
  viewport: ViewportState;
  getScreen: () => Screen;
  motion: MapMotion;
  onSelectNode: (nodeId: string | null) => void;
  /** `isAlone`: without its branch */
  onMoveTopic: (nodeId: string, start: TopicPositions, dx: number, dy: number, isAlone: boolean) => void;
  /** The moves until here were a single drag */
  onDragEnd: () => void;
  onAddChildNode: (parentId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onStartEditing: (nodeId: string) => void;
  onOpenStylePanel: (nodeId: string) => void;
  lineType: 'curved' | 'straight' | 'orthogonal';
  /** In a phone there is no room for a panel and the menu of the topic */
  isPanelOpen: boolean;
}

const DRAG_THRESHOLD_PX = 5;
// A wheel click arrives as a jump of 100 or more; a trackpad pinch, as many small steps
const MAX_ZOOM_DELTA = 10;

type ActivePointer =
  | {
      kind: 'pan';
      pointerId: number;
      startX: number;
      startY: number;
      viewportX: number;
      viewportY: number;
    }
  | {
      kind: 'node';
      pointerId: number;
      nodeId: string;
      startX: number;
      startY: number;
      /** Where the topic and its branch were, once the drag starts */
      start: TopicPositions | null;
    };

export default function MindMapCanvas({
  nodes,
  selectedNodeId,
  viewport,
  getScreen,
  motion,
  onSelectNode,
  onMoveTopic,
  onDragEnd,
  onAddChildNode,
  onDeleteNode,
  onStartEditing,
  onOpenStylePanel,
  lineType,
  isPanelOpen,
}: MindMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<ActivePointer | null>(null);
  const pinchRef = useRef<{ distance: number; x: number; y: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [isDraggingNode, setIsDraggingNode] = useState(false);

  // What the hand does is seen at once, and stops any movement
  const { setViewport } = motion;
  const motionRef = useRef(motion);
  motionRef.current = motion;

  // React registers wheel listeners as passive, which cannot stop the browser's own zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { setViewport } = motionRef.current; // it goes on from what is seen, also if the camera was moving
      const rect = container.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
      let deltaX = e.deltaX * unit;
      let deltaY = e.deltaY * unit;

      // Browsers report a trackpad pinch as Ctrl + wheel
      if (e.ctrlKey || e.metaKey) {
        const delta = Math.max(-MAX_ZOOM_DELTA, Math.min(MAX_ZOOM_DELTA, deltaY));
        const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        setViewport(prev => zoomAt(prev, point, prev.zoom * Math.exp(-delta * 0.01)));
        return;
      }

      if (e.shiftKey && deltaX === 0) [deltaX, deltaY] = [deltaY, 0];
      setViewport(prev => ({ ...prev, x: prev.x - deltaX, y: prev.y - deltaY }));
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.mind-map-node') || target.closest('.node-action-menu')) {
      return;
    }
    motion.stopCamera();
    const { x, y } = motion.getShownViewport();

    pointerRef.current = {
      kind: 'pan',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      viewportX: x,
      viewportY: y,
    };
    setIsPanning(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const readBranch = (nodeId: string) => getDescendants(nodes, nodeId).add(nodeId);

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    motion.stopCamera();
    motion.hold(readBranch(nodeId));
    onSelectNode(nodeId);

    pointerRef.current = {
      kind: 'node',
      pointerId: e.pointerId,
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      start: null,
    };

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const active = pointerRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    if (active.kind === 'pan') {
      const dx = e.clientX - active.startX;
      const dy = e.clientY - active.startY;
      setViewport(prev => ({
        ...prev,
        x: active.viewportX + dx,
        y: active.viewportY + dy,
      }));
      return;
    }

    const dxScreen = e.clientX - active.startX;
    const dyScreen = e.clientY - active.startY;
    const distance = Math.hypot(dxScreen, dyScreen);

    if (!active.start) {
      if (distance < DRAG_THRESHOLD_PX) return;
      // From where it is seen: it may have been caught on its way to another place
      const branch = readBranch(active.nodeId);
      active.start = new Map(nodes.filter(n => branch.has(n.id)).map(n => [n.id, { seen: motion.getShown(n), final: n }]));
      motion.release();
      setIsDraggingNode(true);
    }

    const { zoom } = motion.getShownViewport();
    onMoveTopic(active.nodeId, active.start, dxScreen / zoom, dyScreen / zoom, e.altKey);
  };

  const endPointer = (e: React.PointerEvent) => {
    const active = pointerRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    pointerRef.current = null;
    motion.release();
    // A tap on the empty canvas takes the selection away; moving the map does not
    if (active.kind === 'pan' && e.type === 'pointerup' && Math.hypot(e.clientX - active.startX, e.clientY - active.startY) < DRAG_THRESHOLD_PX) {
      onSelectNode(null);
    }
    onDragEnd();
    setIsPanning(false);
    setIsDraggingNode(false);

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Pointer may already be released
    }
  };

  // Two fingers: the distance between them zooms, their middle point moves the map
  const readPinch = (touches: React.TouchList) => {
    const [a, b] = [touches[0], touches[1]];
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      x: (a.clientX + b.clientX) / 2 - rect.left,
      y: (a.clientY + b.clientY) / 2 - rect.top,
    };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 2) return;
    motion.release();
    motion.stopCamera();
    pinchRef.current = readPinch(e.touches);
    // The first finger had started to move the map or a topic
    pointerRef.current = null;
    onDragEnd();
    setIsPanning(false);
    setIsDraggingNode(false);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const last = pinchRef.current;
    if (e.touches.length !== 2 || !last) return;

    const next = readPinch(e.touches);
    pinchRef.current = next;
    setViewport(prev => {
      const moved = { ...prev, x: prev.x + next.x - last.x, y: prev.y + next.y - last.y };
      return zoomAt(moved, next, prev.zoom * (next.distance / last.distance));
    });
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  // Always the same functions, so that the topics are not drawn again without need
  const latestRef = useRef({ handleNodePointerDown, onStartEditing });
  latestRef.current = { handleNodePointerDown, onStartEditing };
  const onPress = useCallback((e: React.PointerEvent, id: string) => latestRef.current.handleNodePointerDown(e, id), []);
  const onEdit = useCallback((id: string) => latestRef.current.onStartEditing(id), []);
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none touch-none stage ${
        isPanning || isDraggingNode ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      id="mindmap-main-canvas"
      style={{ touchAction: 'none' }}
    >
      <div
        ref={motion.layerRef}
        className="absolute origin-top-left"
        style={{
          transform: toTransform(viewport),
          width: 0,
          height: 0,
          left: 0,
          top: 0,
        }}
      >
        <svg className="absolute overflow-visible pointer-events-none" style={{ left: 0, top: 0 }}>
          {nodes.map(node => {
            const parent = node.parentId === null ? undefined : byId.get(node.parentId);
            return (
              parent && (
                <Connector
                  key={node.id}
                  parent={parent}
                  topic={node}
                  lineType={lineType}
                  parentSize={measureTopic(parent)}
                  size={measureTopic(node)}
                />
              )
            );
          })}
        </svg>

        {nodes.map(node => (
          <Topic
            key={node.id}
            topic={node}
            size={measureTopic(node)}
            isSelected={node.id === selectedNodeId}
            onPress={onPress}
            onEdit={onEdit}
          />
        ))}
      </div>

      {selectedNode && (
        <TopicMenu
          key={selectedNode.id}
          topic={selectedNode}
          isHiddenInPhone={isPanelOpen}
          getScreen={getScreen}
          motion={motion}
          onAddChild={() => onAddChildNode(selectedNode.id)}
          onEdit={() => onStartEditing(selectedNode.id)}
          onOpenStyle={() => onOpenStylePanel(selectedNode.id)}
          onDelete={() => onDeleteNode(selectedNode.id)}
        />
      )}
    </div>
  );
}
