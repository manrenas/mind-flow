import React from 'react';
import { GitCommit, Maximize, Plus, RotateCcw, RotateCw } from 'lucide-react';

interface BottomBarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAdd: () => void;
  onOrganize: () => void;
  onFit: () => void;
}

/** What is used most, within reach of the thumb. Only on narrow screens. */
export default function BottomBar({ canUndo, canRedo, onUndo, onRedo, onAdd, onOrganize, onFit }: BottomBarProps) {
  const actions = [
    { label: 'Desfazer', Icon: RotateCcw, onClick: onUndo, isDisabled: !canUndo },
    { label: 'Refazer', Icon: RotateCw, onClick: onRedo, isDisabled: !canRedo },
    { label: 'Adicionar', Icon: Plus, onClick: onAdd, isMain: true },
    { label: 'Organizar', Icon: GitCommit, onClick: onOrganize },
    { label: 'Ajustar', Icon: Maximize, onClick: onFit },
  ];

  return (
    <nav
      aria-label="Ações do mapa"
      className="desk:hidden shrink-0 grid grid-cols-5 bg-white border-t border-slate-200 px-1 pb-[env(safe-area-inset-bottom)]"
    >
      {actions.map(({ label, Icon, onClick, isDisabled, isMain }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={isDisabled}
          className={`h-16 lying:h-12 min-w-0 flex flex-col lying:flex-row items-center justify-center gap-1 lying:gap-2 rounded-xl text-xs font-semibold transition-colors active:bg-slate-100 disabled:text-slate-400 disabled:active:bg-transparent ${
            isMain ? 'text-indigo-700' : 'text-slate-600'
          }`}
        >
          <span className={`flex items-center justify-center h-7 ${isMain ? 'w-12 rounded-full bg-indigo-600 text-white' : ''}`}>
            <Icon size={20} />
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
