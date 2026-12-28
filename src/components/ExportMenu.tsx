import React, { useRef } from 'react';
import { Download, Upload } from 'lucide-react';
import { MindMap } from '../types';
import { downloadFile, exportToPNG, exportToSVG } from '../utils/export';

interface ExportMenuProps {
  map: MindMap;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export default function ExportMenu({ map, isOpen, onToggle, onClose, onImport }: ExportMenuProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportJSON = () => {
    const content = JSON.stringify(map, null, 2);
    const sanitizedFilename = map.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') || 'mapa_mental';
    downloadFile(content, `${sanitizedFilename}.json`, 'application/json');
    onClose();
  };

  return (
    <>
      <div className="relative">
        <button
          onClick={onToggle}
          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
        >
          <Download size={14} />
          <span>Exportar</span>
        </button>

        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={onClose} />
            <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-scale-up">
              <button
                onClick={() => {
                  exportToPNG(map);
                  onClose();
                }}
                className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-50 text-xs font-medium flex items-center gap-2"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Baixar como Imagem PNG
              </button>
              <button
                onClick={() => {
                  exportToSVG(map);
                  onClose();
                }}
                className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-50 text-xs font-medium flex items-center gap-2"
              >
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                Baixar como Vetor SVG
              </button>
              <button
                onClick={handleExportJSON}
                className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-50 text-xs font-medium flex items-center gap-2"
              >
                <span className="w-2 h-2 rounded-full bg-purple-500" />
                Salvar Backup (.JSON)
              </button>
              <div className="h-px bg-slate-100 my-1" />
              <button
                onClick={() => {
                  fileInputRef.current?.click();
                  onClose();
                }}
                className="w-full text-left px-4 py-2 text-indigo-600 hover:bg-indigo-50 text-xs font-semibold flex items-center gap-2"
              >
                <Upload size={12} />
                Importar Backup
              </button>
            </div>
          </>
        )}
      </div>

      {/* Hidden file input for import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={onImport}
        accept=".json"
        className="hidden"
      />
    </>
  );
}
