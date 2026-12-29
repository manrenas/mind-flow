import React, { useRef, useState, useEffect } from 'react';
import { MindMapNode, ViewportState } from '../types';
import { MapMotion, toTransform } from '../hooks/useMapMotion';
import type { TopicPositions } from '../hooks/useMaps';
import { getConnectorPath } from '../utils/connector';
import { getDescendants } from '../utils/layout';
import { FONT_FAMILY, measureTopic } from '../utils/measure';
import { DEFAULT_LINE_COLOR } from '../utils/palette';
import { Screen, zoomAt } from '../utils/viewport';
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
      const { stop, setViewport } = motionRef.current;
      stop();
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
    motion.stop();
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

  const handleNodePointerDown = (e: React.PointerEvent, node: MindMapNode) => {
    e.stopPropagation();
    motion.stop();
    onSelectNode(node.id);

    pointerRef.current = {
      kind: 'node',
      pointerId: e.pointerId,
      nodeId: node.id,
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
      const branch = getDescendants(nodes, active.nodeId).add(active.nodeId);
      active.start = new Map(nodes.filter(n => branch.has(n.id)).map(({ id, x, y }) => [id, { x, y }]));
      setIsDraggingNode(true);
    }

    const { zoom } = motion.getShownViewport();
    onMoveTopic(active.nodeId, active.start, dxScreen / zoom, dyScreen / zoom, e.altKey);
  };

  const endPointer = (e: React.PointerEvent) => {
    const active = pointerRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    pointerRef.current = null;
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
    motion.stop();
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
            if (node.parentId === null) return null;
            const parent = nodes.find(n => n.id === node.parentId);
            if (!parent) return null;

            return (
              <path
                key={`line-${node.id}`}
                data-line={node.id}
                d={getConnectorPath(parent, node, lineType)}
                fill={node.lineColor || DEFAULT_LINE_COLOR}
              />
            );
          })}
        </svg>

        {nodes.map(node => {
          const isSelected = node.id === selectedNodeId;
          const size = measureTopic(node);

          return (
            <div
              key={node.id}
              data-topic={node.id}
              className="absolute mind-map-node select-none"
              style={{
                left: node.x,
                top: node.y,
                transform: 'translate(-50%, -50%)',
                zIndex: isSelected ? 50 : 10,
              }}
            >
              <div
                onPointerDown={e => handleNodePointerDown(e, node)}
                onDoubleClick={e => {
                  e.stopPropagation();
                  onStartEditing(node.id);
                }}
                className={`
                  shadow-md text-center select-none cursor-pointer flex flex-col justify-center items-center relative
                  topic outline-3 ${isSelected ? 'outline-offset-4 outline-accent' : 'outline-offset-0 outline-transparent hover:shadow-lg'}
                `}
                style={{
                  width: size.width,
                  height: size.height,
                  borderWidth: size.borderWidth,
                  borderStyle: node.shape === 'cloud' ? 'dashed' : 'solid',
                  borderRadius: size.radius,
                  fontFamily: FONT_FAMILY,
                  lineHeight: `${size.lineHeight}px`,
                  backgroundColor: node.color,
                  color: node.textColor,
                  borderColor: node.borderColor,
                  fontSize: `${node.fontSize}px`,
                  fontWeight: node.isBold ? '700' : '400',
                  fontStyle: node.isItalic ? 'italic' : 'normal',
                }}
                id={`node-${node.id}`}
              >
                {/* Already broken into lines by measureTopic: the browser must not wrap again */}
                {size.lines.map((line, i) => (
                  <span key={i} className="block whitespace-pre pointer-events-none">
                    {line || '\u200b'}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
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
