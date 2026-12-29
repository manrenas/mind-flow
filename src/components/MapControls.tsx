import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { MindMap } from '../types';

/** Controls that appear on the canvas in a computer, and in the "mais" menu in a phone */

export interface LineTypeControlProps {
  lineType: MindMap['lineType'];
  onChangeLineType: (type: MindMap['lineType']) => void;
}

const LINE_TYPES = [
  { id: 'curved', label: 'Curva' },
  { id: 'straight', label: 'Reta' },
  { id: 'orthogonal', label: 'Grade' },
] as const;

export function LineTypeControl({ lineType, onChangeLineType }: LineTypeControlProps) {
  return (
    <div role="group" aria-label="Tipo de linha" className="flex items-center gap-1">
      {LINE_TYPES.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChangeLineType(id)}
          aria-pressed={lineType === id}
          className={`flex-1 h-7 px-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            lineType === id ? 'bg-accent text-on-accent' : 'text-ink hover:bg-soft'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export interface ZoomControlProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function ZoomControl({ zoom, onZoomIn, onZoomOut }: ZoomControlProps) {
  const buttonStyle = 'size-9 flex items-center justify-center text-ink hover:bg-soft cursor-pointer';
  return (
    <div role="group" aria-label="Zoom" className="flex items-center divide-x divide-line">
      <button type="button" onClick={onZoomOut} className={`${buttonStyle} rounded-l-xl`} title="Diminuir zoom" aria-label="Diminuir zoom">
        <Minus size={16} />
      </button>
      <span className="flex-1 min-w-14 text-xs font-semibold tabular-nums text-ink text-center">
        {Math.round(zoom * 100)}%
      </span>
      <button type="button" onClick={onZoomIn} className={`${buttonStyle} rounded-r-xl`} title="Aumentar zoom" aria-label="Aumentar zoom">
        <Plus size={16} />
      </button>
    </div>
  );
}
