import React, { useLayoutEffect, useRef } from 'react';
import { textField } from './controls';

interface TopicTextProps {
  text: string;
  onChange: (text: string) => void;
}

/** The text of a topic, with its line breaks. It grows with them, up to four lines. */
export default function TopicText({ text, onChange }: TopicTextProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = fieldRef.current!;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  return (
    <textarea
      ref={fieldRef}
      rows={1}
      value={text}
      onChange={e => onChange(e.target.value)}
      className={`${textField} block py-2.5 leading-6 max-h-29 resize-none`}
      placeholder="Escreve o texto..."
      aria-label="Texto do tópico"
    />
  );
}
