import React from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { MindMap } from '../types';

interface CanvasControlsProps {
  lineType: MindMap['lineType'];
  zoom: number;
  onChangeLineType: (type: MindMap['lineType']) => void;
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export default function CanvasControls({
  lineType,
  zoom,
  onChangeLineType,
  onFit,
  onZoomIn,
  onZoomOut,
}: CanvasControlsProps) {
  return (
    <div className="absolute left-4 bottom-4 flex flex-col gap-2 z-20 pointer-events-auto">
      {/* Connection Line Style Toggler */}
      <div className="bg-white/90 backdrop-blur border border-slate-200 rounded-xl p-1.5 shadow-md flex items-center gap-1">
        <span className="text-[10px] text-slate-400 font-bold px-1.5 uppercase">Linhas:</span>
        {(['curved', 'straight', 'orthogonal'] as const).map((style) => (
          <button
            key={`line-style-${style}`}
            onClick={() => onChangeLineType(style)}
            className={`px-2 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
              lineType === style
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {style === 'curved' ? 'Curva' : style === 'straight' ? 'Reta' : 'Grade'}
          </button>
        ))}
      </div>

      {/* Fit and zoom */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onFit}
          className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 p-2.5 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 text-xs font-semibold leading-4"
          title="Mostrar o mapa inteiro"
        >
          <Maximize size={16} />
          Ajustar
        </button>

        <div className="bg-white border border-slate-200 text-slate-700 rounded-xl shadow-md flex items-center divide-x divide-slate-100">
          <button
            onClick={onZoomOut}
            className="p-2.5 hover:bg-slate-50 rounded-l-xl cursor-pointer"
            title="Diminuir Zoom"
          >
            <Minus size={16} />
          </button>
          <span className="px-2.5 text-[10px] font-bold font-mono text-slate-500 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={onZoomIn}
            className="p-2.5 hover:bg-slate-50 rounded-r-xl cursor-pointer"
            title="Aumentar Zoom"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
