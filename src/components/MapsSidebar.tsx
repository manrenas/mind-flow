import React, { useState } from 'react';
import { MindMap } from '../types';
import { downloadOriginal } from '../utils/export';
import { DeletedMap, Original } from '../utils/mapStore';
import DeletedMaps from './DeletedMaps';
import { Plus, Search, Map, Trash, Copy, Calendar, Download, Folder, X } from 'lucide-react';

interface MapsSidebarProps {
  maps: MindMap[];
  activeMapId: string;
  /** What was kept of the maps that were repaired or could not be opened */
  originals: Original[];
  onSelectMap: (mapId: string) => void;
  onCreateNewMap: (name?: string) => void;
  onDuplicateMap: (mapId: string) => void;
  onDeleteMap: (mapId: string) => void;
  deletedMaps: DeletedMap[];
  onRestoreMap: (mapId: string) => void;
  onEraseMaps: (mapIds: string[]) => void;
  onClose: () => void;
}

export default function MapsSidebar({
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
}: MapsSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // Filter maps based on search query
  const filteredMaps = maps.filter(map =>
    map.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <div className="flex flex-col h-full pl-[env(safe-area-inset-left)] bg-slate-900 text-slate-100 shadow-2xl border-r border-slate-800">
      {/* Header */}
      <div className="p-5 lying:py-2 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-600 rounded-xl text-white">
            <Folder size={20} />
          </div>
          <div>
            <h2 className="font-bold text-base leading-tight">Mind Flow</h2>
            <span className="text-xs text-slate-400">Os meus mapas</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          title="Fechar"
          className="size-9 flex items-center justify-center text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Action: Create Map Button */}
      <div className="p-4">
        <button
          onClick={() => {
            onCreateNewMap();
            onClose();
          }}
          className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 active:scale-95 transition-all cursor-pointer"
        >
          <Plus size={18} />
          Criar novo mapa
        </button>
      </div>

      {/* Search Input */}
      <div className="px-4 mb-2">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Procurar mapas..."
            aria-label="Procurar mapas"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-700/50 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-slate-200 placeholder-slate-500 transition-colors"
          />
        </div>
      </div>

      {/* Maps List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1 touch-pan-y">
        {filteredMaps.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            Não há mapas com esse nome
          </div>
        ) : (
          filteredMaps.map(map => {
            const isActive = map.id === activeMapId;
            return (
              <div
                key={map.id}
                className={`
                  group rounded-xl p-3 flex flex-col gap-2 transition-all cursor-pointer active:scale-[0.99]
                  ${isActive 
                    ? 'bg-slate-800 border border-indigo-500 text-white' 
                    : 'hover:bg-slate-800/40 text-slate-300 hover:text-slate-100 border border-transparent'
                  }
                `}
                onClick={() => {
                  onSelectMap(map.id);
                  onClose();
                }}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Map size={18} className={`mt-0.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                    <span className="font-semibold text-sm leading-tight truncate">
                      {map.name}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800/30 gap-2">
                  <div className="flex items-center gap-1 text-xs text-slate-400 min-w-0">
                    <Calendar size={12} className="shrink-0" />
                    <span className="truncate">{formatDate(map.updatedAt)}</span>
                  </div>

                  <div className="flex items-center gap-1.5 any-pointer-fine:desk:opacity-0 any-pointer-coarse:opacity-100! group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateMap(map.id);
                      }}
                      aria-label={`Duplicar ${map.name}`}
                      className="size-8 flex items-center justify-center cursor-pointer text-slate-400 hover:text-indigo-400 hover:bg-slate-700/50 rounded transition-colors"
                      title="Duplicar mapa"
                    >
                      <Copy size={16} />
                    </button>
                    {maps.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMap(map.id);
                        }}
                        aria-label={`Eliminar ${map.name}`}
                        className="size-8 flex items-center justify-center cursor-pointer text-slate-400 hover:text-rose-500 hover:bg-slate-700/50 rounded transition-colors"
                        title="Eliminar mapa"
                      >
                        <Trash size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {deletedMaps.length > 0 && <DeletedMaps deleted={deletedMaps} onRestore={onRestoreMap} onErase={onEraseMaps} />}

        {originals.length > 0 && (
          <section className="pt-4 px-3" aria-label="Originais guardados">
            <h3 className="text-xs font-semibold text-slate-300">Originais guardados</h3>
            <p className="text-xs text-slate-400 mt-0.5 mb-2">
              Cópias dos mapas que estavam estragados, tal como estavam.
            </p>
            <ul className="space-y-2">
              {originals.map((original, i) => (
                <li key={i} className="rounded-xl bg-slate-800/50 p-3">
                  <p className="text-sm font-semibold leading-tight truncate">{original.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {original.createdAt && `${formatDate(original.createdAt)} · `}
                    {original.problems.join('; ')}
                  </p>
                  <button
                    onClick={() => downloadOriginal(original)}
                    aria-label={`Descarregar original de ${original.name}`}
                    className="mt-1 -ml-2 px-2 min-h-8 any-pointer-coarse:min-h-11 flex items-center gap-1.5 rounded-lg text-xs font-semibold text-indigo-300 hover:bg-slate-700/50 cursor-pointer"
                  >
                    <Download size={13} />
                    Descarregar original
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Footer Info */}
      <div className="lying:hidden p-4 border-t border-slate-800 bg-slate-950/40 text-center space-y-1">
        <span className="text-xs text-slate-500 font-medium tracking-wider uppercase block">
          Mind Flow v1.0.2
        </span>
        <span className="text-xs text-slate-400 block">
          Desenvolvido por <span className="text-slate-300 font-semibold">Renato Rocha</span>
        </span>
      </div>
    </div>
  );
}
