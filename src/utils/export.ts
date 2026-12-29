import { MindMap, MindMapNode } from '../types';
import { getConnectorPath } from './connector';
import { getEmbeddedFontCSS } from './fonts';
import { DEFAULT_LINE_COLOR } from './palette';
import { FONT_FAMILY, getBounds, measureTopic } from './measure';

const PADDING = 48;
const PNG_SCALE = 3;
/** Limits that every browser accepts for a canvas; iPhones have the lowest one for the area */
const MAX_PNG_PIXELS = 16_000_000;
const MAX_PNG_SIDE = 16_000;

/**
 * Triggers a client-side file download.
 */
export function downloadFile(content: string | Blob, filename: string, contentType: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "Análise de Dados 📊" → "analise_de_dados" */
export function toFilename(mapName: string): string {
  const name = mapName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return name || 'mapa_mental';
}

/** Pixels per map unit in the PNG: high, but lower in maps too big for a canvas. */
export function getPNGScale(width: number, height: number): number {
  return Math.min(
    PNG_SCALE,
    MAX_PNG_SIDE / Math.max(width, height),
    Math.sqrt(MAX_PNG_PIXELS / (width * height))
  );
}

function escapeXML(value: unknown): string {
  return String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function connectorToSVG(parent: MindMapNode, node: MindMapNode, lineType: MindMap['lineType']): string {
  const dash = node.lineStyle === 'dashed' ? '6,6' : node.lineStyle === 'dotted' ? '2,4' : 'none';
  return `<path d="${getConnectorPath(parent, node, lineType)}" fill="none" stroke="${escapeXML(
    node.lineColor || DEFAULT_LINE_COLOR
  )}" stroke-width="${escapeXML(node.lineWidth || 2)}" stroke-dasharray="${dash}"/>`;
}

function topicToSVG(node: MindMapNode): string {
  const size = measureTopic(node);
  const { width, height, borderWidth, lines, lineWidths, lineHeight, baseline } = size;
  // An SVG stroke is centred on the edge, while the border on screen is inside the box
  const inset = borderWidth / 2;
  const textTop = node.y - (lines.length * lineHeight) / 2;

  const box = `<rect x="${node.x - width / 2 + inset}" y="${node.y - height / 2 + inset}" width="${
    width - borderWidth
  }" height="${height - borderWidth}" rx="${Math.max(0, size.radius - inset)}" fill="${escapeXML(
    node.color
  )}" stroke="${escapeXML(node.borderColor)}" stroke-width="${borderWidth}"${
    node.shape === 'cloud' ? ' stroke-dasharray="6,4"' : ''
  } filter="url(#shadow)"/>`;

  // textLength keeps the measured width even where the font is not available
  const text = lines
    .map((line, i) =>
      line.trim()
        ? `<text x="${node.x - lineWidths[i] / 2}" y="${textTop + i * lineHeight + baseline}" textLength="${
            lineWidths[i]
          }" lengthAdjust="spacingAndGlyphs" fill="${escapeXML(node.textColor)}" font-size="${escapeXML(
            node.fontSize
          )}" font-weight="${node.isBold ? 700 : 400}" font-style="${
            node.isItalic ? 'italic' : 'normal'
          }" xml:space="preserve">${escapeXML(line)}</text>`
        : ''
    )
    .join('');

  return `<g>${box}${text}</g>`;
}

/** The whole map as an SVG document, drawn with the same measurements as the canvas. */
export function buildSVG(map: MindMap, { fontCSS = '', watermark = false } = {}) {
  const bounds = getBounds(map.nodes);
  const x = bounds.left - PADDING;
  const y = bounds.top - PADDING;
  const width = bounds.right - bounds.left + 2 * PADDING;
  const height = bounds.bottom - bounds.top + 2 * PADDING;

  const byId = new Map(map.nodes.map(n => [n.id, n]));
  const connectors = map.nodes.map(node => {
    const parent = node.parentId === null ? undefined : byId.get(node.parentId);
    return parent ? connectorToSVG(parent, node, map.lineType) : '';
  });
  const right = x + width - 12;
  const bottom = y + height - 12;
  const mark = `<rect x="${right - 82}" y="${bottom - 22}" width="82" height="22" rx="6" fill="#0f172a" fill-opacity="0.08"/>
<text x="${right - 41}" y="${bottom - 6}" text-anchor="middle" font-size="14" font-weight="600" fill="#475569" fill-opacity="0.78">Mind Flow</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}" font-family="${escapeXML(FONT_FAMILY)}">
<defs><style>${fontCSS}</style><filter id="shadow" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.12"/></filter></defs>
<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#fafafa"/>
${connectors.join('\n')}
${map.nodes.map(topicToSVG).join('\n')}
${watermark ? mark : ''}
</svg>`;
  return { svg, width, height };
}

const getFontCSS = (map: MindMap) => getEmbeddedFontCSS(map.nodes.map(n => n.text).join('') + 'Mind Flow');

/**
 * Exports mind map as an SVG file.
 */
export async function exportToSVG(map: MindMap) {
  if (map.nodes.length === 0) return;
  const { svg } = buildSVG(map, { fontCSS: await getFontCSS(map) });
  downloadFile(svg, `${toFilename(map.name)}.svg`, 'image/svg+xml');
}

/**
 * Exports mind map as a high resolution PNG, painted from the same SVG. Fails if the browser cannot draw it.
 */
export async function exportToPNG(map: MindMap) {
  if (map.nodes.length === 0) return;

  const { svg, width, height } = buildSVG(map, { fontCSS: await getFontCSS(map), watermark: true });
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const scale = getPNGScale(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Empty canvas');
  downloadFile(blob, `${toFilename(map.name)}.png`, 'image/png');
}

/** Downloads a map as a file that can be imported. */
export function downloadMap(map: MindMap) {
  downloadFile(JSON.stringify(map, null, 2), `${toFilename(map.name)}.json`, 'application/json');
}

/** Downloads a damaged map exactly as it was. */
export function downloadOriginal({ name, raw }: { name: string; raw: string }) {
  downloadFile(raw, `${toFilename(name)}_original.json`, 'application/json');
}
