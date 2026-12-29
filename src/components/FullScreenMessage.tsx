import React from 'react';

interface FullScreenMessageProps {
  title: string;
  children: React.ReactNode;
  /** The first one is the main one */
  actions: { label: string; onClick: () => void }[];
}

/** Takes the place of the app when it cannot go on. */
export default function FullScreenMessage({ title, children, actions }: FullScreenMessageProps) {
  return (
    <main className="flex w-screen h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-xl p-6">
        <h1 className="text-lg font-bold text-slate-800">{title}</h1>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-600">{children}</div>
        <div className="mt-5 flex flex-col gap-2">
          {actions.map(({ label, onClick }, i) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`min-h-11 px-4 rounded-xl text-sm font-semibold cursor-pointer ${
                i === 0
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
