import React from 'react';
import Glass from './Glass';

export default function LoadingScreen() {
  return (
    <div className="stage relative flex w-screen h-dvh items-center justify-center">
      <Glass className="relative flex items-center gap-3 px-5 py-4">
        <div className="size-5 rounded-lg bg-accent animate-pulse" />
        <p className="text-sm font-semibold">A carregar Mind Flow…</p>
      </Glass>
    </div>
  );
}
