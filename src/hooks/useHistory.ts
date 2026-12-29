import { useEffect, useRef, useState } from 'react';
import { MindMap } from '../types';

const MAX_SNAPSHOTS = 50;

export interface HistorySnapshot {
  activeId: string;
  maps: MindMap[];
}

/** Undo/redo stack. It only stores snapshots; the caller applies the ones it gets back. */
export function useHistory() {
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyRef = useRef(history);
  const historyIndexRef = useRef(historyIndex);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    historyIndexRef.current = historyIndex;
  }, [historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const reset = (snapshot: HistorySnapshot) => {
    historyRef.current = [snapshot];
    historyIndexRef.current = 0;
    setHistory([snapshot]);
    setHistoryIndex(0);
  };

  // Refs avoid stale closures: several changes may be recorded before the next render
  const record = (snapshot: HistorySnapshot) => {
    const nextHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    nextHistory.push(snapshot);

    if (nextHistory.length > MAX_SNAPSHOTS) {
      nextHistory.shift();
    }

    historyRef.current = nextHistory;
    historyIndexRef.current = nextHistory.length - 1;
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  };

  const moveTo = (index: number) => {
    setHistoryIndex(index);
    historyIndexRef.current = index;
    return history[index];
  };

  const undo = () => (canUndo ? moveTo(historyIndex - 1) : null);
  const redo = () => (canRedo ? moveTo(historyIndex + 1) : null);

  return { canUndo, canRedo, reset, record, undo, redo };
}
