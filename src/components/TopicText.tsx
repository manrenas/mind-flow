import React, { RefObject, useLayoutEffect, useRef } from 'react';
import { textField } from './controls';

const EMOJIS = ['💡', '🚀', '📊', '💻', '🎯', '🎨', '📢', '✉️', '👥', '🌈', '⚛️', '📝', '🌟', '❤️', '🔥'];

interface TopicTextProps {
  text: string;
  /** True when the user asked to write: the field takes the focus, once, with its text selected */
  isAskedRef: RefObject<boolean>;
  onChange: (text: string) => void;
  onConfirm: () => void;
}

/** The text of a topic, with its line breaks. The field grows with them, up to four lines. */
export default function TopicText({ text, isAskedRef, onChange, onConfirm }: TopicTextProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  /** The selection to give back after an emoji came in before the text */
  const selectionRef = useRef<[number, number] | null>(null);

  useLayoutEffect(() => {
    const field = fieldRef.current!;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  useLayoutEffect(() => {
    const field = fieldRef.current!;
    if (selectionRef.current) field.setSelectionRange(...selectionRef.current);
    selectionRef.current = null;
    if (!isAskedRef.current) return;
    isAskedRef.current = false;
    field.focus({ preventScroll: true });
    field.select();
  });

  const addEmoji = (emoji: string) => {
    const { selectionStart, selectionEnd } = fieldRef.current!;
    const shift = emoji.length + 1;
    selectionRef.current = [selectionStart + shift, selectionEnd + shift];
    onChange(`${emoji} ${text}`);
  };

  return (
    <>
      <textarea
        ref={fieldRef}
        rows={1}
        value={text}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          // While a letter is being composed, Enter only accepts it
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onConfirm();
        }}
        className={`${textField} block py-2.5 leading-6 max-h-29 resize-none`}
        placeholder="Escreve o texto..."
        aria-label="Texto do tópico"
      />
      <div role="group" aria-label="Juntar um emoji" className="flex overflow-x-auto overscroll-x-contain">
        {EMOJIS.map(emoji => (
          <button
            key={emoji}
            type="button"
            onMouseDown={e => e.preventDefault()} // the field keeps the focus, and the phone its keyboard
            onClick={() => addEmoji(emoji)}
            aria-label={`Juntar ${emoji}`}
            className="size-11 shrink-0 flex items-center justify-center rounded-xl text-lg hover:bg-soft cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </>
  );
}
