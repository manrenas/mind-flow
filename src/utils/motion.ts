import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

/** The curves and durations live in index.css. These are their names. */
type Curve = 'spring' | 'settle';
type Duration = 'press' | 'fast' | 'respond' | 'enter' | 'glide' | 'grow' | 'wave-level' | 'wave-sibling';

const readToken = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** In milliseconds */
export function readDuration(name: Duration): number {
  const value = readToken(name);
  return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
}

/** The same shape as `--settle`, for what is moved frame by frame */
export const settle = (progress: number) => 1 - (1 - Math.min(1, Math.max(0, progress))) ** 4;

export const isCalmBySystem = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether nothing should move: the user chose it in "Aparência", or asks it of the system */
export const isCalm = () => document.documentElement.hasAttribute('data-calm') || isCalmBySystem();

/** What was started with `play` ends now. The CSS and useMapMotion stop by themselves. */
export function finishAll() {
  document.getAnimations().forEach(animation => {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
  });
}

/** Animates an element from the first keyframe, without changing its styles. */
export function play(
  el: Element | null | undefined,
  keyframes: Keyframe[],
  duration: Duration,
  curve: Curve | 'ease-in',
  options: KeyframeAnimationOptions = {}
): Animation | null {
  if (!el || isCalm()) return null;
  return el.animate(keyframes, {
    duration: readDuration(duration),
    easing: curve === 'ease-in' ? curve : readToken(curve),
    ...options,
  });
}

/** What was just chosen answers to the touch. */
export const pop = (el: Element | null | undefined) => play(el, [{ scale: 0.7 }, { scale: 1 }], 'respond', 'spring');

/**
 * Leaves a copy of an element that is going away, only to be seen leaving: nobody can touch it, nor
 * find it with the keyboard or a screen reader. Returns null when nothing should move.
 */
export function makeGhost(el: HTMLElement): HTMLElement | null {
  if (isCalm()) return null;
  const ghost = el.cloneNode(true) as HTMLElement;
  ghost.dataset.leaving = '';
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  [ghost, ...ghost.querySelectorAll<HTMLElement>('[id], [data-testid]')].forEach(part => {
    part.removeAttribute('id');
    part.removeAttribute('data-testid');
    part.removeAttribute('data-covers');
  });
  return ghost;
}

/** Animates a ghost, or a part of it, and then takes the ghost away. */
export function fadeAway(ghost: Element, part: Element, keyframe: Keyframe) {
  const animation = play(part, [{}, { opacity: 0, ...keyframe }], 'fast', 'ease-in', { fill: 'forwards' });
  if (animation) animation.onfinish = animation.oncancel = () => ghost.remove();
  else ghost.remove();
}

/**
 * When the component goes away, its element is still seen leaving. `isPlaced` is for one that is
 * in the flow of the page: it leaves from where it is, without taking space.
 */
export function useLeaving(ref: RefObject<HTMLElement | null>, isPlaced = false) {
  useLayoutEffect(() => {
    const el = ref.current!;
    return () => {
      // The element is still on the page here, but not after React ends
      const parent = isPlaced ? document.body : el.parentElement;
      const box = el.getBoundingClientRect();
      const ghost = box.width > 0 ? makeGhost(el) : null;
      if (!ghost || !parent) return;
      if (isPlaced) {
        Object.assign(ghost.style, {
          position: 'fixed', margin: '0', zIndex: '120',
          left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
        });
      }
      const scrolled = [...el.querySelectorAll('*')].map(part => part.scrollTop);
      queueMicrotask(() => {
        if (el.isConnected || !parent.isConnected) return; // it did not go away: React only tried its effects
        parent.append(ghost);
        ghost.querySelectorAll('*').forEach((part, i) => scrolled[i] && (part.scrollTop = scrolled[i]));
        const parts = ghost.matches('[role=dialog]') ? [...ghost.children] : [ghost];
        parts.forEach(part =>
          fadeAway(ghost, part, part.matches('.glass') ? { scale: 0.97, translate: '0 var(--from-y, 0px)' } : {})
        );
      });
    };
  }, []);
}
