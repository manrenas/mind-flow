import React from 'react';
import { mainButton, plainButton } from './controls';
import Glass from './Glass';

interface FullScreenMessageProps {
  title: string;
  children: React.ReactNode;
  /** The first one is the main one */
  actions: { label: string; onClick: () => void }[];
}

/** Takes the place of the app when it cannot go on. */
export default function FullScreenMessage({ title, children, actions }: FullScreenMessageProps) {
  return (
    <main className="stage relative flex w-screen h-dvh items-center justify-center p-4">
      <Glass as="section" className="relative w-full max-w-md max-h-full overflow-y-auto p-6">
        <h1 className="font-title text-xl font-bold">{title}</h1>
        <div className="mt-2 space-y-2 text-sm leading-relaxed">{children}</div>
        <div className="mt-5 flex flex-col gap-1.5">
          {actions.map(({ label, onClick }, i) => (
            <button key={label} type="button" onClick={onClick} className={i === 0 ? mainButton : plainButton}>
              {label}
            </button>
          ))}
        </div>
      </Glass>
    </main>
  );
}
