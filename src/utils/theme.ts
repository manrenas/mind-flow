import { contrast, isHex, luminance, MIN_CONTRAST, mix, textOn } from './color';

/** Background, highlight and the two glows of the background. Everything else comes from these. */
export type ThemeColors = [background: string, accent: string, glow1: string, glow2: string];

export const THEMES: Record<string, ThemeColors> = {
  Ilha: ['#c9e8f1', '#0b5c7a', '#63c5dc', '#ffdc9a'],
  Acácia: ['#fbd6d0', '#b5173a', '#ff9580', '#ffd071'],
  Mulemba: ['#d8ebc9', '#1f6335', '#93cc7e', '#f6e27c'],
  Namibe: ['#f8d5b0', '#9a3d0c', '#f59f58', '#cfa6dd'],
  Kalandula: ['#d2ede5', '#07655a', '#6fd3bd', '#b1c6f7'],
  Jacarandá: ['#e3d9f5', '#5b2ea6', '#b79bec', '#ffc0d6'],
  Noite: ['#18131f', '#ff9db0', '#4d2a63', '#0f4a57'],
  Papel: ['#f5f5f3', '#1d1d1f', '#ffffff', '#e4e4e0'],
};

export const PATTERNS = ['dots', 'lines', 'plain'] as const;

/** How the app looks. It has nothing to do with the maps, which keep their own colours. */
export interface Look {
  /** Null when the colours were chosen by hand */
  theme: string | null;
  colors: ThemeColors;
  /** From 0, opaque, to 100: as clear as it can be with the text still legible */
  glass: number;
  pattern: (typeof PATTERNS)[number];
  isSolid: boolean;
  /** Nothing moves */
  isCalm: boolean;
}

export const DEFAULT_LOOK: Look = { theme: 'Ilha', colors: THEMES.Ilha, glass: 90, pattern: 'dots', isSolid: false, isCalm: false };

/** Below this, white text reads better than black: the theme is a dark one */
const isDark = (background: string) => luminance(background) < 0.18;

/** The colours for a background chosen by hand, with glows that go with it */
export function withBackground([, accent]: ThemeColors, background: string): ThemeColors {
  return [background, accent, mix(background, accent, 0.35), mix(background, isDark(background) ? '#3a6a78' : '#ffd48a', 0.55)];
}

/** Changes a colour little by little, towards another one, until it is good enough. */
function shift(color: string, towards: string, isEnough: (color: string) => boolean): string {
  for (let step = 0; step <= 20; step++) {
    const next = mix(color, towards, step / 20);
    if (isEnough(next)) return next;
  }
  return towards;
}

/** How much of `ink` there is in what is a little darker than the glass. See `--soft` in index.css */
const SOFT = 0.09;
/** What is behind the glass is darkened in the dark themes, so that light text is legible on it */
const DARK_DIM = 0.6;
const MAX_CLEAR = 0.8;

/**
 * The CSS variables of a look. The glass may be over anything, also a black or a white topic: the
 * text is legible in the worst of the cases, and it is that what limits how clear the glass can be.
 */
export function toVariables({ colors: [background, accent, glow1, glow2], glass, isSolid }: Look): Record<string, string> {
  const dark = isDark(background);
  const ink = dark ? '#f6f1fa' : mix('#0c1418', accent, 0.12);
  const pane = dark ? shift(mix(background, '#ffffff', 0.13), '#000000', c => contrast(ink, c) >= 9) : '#ffffff';
  const behind = dark ? mix('#000000', '#ffffff', DARK_DIM) : '#000000';
  const worst = (clear: number) => mix(mix(pane, behind, clear), ink, SOFT);
  const isLegible = (color: string, clear: number) => contrast(color, worst(clear)) >= MIN_CONTRAST + 0.1;

  let maxClear = MAX_CLEAR;
  while (maxClear > 0 && !isLegible(ink, maxClear)) maxClear -= 0.01;
  const clear = isSolid ? 0 : Math.max(0, (maxClear * glass) / 100);

  const highlight = shift(accent, dark ? '#ffffff' : '#000000', c => contrast(c, pane) >= 3);
  const muted = shift(mix(ink, pane, 0.35), ink, c => isLegible(c, clear));
  const danger = dark ? '#ffb3bf' : '#b3122f';
  return {
    '--bg': background,
    '--glow1': glow1,
    '--glow2': glow2,
    '--accent': highlight,
    '--on-accent': textOn(highlight),
    '--ink': ink,
    '--muted': muted,
    '--danger': danger,
    '--on-danger': textOn(danger),
    '--pane': pane,
    // The chosen option of a group. In the dark themes the panel itself would not stand out
    '--raised': dark ? shift(mix(pane, ink, 0.18), pane, c => contrast(muted, c) >= MIN_CONTRAST) : pane,
    '--clear': clear.toFixed(3),
    '--dim': String(dark ? DARK_DIM : 1),
    '--rim': dark ? '22%' : '85%',
    'color-scheme': dark ? 'dark' : 'light',
  };
}

/** Reads a stored look. What is missing or wrong takes the default value. */
export function parseLook(data: any): Look {
  const colors = Array.isArray(data?.colors) && data.colors.length === 4 && data.colors.every(isHex) ? data.colors : null;
  const theme = typeof data?.theme === 'string' && Object.hasOwn(THEMES, data.theme) ? data.theme : null;
  return {
    theme: theme ?? (colors ? null : DEFAULT_LOOK.theme),
    colors: theme ? THEMES[theme] : colors ?? DEFAULT_LOOK.colors,
    glass: Number.isFinite(data?.glass) ? Math.min(100, Math.max(0, data.glass)) : DEFAULT_LOOK.glass,
    pattern: PATTERNS.includes(data?.pattern) ? data.pattern : DEFAULT_LOOK.pattern,
    isSolid: data?.isSolid === true,
    isCalm: data?.isCalm === true,
  };
}
