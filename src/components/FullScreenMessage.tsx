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
    <main className="flex w-screen h-screen items-center justify-center bg-soft p-4">
      <div className="w-full max-w-md bg-pane border border-line rounded-3xl shadow-xl p-6">
        <h1 className="text-lg font-bold text-ink">{title}</h1>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink">{children}</div>
        <div className="mt-5 flex flex-col gap-2">
          {actions.map(({ label, onClick }, i) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`min-h-11 px-4 rounded-xl text-sm font-semibold cursor-pointer ${
                i === 0
                  ? 'bg-accent hover:bg-accent text-on-accent'
                  : 'border border-line text-ink hover:bg-soft'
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
