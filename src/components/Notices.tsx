import React, { useEffect, useRef, useState } from 'react';
import { CircleAlert, Info, X } from 'lucide-react';
import { iconButton } from './controls';
import Glass from './Glass';
import { Notice } from '../hooks/useNotices';
import { useLeaving } from '../utils/motion';

const actionStyle = 'min-h-11 px-2.5 rounded-xl text-sm font-semibold underline underline-offset-4 hover:bg-soft cursor-pointer';

function NoticeCard({ notice, onDismiss }: { notice: Notice; onDismiss: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null);
  useLeaving(ref, true);
  const [areDetailsOpen, setAreDetailsOpen] = useState(false);
  const { id, tone, text, details = [], actions = [], seconds } = notice;

  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => onDismiss(id), seconds * 1000);
    return () => clearTimeout(timer);
  }, [notice]);

  const Icon = tone === 'error' ? CircleAlert : Info;
  return (
    <Glass
      ref={ref}
      data-testid="notice"
      role={tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto p-3 flex gap-2.5 enter-notice"
    >
      <Icon size={18} className={`mt-0.5 shrink-0 ${tone === 'error' ? 'p-0.5 box-content -m-0.5 rounded-full bg-danger text-on-danger' : ''}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-snug break-words">{text}</p>
        {areDetailsOpen && (
          <ul className="mt-1.5 text-xs list-disc pl-4 space-y-0.5 max-h-40 overflow-y-auto">
            {details.map((detail, i) => (
              <li key={i} className="break-words">{detail}</li>
            ))}
          </ul>
        )}
        {(details.length > 0 || actions.length > 0) && (
          <div className="mt-1 -ml-2.5 flex flex-wrap">
            {details.length > 0 && (
              <button type="button" aria-expanded={areDetailsOpen} onClick={() => setAreDetailsOpen(!areDetailsOpen)} className={actionStyle}>
                {areDetailsOpen ? 'Esconder detalhes' : 'Ver detalhes'}
              </button>
            )}
            {actions.map(({ label, onClick }) => (
              <button key={label} type="button" onClick={onClick} className={actionStyle}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="Fechar aviso"
        title="Fechar aviso"
        onClick={() => onDismiss(id)}
        className={`${iconButton} -m-1.5`}
      >
        <X size={16} />
      </button>
    </Glass>
  );
}

export default function Notices({ notices, onDismiss }: { notices: Notice[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed z-[120] top-[calc(max(.75rem,env(safe-area-inset-top))+3.75rem)] inset-x-3 mx-auto max-w-104 max-h-[60vh] overflow-y-auto p-3 -m-3 flex flex-col gap-2 pointer-events-none">
      {notices.map(notice => (
        <NoticeCard key={notice.id} notice={notice} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
