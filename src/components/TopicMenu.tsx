import React, { useLayoutEffect, useRef } from 'react';
import { Edit3, Palette, Plus, Trash } from 'lucide-react';
import { MindMapNode, ViewportState } from '../types';
import { placeMenu, Screen } from '../utils/viewport';

interface TopicMenuProps {
  topic: MindMapNode;
  isHiddenInPhone: boolean;
  viewport: ViewportState;
  getScreen: () => Screen;
  onAddChild: () => void;
  onEdit: () => void;
  onOpenStyle: () => void;
  onDelete: () => void;
}

/**
 * Actions of the selected topic. It lives outside the layer that zooms, so its size on
 * screen is always the same, and it stays inside the canvas wherever the topic is.
 */
export default function TopicMenu({ topic, isHiddenInPhone, viewport, getScreen, onAddChild, onEdit, onOpenStyle, onDelete }: TopicMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const placeRef = useRef(() => {});

  // Its position needs its real size, so it is only set after rendering and before painting
  useLayoutEffect(() => {
    placeRef.current = () => {
      const menu = menuRef.current;
      if (!menu) return;
      const { x, y } = placeMenu(
        topic,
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
    observer.observe(menuRef.current!);
    observer.observe(menuRef.current!.parentElement!);
    return () => observer.disconnect();
  }, []);

  const actions = [
    { label: 'Adicionar tópico', Icon: Plus, onClick: onAddChild, colors: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600' },
    { label: 'Editar texto', Icon: Edit3, onClick: onEdit, colors: 'bg-amber-50 hover:bg-amber-100 text-amber-600' },
    { label: 'Estilo do tópico', Icon: Palette, onClick: onOpenStyle, colors: 'bg-violet-50 hover:bg-violet-100 text-violet-600' },
  ];
  if (topic.parentId !== null) {
    actions.push({ label: 'Eliminar tópico', Icon: Trash, onClick: onDelete, colors: 'bg-rose-50 hover:bg-rose-100 text-rose-600' });
  }

  // The canvas must not take a press on the menu as the start of a drag
  const stopPointer = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      ref={menuRef}
      className={`node-action-menu absolute z-20 flex items-center bg-white border border-slate-200 shadow-xl rounded-full px-2 py-1.5 gap-1.5 ${
        isHiddenInPhone ? 'max-md:hidden' : ''
      }`}
      onPointerDown={stopPointer}
      onPointerUp={stopPointer}
    >
      {actions.map(({ label, Icon, onClick, colors }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          className={`size-8 any-pointer-coarse:size-11 shrink-0 flex items-center justify-center rounded-full transition-colors ${colors}`}
          title={label}
          aria-label={label}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
