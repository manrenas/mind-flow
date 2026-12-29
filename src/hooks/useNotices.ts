import { useCallback, useRef, useState } from 'react';

export interface Notice {
  id: string;
  tone: 'info' | 'error';
  text: string;
  /** Shown only when the user asks for them */
  details?: string[];
  actions?: { label: string; onClick: () => void }[];
  /** Closes by itself after this time: only when nothing is lost by not reading it */
  seconds?: number;
}

/** Messages of the app to the user, on top of the map, instead of `alert`. */
export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const countRef = useRef(0);

  const dismiss = useCallback((id: string) => setNotices(prev => prev.filter(n => n.id !== id)), []);

  /** A notice with the id of one that is open takes its place. */
  const notify = useCallback((notice: Omit<Notice, 'id'> & { id?: string }) => {
    const id = notice.id ?? `aviso-${++countRef.current}`;
    setNotices(prev => [...prev.filter(n => n.id !== id), { ...notice, id }]);
  }, []);

  return { notices, notify, dismiss };
}
