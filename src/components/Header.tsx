import React from 'react';
import type { SaveState } from '../hooks/useSaving';
import { GitCommit, HelpCircle, Menu, RotateCcw, RotateCw } from 'lucide-react';

interface HeaderProps {
  mapName: string;
  /** False when the browser does not let the app store anything */
  isPersistent: boolean;
  saveState: SaveState;
  canUndo: boolean;
  canRedo: boolean;
  onOpenSidebar: () => void;
  onRename: (name: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOrganize: () => void;
  onOpenHelp: () => void;
  /** The export menu in a computer, the "mais" menu in a phone */
  children?: React.ReactNode;
}

const SAVE_LABELS: Record<SaveState, string> = {
  saving: 'A guardar…',
  saved: 'Guardado neste navegador',
  error: 'Não foi possível guardar',
};

const iconButton =
  'size-9 shrink-0 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:text-slate-400 disabled:bg-transparent disabled:cursor-not-allowed';

/**
 * Top bar. The name takes the space that the buttons leave, and is cut when it does not fit.
 * In a phone only the menu, the name and "mais" stay here; the rest is in the bottom bar.
 */
export default function Header({
  mapName,
  isPersistent,
  saveState,
  canUndo,
  canRedo,
  onOpenSidebar,
  onRename,
  onUndo,
  onRedo,
  onOrganize,
  onOpenHelp,
  children,
}: HeaderProps) {
  return (
    <header className="h-16 shrink-0 bg-white border-b border-slate-200 px-1.5 desk:px-4 flex items-center gap-1 desk:gap-3 shadow-sm z-30">
      <button
        type="button"
        onClick={onOpenSidebar}
        className={`${iconButton} phone:size-11`}
        title="Os meus mapas"
        aria-label="Os meus mapas"
      >
        <Menu size={20} />
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="hidden @4xl:inline text-xs font-bold text-indigo-700 shrink-0">Mind Flow</span>
          <input
            type="text"
            value={mapName}
            onChange={e => onRename(e.target.value)}
            className="flex-1 min-w-0 w-full truncate font-bold text-slate-800 text-sm desk:text-base bg-transparent border-b border-transparent hover:border-slate-300 focus:border-indigo-500 focus:outline-none px-1 rounded"
            placeholder="Nome do mapa"
            title="Mudar o nome do mapa"
            aria-label="Nome do mapa"
          />
        </div>
        {/* The height is fixed, so that a change of state never moves the name */}
        <p data-testid="save-state" className={`h-4 px-1 text-xs leading-4 truncate ${
            isPersistent && saveState === 'error' ? 'font-semibold text-rose-700' : 'text-slate-500'
          }`}>
          {!isPersistent ? 'Nada fica guardado neste navegador' : SAVE_LABELS[saveState]}
        </p>
      </div>

      <div className="flex items-center gap-1 desk:gap-1.5 shrink-0">
        <div className="hidden desk:contents">
          <button type="button" onClick={onUndo} disabled={!canUndo} className={iconButton} title="Desfazer" aria-label="Desfazer">
            <RotateCcw size={18} />
          </button>
          <button type="button" onClick={onRedo} disabled={!canRedo} className={iconButton} title="Refazer" aria-label="Refazer">
            <RotateCw size={18} />
          </button>
          <button
            type="button"
            onClick={onOrganize}
            className="h-9 min-w-9 any-pointer-coarse:min-w-11 px-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            title="Organizar o mapa"
            aria-label="Organizar"
          >
            <GitCommit size={16} />
            <span className="hidden @2xl:inline">Organizar</span>
          </button>
        </div>

        {children}

        <button type="button" onClick={onOpenHelp} className={`${iconButton} phone:hidden`} title="Ajuda" aria-label="Ajuda">
          <HelpCircle size={18} />
        </button>
      </div>
    </header>
  );
}
