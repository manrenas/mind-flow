import React from 'react';
import { Upload } from 'lucide-react';
import { MindMap } from '../types';
import { downloadFile, exportToPNG, exportToSVG, toFilename } from '../utils/export';

export interface FileActionsProps {
  map: MindMap;
  onImport: () => void;
  onExportError: () => void;
  /** Called after any of the actions */
  onDone: () => void;
}

const itemStyle =
  'w-full min-h-9 px-4 text-left text-sm font-medium flex items-center gap-2.5 cursor-pointer';

/** Export and import, as items of a menu. */
export default function FileActions({ map, onImport, onExportError, onDone }: FileActionsProps) {
  const exportJSON = () =>
    downloadFile(JSON.stringify(map, null, 2), `${toFilename(map.name)}.json`, 'application/json');

  const exports = [
    { label: 'Exportar imagem (PNG)', dot: 'bg-emerald-500', onClick: () => exportToPNG(map).catch(onExportError) },
    { label: 'Exportar vetor (SVG)', dot: 'bg-blue-500', onClick: () => exportToSVG(map) },
    { label: 'Exportar cópia (JSON)', dot: 'bg-purple-500', onClick: exportJSON },
  ];

  return (
    <>
      {exports.map(({ label, dot, onClick }) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            onClick();
            onDone();
          }}
          className={`${itemStyle} text-slate-700 hover:bg-slate-50`}
        >
          <span className={`w-2 h-2 mx-1 rounded-full ${dot}`} />
          {label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          onImport();
          onDone();
        }}
        className={`${itemStyle} text-indigo-700 hover:bg-indigo-50`}
      >
        <Upload size={16} />
        Importar mapa
      </button>
    </>
  );
}
