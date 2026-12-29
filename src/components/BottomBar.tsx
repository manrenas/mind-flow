import React from 'react';
import { ListTree, Maximize, Plus, Redo2, Undo2 } from 'lucide-react';
import Glass from './Glass';

interface BottomBarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAdd: () => void;
  onOrganize: () => void;
  onFit: () => void;
}

/** What is used most, within reach of the thumb. */
export default function BottomBar({ canUndo, canRedo, onUndo, onRedo, onAdd, onOrganize, onFit }: BottomBarProps) {
  const actions = [
    { label: 'Desfazer', Icon: Undo2, onClick: onUndo, isDisabled: !canUndo },
    { label: 'Refazer', Icon: Redo2, onClick: onRedo, isDisabled: !canRedo },
    { label: 'Adicionar', Icon: Plus, onClick: onAdd, isMain: true },
    { label: 'Organizar', Icon: ListTree, onClick: onOrganize },
    { label: 'Ajustar', Icon: Maximize, onClick: onFit, title: 'Mostrar o mapa inteiro' },
  ];

  return (
    <Glass
      as="nav"
      aria-label="Ações do mapa"
      style={{ '--r': '26px' } as React.CSSProperties}
      className="col-start-2 phone:w-full phone:max-w-[27.5rem] flex p-1.5 desk:gap-0.5 pointer-events-auto"
    >
      {actions.map(({ label, Icon, onClick, isDisabled, isMain, title }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={isDisabled}
          title={title ?? label}
          className={`phone:flex-1 min-w-0 desk:min-w-16.5 h-13.5 lying:h-11.5 desk:px-1 phone:tracking-tight flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-default ${
            isMain ? 'bg-accent text-on-accent shadow-md' : 'enabled:hover:bg-soft'
          }`}
        >
          <Icon size={20} />
          {label}
        </button>
      ))}
    </Glass>
  );
}
