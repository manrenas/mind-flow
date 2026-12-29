import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { iconButton } from './controls';
import { useLeaving } from '../utils/motion';
import Glass from './Glass';

interface ModalProps {
  /** For who does not see the screen, when it is not the same as the title */
  label?: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}

/** A window that has to be closed before going back to the map. */
export default function Modal({ label, title, onClose, children, footer }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLeaving(ref);

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label ?? title} className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-scrim enter-fade" onClick={onClose} />
      <Glass
        style={{ '--r': '28px' } as React.CSSProperties}
        className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col enter-window"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 pl-6 pr-3 pt-3 lying:pt-1.5">
          <h3 className="font-title font-bold text-lg">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" title="Fechar" className={iconButton}>
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-6 py-3 lying:py-2">{children}</div>
        <div className="shrink-0 flex items-center gap-2.5 px-6 pt-2 pb-5 lying:pb-2.5">{footer}</div>
      </Glass>
    </div>
  );
}
