import React from 'react';
import { Download } from 'lucide-react';
import FileActions, { FileActionsProps } from './FileActions';

interface ExportMenuProps extends Omit<FileActionsProps, 'onDone'> {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

export default function ExportMenu({ isOpen, onToggle, onClose, ...actions }: ExportMenuProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Exportar"
        aria-expanded={isOpen}
        title="Exportar ou importar"
        className="h-9 min-w-9 any-pointer-coarse:min-w-11 px-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
      >
        <Download size={16} />
        <span className="hidden @2xl:inline">Exportar</span>
      </button>

      {isOpen && (
        <div data-popover>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-scale-up">
            <FileActions {...actions} onDone={onClose} />
          </div>
        </div>
      )}
    </div>
  );
}
