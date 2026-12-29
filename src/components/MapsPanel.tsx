import React, { useState } from 'react';
import { Copy, Download, Plus, Search, Trash } from 'lucide-react';
import { MindMap } from '../types';
import { downloadOriginal } from '../utils/export';
import { DeletedMap, Original } from '../utils/mapStore';
import { iconButton, mainButton, plainButton, textField } from './controls';
import DeletedMaps from './DeletedMaps';
import Panel from './Panel';

interface MapsPanelProps {
  maps: MindMap[];
  activeMapId: string;
  /** What was kept of the maps that were repaired or could not be opened */
  originals: Original[];
  onSelectMap: (mapId: string) => void;
  onCreateNewMap: () => void;
  onDuplicateMap: (mapId: string) => void;
  onDeleteMap: (mapId: string) => void;
  deletedMaps: DeletedMap[];
  onRestoreMap: (mapId: string) => void;
  onEraseMaps: (mapIds: string[]) => void;
  onClose: () => void;
}

function formatDate(text: string) {
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function MapsPanel({
  maps,
  activeMapId,
  originals,
  onSelectMap,
  onCreateNewMap,
  onDuplicateMap,
  onDeleteMap,
  deletedMaps,
  onRestoreMap,
  onEraseMaps,
  onClose,
}: MapsPanelProps) {
  const [query, setQuery] = useState('');
  const found = maps.filter(map => map.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <Panel title="Os meus mapas" side="left" onClose={onClose}>
      <button
        type="button"
        onClick={() => {
          onCreateNewMap();
          onClose();
        }}
        className={`w-full ${mainButton}`}
      >
        <Plus size={18} />
        Criar novo mapa
      </button>

      <div className="relative mt-2.5">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          type="text"
          placeholder="Procurar mapas..."
          aria-label="Procurar mapas"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className={`${textField} pl-10`}
        />
      </div>

      {found.length === 0 && <p className="py-6 text-center text-sm text-muted">Não há mapas com esse nome</p>}
      <ul className="mt-2.5 space-y-1">
        {found.map(map => {
          const isActive = map.id === activeMapId;
          return (
            <li key={map.id} className={`flex items-center rounded-2xl ${isActive ? 'bg-field' : 'hover:bg-soft'}`}>
              <button
                type="button"
                aria-current={isActive || undefined}
                onClick={() => {
                  onSelectMap(map.id);
                  onClose();
                }}
                className="flex-1 min-w-0 min-h-13 pl-3 py-1.5 text-left cursor-pointer rounded-2xl"
              >
                <span className="block text-sm font-semibold truncate">{map.name}</span>
                <span className="block text-xs text-muted truncate">{formatDate(map.updatedAt)}</span>
              </button>
              <button
                type="button"
                onClick={() => onDuplicateMap(map.id)}
                aria-label={`Duplicar ${map.name}`}
                title="Duplicar mapa"
                className={iconButton}
              >
                <Copy size={16} />
              </button>
              {maps.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteMap(map.id)}
                  aria-label={`Eliminar ${map.name}`}
                  title="Eliminar mapa"
                  className={iconButton}
                >
                  <Trash size={16} />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {deletedMaps.length > 0 && <DeletedMaps deleted={deletedMaps} onRestore={onRestoreMap} onErase={onEraseMaps} />}

      {originals.length > 0 && (
        <section className="pt-4" aria-label="Originais guardados">
          <h3 className="px-3 text-sm font-semibold">Originais guardados</h3>
          <p className="px-3 text-xs text-muted mt-0.5 mb-2">Cópias dos mapas que estavam estragados, tal como estavam.</p>
          <ul className="space-y-2">
            {originals.map((original, i) => (
              <li key={i} className="rounded-2xl bg-soft p-3">
                <p className="text-sm font-semibold leading-tight truncate">{original.name}</p>
                <p className="text-xs text-muted mt-0.5">
                  {original.createdAt && `${formatDate(original.createdAt)} · `}
                  {original.problems.join('; ')}
                </p>
                <button
                  type="button"
                  onClick={() => downloadOriginal(original)}
                  aria-label={`Descarregar original de ${original.name}`}
                  className={`-ml-2 mt-1 ${plainButton} px-3`}
                >
                  <Download size={16} />
                  Descarregar original
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="pt-4 text-center text-xs text-muted">
        Mind Flow v1.0.2 · Desenvolvido por <span className="font-semibold">Renato Rocha</span>
      </p>
    </Panel>
  );
}
