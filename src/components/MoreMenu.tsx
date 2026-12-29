import React from 'react';
import { Ellipsis, HelpCircle } from 'lucide-react';
import FileActions, { FileActionsProps } from './FileActions';
import { LineTypeControl, LineTypeControlProps, ZoomControl, ZoomControlProps } from './MapControls';

interface MoreMenuProps extends Omit<FileActionsProps, 'onDone'>, LineTypeControlProps, ZoomControlProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onOpenHelp: () => void;
}

/** In a phone, everything that has no place in the top nor in the bottom bar. */
export default function MoreMenu({
  isOpen,
  onToggle,
  onClose,
  onOpenHelp,
  lineType,
  onChangeLineType,
  zoom,
  onZoomIn,
  onZoomOut,
  ...files
}: MoreMenuProps) {
  return (
    <div className="relative md:hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Mais opções"
        aria-expanded={isOpen}
        title="Mais opções"
        className="size-11 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
      >
        <Ellipsis size={20} />
      </button>

      {isOpen && (
        <div data-popover>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <div className="absolute right-0 mt-1 w-72 max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 divide-y divide-slate-100 animate-scale-up">
            <div className="pb-2">
              <FileActions {...files} onDone={onClose} />
            </div>
            {/* These two do not close the menu: the map changes behind it, and one tap may not be enough */}
            <div className="px-4 py-2">
              <p className="text-xs font-semibold text-slate-500 mb-1">Tipo de linha</p>
              <LineTypeControl lineType={lineType} onChangeLineType={onChangeLineType} />
            </div>
            <div className="px-4 py-2 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">Zoom</span>
              <div className="w-44 border border-slate-200 rounded-xl">
                <ZoomControl zoom={zoom} onZoomIn={onZoomIn} onZoomOut={onZoomOut} />
              </div>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHelp();
                }}
                className="w-full min-h-9 px-4 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
              >
                <HelpCircle size={16} />
                Ajuda
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
