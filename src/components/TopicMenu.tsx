import React, { useLayoutEffect, useRef } from 'react';
import { Pencil, Plus, Trash } from 'lucide-react';
import { MindMapNode, ViewportState } from '../types';
import { iconButton } from './controls';
import Glass from './Glass';
import type { MapMotion } from '../hooks/useMapMotion';
import { useLeaving } from '../utils/motion';
import { placeMenu, Screen } from '../utils/viewport';

interface TopicMenuProps {
  topic: MindMapNode;
  isHiddenInPhone: boolean;
  viewport: ViewportState;
  getScreen: () => Screen;
  motion: MapMotion;
  onAddChild: () => void;
  onEdit: () => void;
  onOpenStyle: () => void;
  onDelete: () => void;
}

/**
 * Actions of the selected topic. It lives outside the layer that zooms, so its size on
 * screen is always the same, and it stays inside the canvas wherever the topic is.
 */
export default function TopicMenu({ topic, isHiddenInPhone, viewport, getScreen, motion, onAddChild, onEdit, onOpenStyle, onDelete }: TopicMenuProps) {
  const menuRef = useRef<HTMLElement>(null);
  useLeaving(menuRef);
  const placeRef = useRef(() => {});

  // Its position needs its real size, so it is only set after rendering and before painting
  useLayoutEffect(() => {
    placeRef.current = () => {
      const menu = menuRef.current;
      if (!menu) return;
      const { x, y } = placeMenu(
        motion.getShown(topic),
        viewport,
        { width: menu.offsetWidth, height: menu.offsetHeight },
        getScreen()
      );
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
    };
    placeRef.current();
  });

  // The canvas also changes size without a render: window resized, phone rotated, panel opened
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => placeRef.current());
    motion.followRef.current = () => placeRef.current();
    observer.observe(menuRef.current!);
    observer.observe(menuRef.current!.parentElement!);
    return () => observer.disconnect(); // `followRef` may already be of the next menu, and this one does nothing
  }, []);

  const actions = [
    { label: 'Adicionar tópico', icon: <Plus size={20} />, onClick: onAddChild },
    { label: 'Editar texto', icon: <Pencil size={18} />, onClick: onEdit },
    {
      label: 'Estilo do tópico',
      icon: <span className="size-6 rounded-full ring-2 ring-pane outline-1 outline-offset-2 outline-line" style={{ backgroundColor: topic.color }} />,
      onClick: onOpenStyle,
    },
  ];
  if (topic.parentId !== null) {
    actions.push({ label: 'Eliminar tópico', icon: <Trash size={18} />, onClick: onDelete });
  }

  // The canvas must not take a press on the menu as the start of a drag
  const stopPointer = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <Glass
      ref={menuRef}
      className={`node-action-menu enter-menu absolute z-20 flex items-center p-1 gap-0.5 ${isHiddenInPhone ? 'phone:hidden' : ''}`}
      onPointerDown={stopPointer}
      onPointerUp={stopPointer}
    >
      {actions.map(({ label, icon, onClick }) => (
        <button key={label} type="button" onClick={onClick} className={iconButton} title={label} aria-label={label}>
          {icon}
        </button>
      ))}
    </Glass>
  );
}
