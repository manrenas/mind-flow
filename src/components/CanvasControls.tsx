import React from 'react';
import { Maximize } from 'lucide-react';
import { LineTypeControl, LineTypeControlProps, ZoomControl, ZoomControlProps } from './MapControls';

interface CanvasControlsProps extends LineTypeControlProps, ZoomControlProps {
  onFit: () => void;
  ref: React.Ref<HTMLDivElement>;
}

const boxStyle = 'bg-white border border-slate-200 rounded-xl shadow-md';

/** Floating controls of the canvas. In a phone they are in the bottom bar and the "mais" menu. */
export default function CanvasControls({ ref, lineType, onChangeLineType, onFit, ...zoom }: CanvasControlsProps) {
  return (
    <div ref={ref} className="absolute left-4 bottom-4 hidden desk:flex flex-col items-start gap-2 z-20">
      <div className={`${boxStyle} p-1 flex items-center gap-1`}>
        <span className="text-xs text-slate-500 font-semibold px-1.5">Linhas</span>
        <LineTypeControl lineType={lineType} onChangeLineType={onChangeLineType} />
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onFit}
          className={`${boxStyle} h-9.5 px-3 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold`}
          title="Mostrar o mapa inteiro"
        >
          <Maximize size={16} />
          Ajustar
        </button>
        <div className={boxStyle}>
          <ZoomControl {...zoom} />
        </div>
      </div>
    </div>
  );
}
