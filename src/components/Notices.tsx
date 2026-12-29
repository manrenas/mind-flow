import React, { useEffect, useState } from 'react';
import { CircleAlert, Info, X } from 'lucide-react';
import { Notice } from '../hooks/useNotices';

const BRIEF_MS = 5000;

const actionStyle = 'min-h-8 any-pointer-coarse:min-h-11 px-2.5 rounded-lg text-xs font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer';

function NoticeCard({ notice, onDismiss }: { notice: Notice; onDismiss: (id: string) => void }) {
  const [areDetailsOpen, setAreDetailsOpen] = useState(false);
  const { id, tone, text, details = [], actions = [], isBrief } = notice;

  useEffect(() => {
    if (!isBrief) return;
    const timer = setTimeout(() => onDismiss(id), BRIEF_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const Icon = tone === 'error' ? CircleAlert : Info;
  return (
    <div
      data-testid="notice"
      role={tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-3 flex gap-2.5 text-slate-800 animate-fade-in"
    >
      <Icon size={18} className={`mt-0.5 shrink-0 ${tone === 'error' ? 'text-rose-600' : 'text-indigo-600'}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-snug break-words">{text}</p>
        {areDetailsOpen && (
          <ul className="mt-1.5 text-xs text-slate-600 list-disc pl-4 space-y-0.5 max-h-40 overflow-y-auto">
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
        className="size-8 any-pointer-coarse:size-11 -m-1 shrink-0 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
      >
        <X size={16} />
      </button>
    </div>
  );
}

export default function Notices({ notices, onDismiss }: { notices: Notice[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed top-14 inset-x-0 p-4 sm:left-auto sm:w-104 z-[120] max-h-[60vh] overflow-y-auto flex flex-col gap-2 pointer-events-none">
      {notices.map(notice => (
        <NoticeCard key={notice.id} notice={notice} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
