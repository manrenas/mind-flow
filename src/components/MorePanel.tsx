import React from 'react';
import { Copy, FileImage, HelpCircle, Shapes, Upload } from 'lucide-react';
import { MindMap } from '../types';
import { downloadMap, exportToPNG, exportToSVG } from '../utils/export';
import { listButton } from './controls';
import { LineTypeControl, LineTypeControlProps, ZoomControl, ZoomControlProps } from './MapControls';
import Panel from './Panel';

interface MorePanelProps extends LineTypeControlProps, ZoomControlProps {
  map: MindMap;
  onImport: () => void;
  onExportError: () => void;
  onOpenHelp: () => void;
  onClose: () => void;
}

/** Files, and what has no place of its own in the top nor in the bottom bar. */
export default function MorePanel({ map, onImport, onExportError, onOpenHelp, onClose, lineType, onChangeLineType, ...zoom }: MorePanelProps) {
  const items = [
    { label: 'Exportar imagem (PNG)', Icon: FileImage, onClick: () => exportToPNG(map).catch(onExportError) },
    { label: 'Exportar vetor (SVG)', Icon: Shapes, onClick: () => exportToSVG(map) },
    { label: 'Exportar cópia (JSON)', Icon: Copy, onClick: () => downloadMap(map) },
    { label: 'Importar mapa', Icon: Upload, onClick: onImport },
    { label: 'Ajuda', Icon: HelpCircle, onClick: onOpenHelp },
  ];

  return (
    <Panel title="Exportar e mais" onClose={onClose}>
      {items.map(({ label, Icon, onClick }) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            onClose();
            onClick();
          }}
          className={listButton}
        >
          <Icon size={18} className="shrink-0" />
          {label}
        </button>
      ))}
      {/* These two do not close the panel: the map changes behind it, and one tap may not be enough */}
      <div className="mt-2 px-1 space-y-1.5">
        <p className="px-2 text-sm font-semibold">Tipo de linha</p>
        <LineTypeControl lineType={lineType} onChangeLineType={onChangeLineType} />
        <div className="pl-2 flex items-center justify-between text-sm font-semibold">
          Zoom
          <ZoomControl {...zoom} />
        </div>
      </div>
    </Panel>
  );
}
