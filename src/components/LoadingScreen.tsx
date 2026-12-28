import React from 'react';

export default function LoadingScreen() {
  return (
    <div className="flex w-screen h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3 text-slate-500">
        <div className="w-10 h-10 rounded-2xl bg-indigo-600 animate-pulse" />
        <p className="text-sm font-semibold tracking-wide">A carregar Mind Flow…</p>
      </div>
    </div>
  );
}
