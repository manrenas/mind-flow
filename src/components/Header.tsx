import React from 'react';
import { GitCommit, HelpCircle, Menu, RotateCcw, RotateCw } from 'lucide-react';

interface HeaderProps {
  mapName: string;
  /** False when the browser does not let the app store anything */
  isPersistent: boolean;
  isSidebarOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onOpenSidebar: () => void;
  onRename: (name: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOrganize: () => void;
  onOpenHelp: () => void;
  /** Extra actions, shown between "Organizar" and "Ajuda" */
  children?: React.ReactNode;
}

export default function Header({
  mapName,
  isPersistent,
  isSidebarOpen,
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
    <header className="h-16 shrink-0 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3 shadow-sm z-30">
      
      {/* Left menu and title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenSidebar}
          className="p-2.5 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors cursor-pointer relative"
          title="Meus Mapas"
        >
          <Menu size={20} />
          {!isSidebarOpen && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-indigo-500 rounded-full animate-pulse md:hidden" />
          )}
        </button>

        {/* Editable Map Title input */}
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline text-[10px] font-black uppercase tracking-[0.14em] text-indigo-600 shrink-0">
              Mind Flow
            </span>
            <input
              type="text"
              value={mapName}
              onChange={(e) => onRename(e.target.value)}
              className="font-bold text-slate-800 text-sm md:text-base bg-transparent border-b border-transparent hover:border-slate-300 focus:border-indigo-500 focus:outline-none px-1 py-0.5 rounded transition-all max-w-[160px] md:max-w-[360px] truncate"
              placeholder="Nome do Mapa Mental"
              title="Clique para renomear este mapa"
            />
          </div>
          <span className="hidden md:block text-[10px] text-slate-400 font-medium px-1 mt-0.5">
            {isPersistent ? 'Guardado automaticamente neste navegador' : 'Nada fica guardado neste navegador'}
          </span>
        </div>
      </div>

      {/* Center-Right Quick Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Undo */}
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            canUndo ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Desfazer (Undo)"
        >
          <RotateCcw size={18} />
        </button>

        {/* Redo */}
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            canRedo ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Refazer (Redo)"
        >
          <RotateCw size={18} />
        </button>

        {/* Auto-Layout organizes the map beautifully */}
        <button
          onClick={onOrganize}
          className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Organizar layout automaticamente"
        >
          <GitCommit size={14} />
          <span className="hidden md:inline">Organizar</span>
        </button>

        {children}

        {/* Help Button */}
        <button
          onClick={onOpenHelp}
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          title="Ajuda"
        >
          <HelpCircle size={18} />
        </button>
      </div>
    </header>
  );
}
