import { RefObject, useLayoutEffect } from 'react';

/** Less than this is a bar of the browser, not a keyboard */
const MIN_KEYBOARD = 80;

/**
 * Keeps an element in the part of the screen that the keyboard of a phone leaves free. The keyboard
 * covers the page without making it smaller: only `visualViewport` knows about it.
 */
export function useKeyboard(ref: RefObject<HTMLElement | null>, isOnScreen: boolean) {
  useLayoutEffect(() => {
    const visible = window.visualViewport;
    const el = ref.current;
    if (!visible || !el) return;
    const fit = () => {
      const isOpen = visible.scale < 1.01 && window.innerHeight - visible.height > MIN_KEYBOARD;
      el.style.top = isOpen ? `${visible.offsetTop}px` : '';
      el.style.height = isOpen ? `${visible.height}px` : '';
    };
    fit();
    visible.addEventListener('resize', fit);
    visible.addEventListener('scroll', fit);
    return () => {
      visible.removeEventListener('resize', fit);
      visible.removeEventListener('scroll', fit);
    };
  }, [isOnScreen]);
}
