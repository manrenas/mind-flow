import { useEffect, useRef, useState } from 'react';
import { MindMap } from '../types';
import { downloadMap } from '../utils/export';
import { saveIndex, saveMap } from '../utils/mapStore';
import { describeSaveError, SAVE_ERROR_ID } from '../utils/messages';
import type { Notice } from './useNotices';

export type SaveState = 'saved' | 'saving' | 'error';

/** The maps are written when the changes stop for this long… */
const QUIET_MS = 500;
/** …and never later than this after the first one, in a long drag for example */
const MAX_WAIT_MS = 2000;

interface SavingOptions {
  storage: Storage;
  getMaps: () => MindMap[];
  notify: (notice: Omit<Notice, 'id'> & { id?: string }) => void;
  dismiss: (id: string) => void;
}

/** When the maps are written to the storage, and what became of it. */
export function useSaving({ storage, getMaps, notify, dismiss }: SavingOptions) {
  const [saveState, setSaveState] = useState<SaveState>('saved');
  /** Maps with changes that are not in the storage */
  const unsavedRef = useRef(new Set<string>());
  const waitRef = useRef<{ since: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const hasFailedRef = useRef(false);

  /** Writes now what is waiting, and what failed before. Returns false if something did not fit. */
  const flush = (): boolean => {
    if (!waitRef.current && !hasFailedRef.current) return true;
    clearTimeout(waitRef.current?.timer);
    waitRef.current = null;

    const maps = getMaps();
    let failed: MindMap | undefined;
    let error: unknown;
    maps.filter(m => unsavedRef.current.has(m.id)).forEach(m => {
      try {
        saveMap(storage, m);
        unsavedRef.current.delete(m.id);
      } catch (e) {
        failed ??= m;
        error = e;
      }
    });
    try {
      saveIndex(storage, maps);
    } catch (e) {
      error ??= e;
    }

    if (error) {
      console.error('Failed saving to localStorage', error);
      // Once is enough: the top bar goes on saying it
      if (!hasFailedRef.current) {
        // The map as it is when the user downloads it, not as it was now
        const id = (failed ?? maps[0]).id;
        notify(describeSaveError(() => downloadMap(getMaps().find(m => m.id === id) ?? failed ?? maps[0])));
      }
    } else if (hasFailedRef.current) {
      dismiss(SAVE_ERROR_ID);
    }
    hasFailedRef.current = !!error;
    setSaveState(error ? 'error' : 'saved');
    return !error;
  };

  // The timer and the page events must not call the version of an old render
  const flushRef = useRef(flush);
  flushRef.current = flush;

  /** These maps changed: they will be written soon. */
  const saveSoon = (mapIds: string[]) => {
    mapIds.forEach(id => unsavedRef.current.add(id));
    const since = waitRef.current?.since ?? Date.now();
    clearTimeout(waitRef.current?.timer);
    const wait = Math.max(0, Math.min(QUIET_MS, since + MAX_WAIT_MS - Date.now()));
    waitRef.current = { since, timer: setTimeout(() => flushRef.current(), wait) };
    if (!hasFailedRef.current) setSaveState('saving');
  };

  useEffect(() => {
    // In a phone the page may be closed from here on without any other warning
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushRef.current();
    };
    const handlePageHide = () => void flushRef.current();
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!flushRef.current()) e.preventDefault();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  return { saveState, unsaved: unsavedRef.current, saveSoon, flush };
}
