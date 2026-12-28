import { clearMeasureCache } from './measure';

const FAMILY = 'Plus Jakarta Sans';
const CSS_URL = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..700';

/** Waits for the fonts used in topics, so they are measured with the right one. Never fails. */
export function waitForFonts(timeout = 1200): Promise<unknown> {
  if (!document.fonts) return Promise.resolve();
  const loading = Promise.all([400, 700].map(weight => document.fonts.load(`${weight} 16px "${FAMILY}"`)));
  return Promise.race([
    loading.catch(() => undefined),
    new Promise(resolve => setTimeout(resolve, timeout)),
  ]);
}

/** Runs the callback when a font arrives late, after the old measurements are dropped. */
export function onFontsLoaded(callback: () => void): () => void {
  const handler = () => {
    clearMeasureCache();
    callback();
  };
  document.fonts?.addEventListener('loadingdone', handler);
  return () => document.fonts?.removeEventListener('loadingdone', handler);
}

function coversText(unicodeRange: string, codes: number[]): boolean {
  return unicodeRange.split(',').some(range => {
    const [start, end = start] = range.trim().replace(/^U\+/i, '').split('-').map(v => parseInt(v, 16));
    return codes.some(code => code >= start && code <= end);
  });
}

function toDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const download = async (url: string) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
};

/**
 * An exported SVG cannot use the fonts of the page, so they go inside the file. Returns the
 * @font-face rules for the letters in the text, or an empty string without internet.
 */
export async function getEmbeddedFontCSS(text: string): Promise<string> {
  try {
    const css = await (await download(CSS_URL)).text();
    const codes = [...new Set(Array.from(text, letter => letter.codePointAt(0)!))];
    const faces = (css.match(/@font-face\s*{[^}]*}/g) ?? []).filter(face => {
      const range = face.match(/unicode-range:\s*([^;}]+)/)?.[1];
      return !range || coversText(range, codes);
    });
    const embedded = await Promise.all(
      faces.map(async face => {
        const url = face.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
        if (!url) return '';
        return face.replace(url, await toDataURL(await (await download(url)).blob()));
      })
    );
    return embedded.join('\n');
  } catch (e) {
    console.warn('Fonts not embedded in the export', e);
    return '';
  }
}
