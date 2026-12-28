import React, { useRef, useState, useEffect } from 'react';
import { MindMapNode, ViewportState } from '../types';
import { getConnectorPath } from '../utils/connector';
import { FONT_FAMILY, measureTopic } from '../utils/measure';
import { zoomAt } from '../utils/viewport';
import { Plus, Trash, Edit3, Palette } from 'lucide-react';

interface MindMapCanvasProps {
  nodes: MindMapNode[];
  selectedNodeId: string | null;
  viewport: ViewportState;
  onSelectNode: (nodeId: string | null) => void;
  onUpdateNodePosition: (nodeId: string, x: number, y: number) => void;
  onAddChildNode: (parentId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onStartEditing: (nodeId: string) => void;
  onOpenStylePanel: (nodeId: string) => void;
  setViewport: React.Dispatch<React.SetStateAction<ViewportState>>;
  lineType: 'curved' | 'straight' | 'orthogonal';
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
      nodeStartX: number;
      nodeStartY: number;
      dragging: boolean;
    };

export default function MindMapCanvas({
  nodes,
  selectedNodeId,
  viewport,
  onSelectNode,
  onUpdateNodePosition,
  onAddChildNode,
  onDeleteNode,
  onStartEditing,
  onOpenStylePanel,
  setViewport,
  lineType,
}: MindMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef(viewport);
  const pointerRef = useRef<ActivePointer | null>(null);
  const pinchRef = useRef<{ distance: number; x: number; y: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [isDraggingNode, setIsDraggingNode] = useState(false);

  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  // React registers wheel listeners as passive, which cannot stop the browser's own zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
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
  }, [setViewport]);

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.mind-map-node') || target.closest('button') || target.closest('.node-action-menu')) {
      return;
    }

    // Deselect when tapping empty canvas
    onSelectNode(null);

    pointerRef.current = {
      kind: 'pan',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      viewportX: viewportRef.current.x,
      viewportY: viewportRef.current.y,
    };
    setIsPanning(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: MindMapNode) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('.node-action-menu')) {
      return;
    }

    e.stopPropagation();
    onSelectNode(node.id);

    pointerRef.current = {
      kind: 'node',
      pointerId: e.pointerId,
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      nodeStartX: node.x,
      nodeStartY: node.y,
      dragging: false,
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

    if (!active.dragging && distance < DRAG_THRESHOLD_PX) {
      return;
    }

    if (!active.dragging) {
      active.dragging = true;
      setIsDraggingNode(true);
    }

    const zoom = viewportRef.current.zoom || 1;
    onUpdateNodePosition(
      active.nodeId,
      active.nodeStartX + dxScreen / zoom,
      active.nodeStartY + dyScreen / zoom
    );
  };

  const endPointer = (e: React.PointerEvent) => {
    const active = pointerRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    pointerRef.current = null;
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
    pinchRef.current = readPinch(e.touches);
    // The first finger had started to move the map or a topic
    pointerRef.current = null;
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

  const stopMenuPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none touch-none bg-[#fafafa] grid-bg-dots ${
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
        className="absolute origin-top-left"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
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
                d={getConnectorPath(parent, node, lineType)}
                fill="none"
                stroke={node.lineColor || '#94a3b8'}
                strokeWidth={node.lineWidth || 2}
                strokeDasharray={
                  node.lineStyle === 'dashed'
                    ? '6,6'
                    : node.lineStyle === 'dotted'
                    ? '2,4'
                    : 'none'
                }
              />
            );
          })}
        </svg>

        {nodes.map(node => {
          const isSelected = node.id === selectedNodeId;
          const isRoot = node.parentId === null;
          const size = measureTopic(node);

          return (
            <div
              key={node.id}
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
                  ${isSelected ? 'scale-105 selected-node-pulse border-blue-500' : 'hover:shadow-lg'}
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
                  borderColor: isSelected ? '#3B82F6' : node.borderColor,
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

              {/* Menu is a sibling of the drag target so it never inherits pointer capture */}
              {isSelected && (
                <div
                  className="node-action-menu absolute left-1/2 top-full mt-3 -translate-x-1/2 flex items-center bg-white border border-slate-200 shadow-xl rounded-full px-2 py-1.5 gap-1.5 z-50"
                  onPointerDown={stopMenuPointer}
                  onPointerUp={stopMenuPointer}
                >
                  <button
                    type="button"
                    onPointerDown={stopMenuPointer}
                    onClick={e => {
                      e.stopPropagation();
                      onAddChildNode(node.id);
                    }}
                    className="p-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-full transition-colors"
                    title="Adicionar Sub-nó"
                    aria-label="Adicionar Sub-nó"
                  >
                    <Plus size={16} />
                  </button>
                  <button
                    type="button"
                    onPointerDown={stopMenuPointer}
                    onClick={e => {
                      e.stopPropagation();
                      onStartEditing(node.id);
                    }}
                    className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-600 rounded-full transition-colors"
                    title="Editar Texto"
                    aria-label="Editar Texto"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    type="button"
                    onPointerDown={stopMenuPointer}
                    onClick={e => {
                      e.stopPropagation();
                      onOpenStylePanel(node.id);
                    }}
                    className="p-2 bg-violet-50 hover:bg-violet-100 text-violet-600 rounded-full transition-colors"
                    title="Estilo do Balão"
                    aria-label="Estilo do Balão"
                  >
                    <Palette size={16} />
                  </button>
                  {!isRoot && (
                    <button
                      type="button"
                      onPointerDown={stopMenuPointer}
                      onClick={e => {
                        e.stopPropagation();
                        onDeleteNode(node.id);
                      }}
                      className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-full transition-colors"
                      title="Excluir Nó"
                      aria-label="Excluir Nó"
                    >
                      <Trash size={16} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
