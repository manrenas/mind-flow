import { useEffect } from 'react';

interface Shortcuts {
  selectedNodeId: string | null;
  isModalOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onEscape: () => void;
  onAddChild: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function useShortcuts({
  selectedNodeId,
  isModalOpen,
  onUndo,
  onRedo,
  onEscape,
  onAddChild,
  onDelete,
}: Shortcuts) {
  // No dependency list: the handlers change on every render and must never be stale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEscape();
        return;
      }

      // A window is open: undo there is for its text, not for the map behind it
      if (isModalOpen) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        onUndo();
        return;
      }

      if (mod && ((key === 'z' && e.shiftKey) || key === 'y')) {
        e.preventDefault();
        onRedo();
        return;
      }

      if (isTypingTarget(e.target)) return;

      if (e.key === 'Tab' && selectedNodeId) {
        e.preventDefault();
        onAddChild(selectedNodeId);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeId) {
        e.preventDefault();
        onDelete(selectedNodeId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
}
