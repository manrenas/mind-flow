/** Colours as #rrggbb. The mixes are the same as `color-mix(in srgb, …)` in the CSS. */

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** Relative luminance, from 0 (black) to 1 (white) */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map(v => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast between two colours, from 1 to 21 */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `amount` is how much there is of `b`, from 0 to 1 */
export function mix(a: string, b: string, amount: number): string {
  const [x, y] = [channels(a), channels(b)];
  return '#' + x.map((v, i) => Math.round(v * (1 - amount) + y[i] * amount).toString(16).padStart(2, '0')).join('');
}

/** What text must have to be legible */
export const MIN_CONTRAST = 4.5;

/** White or dark, whichever reads better on a colour. One of them always reaches the minimum. */
export function textOn(background: string): string {
  if (contrast('#ffffff', background) >= MIN_CONTRAST) return '#ffffff';
  return contrast('#14181f', background) >= MIN_CONTRAST ? '#14181f' : '#000000';
}
