import { MindMapNode } from '../types';

/**
 * The single source of truth for the size of a topic. The canvas, the layout and the
 * export all draw the lines and the box returned here, so they can never disagree.
 */

export const FONT_FAMILY = '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

const MAX_TEXT_WIDTH = 200;
/** A word that does not fit in the usual width makes its topic wider, up to here, before being broken */
const MAX_WORD_WIDTH = 320;
const LINE_HEIGHT = 1.5;
const CIRCLE_MIN_DIAMETER = 96;
const CIRCLE_PADDING = 6;
const CIRCLE_TEXT_WIDTHS = [80, 110, 140, 170, MAX_TEXT_WIDTH];

export interface TopicSize {
  width: number;
  height: number;
  /** Text already broken into the lines to draw */
  lines: string[];
  lineHeight: number;
  /** Distance from the top of a line to its text baseline */
  baseline: number;
  borderWidth: number;
  radius: number;
  /** Width of each line, in the same order as `lines` */
  lineWidths: number[];
}

type TopicStyle = Pick<MindMapNode, 'text' | 'fontSize' | 'isBold' | 'isItalic' | 'shape'>;

interface ShapeStyle {
  paddingX: number;
  paddingY: number;
  minWidth: number;
  borderWidth: number;
  radius: number;
}

const ROUNDED: ShapeStyle = { paddingX: 20, paddingY: 12, minWidth: 120, borderWidth: 2, radius: 16 };
const SHAPES: Record<Exclude<MindMapNode['shape'], 'circle'>, ShapeStyle> = {
  rounded: ROUNDED,
  rectangle: { ...ROUNDED, radius: 0 },
  pill: { ...ROUNDED, paddingX: 24, radius: Infinity },
  cloud: { paddingX: 24, paddingY: 16, minWidth: 130, borderWidth: 3, radius: 24 },
};

let context: CanvasRenderingContext2D | null | undefined;

function getContext() {
  if (context === undefined) {
    context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  }
  return context;
}

/** Text metrics for one style. Outside a browser (unit tests) it uses an average letter width. */
function createRuler({ fontSize, isBold, isItalic }: TopicStyle) {
  const ctx = getContext();
  if (!ctx) {
    return { widthOf: (text: string) => text.length * fontSize * 0.6, ascent: fontSize, descent: fontSize * 0.25 };
  }
  ctx.font = `${isItalic ? 'italic ' : ''}${isBold ? 700 : 400} ${fontSize}px ${FONT_FAMILY}`;
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = ctx.measureText('x');
  return {
    widthOf: (text: string) => ctx.measureText(text).width,
    ascent: fontBoundingBoxAscent ?? fontSize,
    descent: fontBoundingBoxDescent ?? fontSize * 0.25,
  };
}

/** Splits into what a person sees as letters, so an emoji is never cut in half. */
function splitLetters(word: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(new Intl.Segmenter().segment(word), s => s.segment);
  }
  return Array.from(word);
}

function wrapLine(line: string, maxWidth: number, widthOf: (text: string) => number): string[] {
  const result: string[] = [];
  let current = '';

  for (const token of line.match(/\s+|\S+/g) ?? []) {
    if (widthOf(current + token) <= maxWidth) {
      current += token;
      continue;
    }

    if (current.trim()) result.push(current.trimEnd());
    current = '';
    if (!token.trim()) continue; // the line breaks at this space

    for (const letter of widthOf(token) <= maxWidth ? [token] : splitLetters(token)) {
      if (current && widthOf(current + letter) > maxWidth) {
        result.push(current);
        current = '';
      }
      current += letter;
    }
  }

  if (current.trim() || result.length === 0) result.push(current.trimEnd());
  return result;
}

// Even sizes keep half a topic, and so every position, a whole number
const ceilToEven = (value: number) => 2 * Math.ceil(value / 2);

function compute(topic: TopicStyle): TopicSize {
  const { widthOf, ascent, descent } = createRuler(topic);
  const lineHeight = topic.fontSize * LINE_HEIGHT;
  const paragraphs = String(topic.text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n');

  const layOutText = (maxWidth: number) => {
    const lines = paragraphs.flatMap(p => wrapLine(p, maxWidth, widthOf));
    const lineWidths = lines.map(widthOf);
    return { lines, lineWidths, textWidth: Math.max(...lineWidths), textHeight: lines.length * lineHeight };
  };
  const longestWord = Math.max(0, ...paragraphs.flatMap(p => p.match(/\S+/g) ?? []).map(widthOf));
  const isWide = longestWord > MAX_TEXT_WIDTH;
  const maxTextWidth = isWide ? Math.min(longestWord, MAX_WORD_WIDTH) : MAX_TEXT_WIDTH;
  const common = { lineHeight, baseline: (lineHeight - ascent - descent) / 2 + ascent };

  if (topic.shape === 'circle') {
    // Try a few line widths and keep the one that gives the smallest circle
    const options = (isWide ? [maxTextWidth] : CIRCLE_TEXT_WIDTHS).map(maxWidth => {
      const text = layOutText(maxWidth);
      return { text, diagonal: Math.hypot(text.textWidth, text.textHeight) };
    });
    const best = options.reduce((a, b) => (b.diagonal < a.diagonal ? b : a));
    const borderWidth = ROUNDED.borderWidth;
    const diameter = ceilToEven(
      Math.max(CIRCLE_MIN_DIAMETER, best.diagonal + 2 * (borderWidth + CIRCLE_PADDING))
    );
    const { lines, lineWidths } = best.text;
    return { ...common, lines, lineWidths, width: diameter, height: diameter, borderWidth, radius: diameter / 2 };
  }

  const shape = SHAPES[topic.shape] ?? ROUNDED;
  const { lines, lineWidths, textWidth, textHeight } = layOutText(maxTextWidth);
  const insetY = shape.paddingY + shape.borderWidth;
  const height = ceilToEven(textHeight + 2 * insetY);

  let insetX = shape.paddingX + shape.borderWidth;
  if (shape.radius === Infinity) {
    // In a tall pill the round ends would cut the corners of the text
    const r = height / 2;
    insetX = Math.max(insetX, r - Math.sqrt(r * r - (r - insetY) ** 2) + 4);
  }

  const width = ceilToEven(Math.max(shape.minWidth, textWidth + 2 * insetX));
  const radius = Math.min(shape.radius, width / 2, height / 2);
  return { ...common, lines, lineWidths, width, height, borderWidth: shape.borderWidth, radius };
}

const MAX_CACHED = 5000;
const cache = new Map<string, TopicSize>();

export function measureTopic(topic: TopicStyle): TopicSize {
  const key = `${topic.shape}|${topic.fontSize}|${!!topic.isBold}|${!!topic.isItalic}|${topic.text}`;
  let size = cache.get(key);
  if (!size) {
    if (cache.size >= MAX_CACHED) cache.clear();
    size = compute(topic);
    cache.set(key, size);
  }
  return size;
}

/** Call when a font finishes loading: the same text now has another width. */
export function clearMeasureCache() {
  cache.clear();
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The rectangle around a list of topics, counting their full boxes. */
export function getBounds(nodes: MindMapNode[]): Bounds {
  const bounds: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  nodes.forEach(node => {
    const { width, height } = measureTopic(node);
    bounds.left = Math.min(bounds.left, node.x - width / 2);
    bounds.right = Math.max(bounds.right, node.x + width / 2);
    bounds.top = Math.min(bounds.top, node.y - height / 2);
    bounds.bottom = Math.max(bounds.bottom, node.y + height / 2);
  });
  return bounds;
}
