import { finishAll } from './motion';
import { DEFAULT_LOOK, Look, parseLook, toVariables } from './theme';

/**
 * Where the look is kept, apart from the maps: { version, …look, variables }. The variables are
 * there for the script in index.html, which sets them before anything is drawn.
 */
export const LOOK_KEY = 'mind_flow:look';

export function readLook(): Look {
  try {
    return parseLook(JSON.parse(localStorage.getItem(LOOK_KEY) ?? 'null'));
  } catch {
    return DEFAULT_LOOK;
  }
}

export function saveLook(look: Look) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify({ version: 1, ...look, variables: toVariables(look) }));
  } catch {
    // Blocked or full: it lasts until the page is closed
  }
}

let lastTheme: string | null | undefined;

export function applyLook(look: Look) {
  const root = document.documentElement;
  // A theme that was just chosen comes in little by little. Anything else is seen at once
  root.toggleAttribute('data-fading', lastTheme !== undefined && look.theme !== null && look.theme !== lastTheme);
  lastTheme = look.theme;
  Object.entries(toVariables(look)).forEach(([name, value]) => root.style.setProperty(name, value));
  root.dataset.pattern = look.pattern;
  root.toggleAttribute('data-solid', look.isSolid);
  root.toggleAttribute('data-calm', look.isCalm);
  if (look.isCalm) finishAll();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', look.colors[0]);
}
