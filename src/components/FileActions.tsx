import React from 'react';
import { Upload } from 'lucide-react';
import { MindMap } from '../types';
import { downloadMap, exportToPNG, exportToSVG } from '../utils/export';

export interface FileActionsProps {
  map: MindMap;
  onImport: () => void;
  onExportError: () => void;
  /** Called after any of the actions */
  onDone: () => void;
}

const itemStyle =
  'w-full h-9 px-4 text-left text-sm font-medium flex items-center gap-2.5 cursor-pointer';

/** Export and import, as items of a menu. */
export default function FileActions({ map, onImport, onExportError, onDone }: FileActionsProps) {
  const exportJSON = () =>
    downloadMap(map);

  const exports = [
    { label: 'Exportar imagem (PNG)', dot: 'bg-accent', onClick: () => exportToPNG(map).catch(onExportError) },
    { label: 'Exportar vetor (SVG)', dot: 'bg-accent', onClick: () => exportToSVG(map) },
    { label: 'Exportar cópia (JSON)', dot: 'bg-accent', onClick: exportJSON },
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
          className={`${itemStyle} text-ink hover:bg-soft`}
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
        className={`${itemStyle} text-ink hover:bg-soft`}
      >
        <Upload size={16} />
        Importar mapa
      </button>
    </>
  );
}
