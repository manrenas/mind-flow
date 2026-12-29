import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { MindMap } from '../types';
import { iconButton, Segmented } from './controls';

/** Controls that are on the canvas, where there is room for them, and always in the "mais" panel */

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
  return <Segmented label="Tipo de linha" options={LINE_TYPES} value={lineType} onChange={onChangeLineType} />;
}

export interface ZoomControlProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function ZoomControl({ zoom, onZoomIn, onZoomOut }: ZoomControlProps) {
  return (
    <div role="group" aria-label="Zoom" className="flex items-center">
      <button type="button" onClick={onZoomOut} className={iconButton} title="Diminuir zoom" aria-label="Diminuir zoom">
        <Minus size={18} />
      </button>
      <span className="min-w-12 text-xs font-semibold tabular-nums text-center">{Math.round(zoom * 100)}%</span>
      <button type="button" onClick={onZoomIn} className={iconButton} title="Aumentar zoom" aria-label="Aumentar zoom">
        <Plus size={18} />
      </button>
    </div>
  );
}
