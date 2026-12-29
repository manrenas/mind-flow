import React, { useLayoutEffect, useRef } from 'react';
import { play } from '../utils/motion';

/** The pieces that the panels, the bars and the windows are made of */

/** A button that is only an icon. It needs an `aria-label`. */
export const iconButton =
  'size-11 shrink-0 flex items-center justify-center rounded-2xl hover:bg-soft cursor-pointer disabled:opacity-35 disabled:bg-transparent disabled:cursor-default';

/** An item of a list or menu */
export const listButton =
  'w-full min-h-11 px-3 flex items-center gap-3 rounded-2xl text-left text-sm font-semibold hover:bg-soft cursor-pointer';

export const mainButton =
  'min-h-11 px-5 flex items-center justify-center gap-2 rounded-2xl bg-accent text-on-accent text-sm font-semibold cursor-pointer';

export const plainButton =
  'min-h-11 px-4 flex items-center justify-center gap-2 rounded-2xl text-sm font-semibold hover:bg-soft cursor-pointer';

export const dangerButton =
  'min-h-11 px-4 flex items-center justify-center gap-2 rounded-2xl bg-danger text-on-danger text-sm font-semibold cursor-pointer';

export const textField =
  'w-full min-h-11 rounded-2xl bg-field px-3.5 text-base ring-[1.5px] ring-inset ring-line placeholder:text-muted select-text';

/** One of the options of a group, with a pill under the one that is chosen */
export const segment = 'relative isolate flex-1 h-11 px-2 rounded-xl text-sm font-semibold cursor-pointer';
export const Pill = () => <span data-pill className="absolute inset-0 -z-10 rounded-xl bg-raised shadow-sm" />;

/** For the group: when the choice changes, the pill slides from the last one. */
export function useSlidingPill(value: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  const lastRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const pill = ref.current!.querySelector('[data-pill]');
    const left = (pill?.parentElement as HTMLElement | undefined)?.offsetLeft ?? null;
    const last = lastRef.current;
    lastRef.current = left;
    if (last !== null && left !== null && last !== left) {
      play(pill, [{ translate: `${last - left}px 0` }, { translate: '0 0' }], 'enter', 'settle');
    }
  }, [value]);
  return ref;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T | null;
  onChange: (id: T) => void;
}

/** One choice among a few */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const ref = useSlidingPill(value);
  return (
    <div ref={ref} role="group" aria-label={label} className="flex p-1 rounded-[1.1rem] bg-soft">
      {options.map(option => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={segment}
        >
          {option.id === value && <Pill />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

const row = 'min-h-11 flex items-center justify-between gap-3 text-sm font-semibold';

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <label className={`${row} cursor-pointer`}>
      {label}
      <input type="color" value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  isDisabled?: boolean;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, unit = '', isDisabled, onChange }: SliderProps) {
  return (
    <label className={row}>
      <span className="shrink-0">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={isDisabled}
        onChange={e => onChange(Number(e.target.value))}
        className="flex-1 min-w-0"
      />
      <span className="shrink-0 min-w-10 text-right tabular-nums">
        {value}
        {unit}
      </span>
    </label>
  );
}

interface SwitchProps {
  label: string;
  isOn: boolean;
  isDisabled?: boolean;
  onChange: (isOn: boolean) => void;
}

export function Switch({ label, isOn, isDisabled, onChange }: SwitchProps) {
  return (
    <label className={`${row} cursor-pointer`}>
      {label}
      <input type="checkbox" role="switch" checked={isOn} disabled={isDisabled} onChange={e => onChange(e.target.checked)} />
    </label>
  );
}
