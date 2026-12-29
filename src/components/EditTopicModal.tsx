import React, { useEffect, useRef } from 'react';
import { Check, FileText, X } from 'lucide-react';

interface EditTopicModalProps {
  text: string;
  /** The topic was just created: its text is only an example, to write over */
  isNew: boolean;
  onChangeText: (text: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export default function EditTopicModal({ text, isNew, onChangeText, onSave, onClose }: EditTopicModalProps) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (isNew) textRef.current?.select();
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Texto do tópico" className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-scrim backdrop-blur-sm" 
        onClick={onClose}
      />
      <div className="bg-pane rounded-3xl w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden relative z-10 border border-line animate-scale-up">
        
        {/* Modal Header */}
        <div className="shrink-0 px-6 py-4 lying:py-1 border-b border-line flex justify-between items-center bg-soft">
          <h3 className="font-bold text-ink text-base flex items-center gap-2">
            <FileText size={18} className="text-ink" />
            Editar texto do tópico
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            title="Fechar"
            className="size-9 shrink-0 flex items-center justify-center rounded-full text-muted hover:bg-soft transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 lying:py-3 space-y-4 overflow-y-auto">
          <textarea
            value={text}
            onChange={(e) => onChangeText(e.target.value)}
            className="w-full h-24 p-3 border border-line rounded-2xl focus:outline-none focus:ring-2 focus:ring-accent font-medium text-ink bg-soft text-sm resize-none"
            placeholder="Escreve o texto do tópico..."
            aria-label="Texto do tópico"
            autoFocus
            ref={textRef}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSave();
              }
            }}
          />

          {/* Emoji Helper Palette */}
          <div>
            <span className="text-xs font-bold text-muted uppercase tracking-wider block mb-2">
              Juntar um emoji
            </span>
            <div className="flex flex-wrap gap-1.5">
              {['💡', '🚀', '📊', '💻', '🎯', '🎨', '📢', '✉️', '👥', '🌈', '⚛️', '📝', '🌟', '❤️', '🔥'].map((emoji) => (
                <button
                  key={`emoji-${emoji}`}
                  type="button"
                  onClick={() => onChangeText(`${emoji} ${text}`)}
                  aria-label={`Juntar ${emoji}`}
                  className="w-9 h-9 flex items-center justify-center bg-soft hover:bg-soft hover:scale-110 rounded-xl text-lg transition-all cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 px-6 py-4 lying:py-2 bg-soft border-t border-line flex justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 text-muted hover:text-ink font-semibold text-xs hover:bg-soft rounded-xl transition-all cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={onSave}
            className="px-5 py-2.5 bg-accent hover:bg-accent text-on-accent font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-lg  active:scale-95 transition-all cursor-pointer"
          >
            <Check size={14} />
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
