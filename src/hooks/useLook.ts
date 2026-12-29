import { useEffect, useState } from 'react';
import { applyLook, readLook, saveLook } from '../utils/look';
import type { Look } from '../utils/theme';

/** How the app looks. Every change is seen and kept at once. */
export function useLook() {
  const [look, setLook] = useState(readLook);
  useEffect(() => applyLook(look), [look]);

  const changeLook = (changes: Partial<Look>) => {
    const next = { ...look, ...changes };
    setLook(next);
    saveLook(next);
  };
  return { look, changeLook };
}
