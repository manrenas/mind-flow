import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { mainButton, plainButton, textField } from './controls';
import Modal from './Modal';

interface EditTopicModalProps {
  text: string;
  /** The topic was just created: its text is only an example, to write over */
  isNew: boolean;
  onChangeText: (text: string) => void;
  onSave: () => void;
  onClose: () => void;
}

const EMOJIS = ['💡', '🚀', '📊', '💻', '🎯', '🎨', '📢', '✉️', '👥', '🌈', '⚛️', '📝', '🌟', '❤️', '🔥'];

export default function EditTopicModal({ text, isNew, onChangeText, onSave, onClose }: EditTopicModalProps) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (isNew) textRef.current?.select();
  }, []);

  return (
    <Modal
      label="Texto do tópico"
      title="Editar texto do tópico"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={`ml-auto ${plainButton}`}>
            Cancelar
          </button>
          <button type="button" onClick={onSave} className={mainButton}>
            <Check size={16} />
            Guardar
          </button>
        </>
      }
    >
      <textarea
        ref={textRef}
        value={text}
        onChange={e => onChangeText(e.target.value)}
        className={`${textField} block h-24 py-3 resize-none`}
        placeholder="Escreve o texto do tópico..."
        aria-label="Texto do tópico"
        autoFocus
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSave();
          }
        }}
      />

      <p className="mt-3 mb-1 text-sm font-semibold">Juntar um emoji</p>
      <div className="flex flex-wrap gap-0.5">
        {EMOJIS.map(emoji => (
          <button
            key={emoji}
            type="button"
            onClick={() => onChangeText(`${emoji} ${text}`)}
            aria-label={`Juntar ${emoji}`}
            className="size-11 flex items-center justify-center rounded-xl text-lg hover:bg-soft cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </Modal>
  );
}
