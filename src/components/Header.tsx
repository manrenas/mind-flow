import React from 'react';
import { Download, Ellipsis, HelpCircle, Menu, Palette } from 'lucide-react';
import type { SaveState } from '../hooks/useSaving';
import { iconButton } from './controls';
import Glass from './Glass';

export type PanelName = 'maps' | 'style' | 'look' | 'more';

interface HeaderProps {
  mapName: string;
  /** False when the browser does not let the app store anything */
  isPersistent: boolean;
  saveState: SaveState;
  openPanel: PanelName | null;
  onTogglePanel: (panel: PanelName) => void;
  onRename: (name: string) => void;
  onOpenHelp: () => void;
}

const SAVE_LABELS: Record<SaveState, string> = {
  saving: 'A guardar…',
  saved: 'Guardado neste navegador',
  error: 'Não foi possível guardar',
};

/** Top bar, over the map. The name takes the space that the buttons leave, and is cut when it does not fit. */
export default function Header({ mapName, isPersistent, saveState, openPanel, onTogglePanel, onRename, onOpenHelp }: HeaderProps) {
  const isMoreOpen = openPanel === 'more';
  return (
    <header
      data-covers="top"
      className={`absolute z-30 top-[max(.75rem,env(safe-area-inset-top))] left-[max(.75rem,env(safe-area-inset-left))] right-[max(.75rem,env(safe-area-inset-right))] ${
        openPanel ? 'lying:right-[calc(22rem+env(safe-area-inset-right))]' : ''
      } flex justify-between gap-2.5 pointer-events-none *:pointer-events-auto`}
    >
      <Glass className="phone:flex-1 min-w-0 desk:w-96 flex items-center p-1">
        <button
          type="button"
          onClick={() => onTogglePanel('maps')}
          aria-expanded={openPanel === 'maps'}
          className={iconButton}
          title="Os meus mapas"
          aria-label="Os meus mapas"
        >
          <Menu size={20} />
        </button>
        <div className="relative flex-1 min-w-0 pr-2">
          <input
            type="text"
            value={mapName}
            onChange={e => onRename(e.target.value)}
            className="block w-full h-11 pb-4 px-2 truncate font-title font-bold text-base bg-transparent rounded-lg select-text"
            placeholder="Nome do mapa"
            title="Mudar o nome do mapa"
            aria-label="Nome do mapa"
          />
          {/* Under the name, inside the field: a change of state never moves anything */}
          <p data-testid="save-state" className="absolute left-2 right-4 bottom-0.5 h-4 text-xs leading-4 truncate text-muted pointer-events-none">
            {!isPersistent ? (
              'Nada fica guardado neste navegador'
            ) : saveState === 'error' ? (
              <span className="px-1.5 rounded bg-danger text-on-danger font-semibold">{SAVE_LABELS.error}</span>
            ) : (
              SAVE_LABELS[saveState]
            )}
          </p>
        </div>
      </Glass>

      <Glass className="shrink-0 flex items-center p-1">
        <button
          type="button"
          onClick={() => onTogglePanel('look')}
          aria-expanded={openPanel === 'look'}
          className={iconButton}
          title="Aparência"
          aria-label="Aparência"
        >
          <Palette size={20} />
        </button>
        <button
          type="button"
          onClick={() => onTogglePanel('more')}
          aria-expanded={isMoreOpen}
          title="Exportar ou importar"
          className="hidden desk:flex h-11 px-3 items-center gap-2 rounded-2xl text-sm font-semibold hover:bg-soft transition-colors cursor-pointer"
        >
          <Download size={18} />
          Exportar
        </button>
        <button
          type="button"
          onClick={() => onTogglePanel('more')}
          aria-expanded={isMoreOpen}
          title="Mais opções"
          aria-label="Mais opções"
          className={`${iconButton} desk:hidden`}
        >
          <Ellipsis size={20} />
        </button>
        <button type="button" onClick={onOpenHelp} className={`${iconButton} phone:hidden`} title="Ajuda" aria-label="Ajuda">
          <HelpCircle size={20} />
        </button>
      </Glass>
    </header>
  );
}
