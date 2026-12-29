import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useLeaving } from '../utils/motion';
import { iconButton } from './controls';
import Glass from './Glass';

interface PanelProps {
  title: string;
  /** In a computer. In a phone it is always at the bottom or, on its side, at the right */
  side?: 'left' | 'right';
  /** In a phone, it leaves at least half of the screen for the map */
  isHalf?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  ref?: React.Ref<HTMLElement>;
}

/** A panel over the map. Only one is open at a time. */
export default function Panel({ title, side = 'right', isHalf, onClose, children, ref }: PanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  useLeaving(panelRef);
  useImperativeHandle(ref, () => panelRef.current!);
  // Whoever uses the keyboard goes back to where they were
  const openerRef = useRef(document.activeElement as HTMLElement | null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // In a computer it grows from the button that opened it
  useLayoutEffect(() => {
    const [panel, opener] = [panelRef.current!, openerRef.current];
    if (!opener || opener === document.body || !opener.isConnected) return;
    const { left, top, width, height } = opener.getBoundingClientRect();
    panel.style.setProperty('--origin-x', `${left + width / 2 - panel.offsetLeft}px`);
    panel.style.setProperty('--origin-y', `${top + height / 2 - panel.offsetTop}px`);
  }, []);
  useEffect(() => {
    const body = bodyRef.current;
    return () => {
      const focused = document.activeElement;
      if (!focused || focused === document.body || body?.parentElement?.contains(focused)) {
        openerRef.current?.focus?.({ preventScroll: true });
      }
    };
  }, []);

  return (
    <Glass
      as="aside"
      ref={panelRef}
      aria-label={title}
      data-covers="panel"
      style={{ '--r': '28px' } as React.CSSProperties}
      className={`absolute z-40 flex flex-col enter-panel
        phone:inset-x-3 phone:bottom-[max(.75rem,env(safe-area-inset-bottom))] ${isHalf ? 'phone:max-h-1/2' : 'phone:max-h-[min(72%,35rem)]'}
        lying:left-auto lying:right-[max(.75rem,env(safe-area-inset-right))] lying:top-3 lying:bottom-3 lying:w-82 lying:max-h-none
        desk:top-21 desk:w-84 desk:max-h-[calc(100%-6.5rem)] ${side === 'left' ? 'desk:left-3 [--origin-x:10%]' : 'desk:right-3'}`}
    >
      <div className="shrink-0 flex items-center justify-between pl-5 pr-2 pt-2">
        <h2 className="font-title font-bold text-lg truncate">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" title="Fechar" className={iconButton}>
          <X size={20} />
        </button>
      </div>
      <div ref={bodyRef} className="min-h-0 overflow-y-auto overscroll-contain px-3 desk:px-4.5 pt-1.5 pb-4">
        {children}
      </div>
    </Glass>
  );
}
