import { MindMap, MindMapNode } from '../types';
import { insertTopic } from './layout';

export type ParsedMap =
  | {
      ok: true;
      map: MindMap;
      /** What had to be repaired, in words for the user. Empty when the map was fine. */
      problems: string[];
    }
  | { ok: false; error: string };

type Fields = Record<string, unknown>;

const SHAPES = ['rounded', 'circle', 'rectangle', 'pill', 'cloud'];
const LINE_TYPES = ['curved', 'straight', 'orthogonal'];
const LINE_STYLES = ['solid', 'dashed', 'dotted'];
const GRID_TYPES = ['dots', 'grid', 'none'];
/** Further away than this, a topic could never be found on the canvas */
const MAX_COORDINATE = 1e6;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `tópico(s)` with the right number, and the words after it in the singular or the plural */
const countTopics = (count: number, one: string, many: string) =>
  count === 1 ? `1 tópico ${one}` : `${count} tópicos ${many}`;

function toId(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') return value;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
}

function toCoordinate(value: unknown): number | null {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Math.abs(number) <= MAX_COORDINATE ? number : null;
}

function toColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  return /^#[0-9a-f]{3}$/i.test(value) ? `#${[...value.slice(1)].map(c => c + c).join('')}` : null;
}

const isNumberIn = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && value >= min && value <= max;

/** Replaces the text and style values that cannot be drawn. */
function repairStyle(topic: Fields): Fields {
  const { text } = topic;
  const fixed: Fields = {
    ...topic,
    text: typeof text === 'string' ? text : typeof text === 'number' ? String(text) : '',
    color: toColor(topic.color) ?? '#EFF6FF',
    textColor: toColor(topic.textColor) ?? '#1E293B',
    borderColor: toColor(topic.borderColor) ?? '#94A3B8',
    shape: SHAPES.includes(topic.shape as string) ? topic.shape : 'rounded',
    fontSize: isNumberIn(topic.fontSize, 1, 200) ? topic.fontSize : 14,
    isBold: topic.isBold === true,
    isItalic: topic.isItalic === true,
  };
  if (toColor(topic.lineColor) !== topic.lineColor) delete fixed.lineColor;
  if (!isNumberIn(topic.lineWidth, 0, 50)) delete fixed.lineWidth;
  if (!LINE_STYLES.includes(topic.lineStyle as string)) delete fixed.lineStyle;
  return fixed;
}

const differs = (a: Fields, b: Fields) =>
  Object.keys({ ...a, ...b }).some(key => !Object.is(a[key], b[key]));

/** Leaves every topic hanging, directly or not, from a single root. Changes the topics it gets. */
function repairTree(topics: MindMapNode[], problems: string[]) {
  const byId = new Map(topics.map(t => [t.id, t]));
  const isOrphan = (t: MindMapNode) => t.parentId !== null && !byId.has(t.parentId);

  let root = topics.find(t => t.parentId === null);
  if (!root) {
    root = topics.find(isOrphan) ?? topics[0];
    root.parentId = null;
    problems.push('O mapa não tinha tópico principal');
  }

  const loose = topics.filter(t => t !== root && (t.parentId === null || isOrphan(t)));
  loose.forEach(t => (t.parentId = root.id));
  if (loose.length > 0) {
    problems.push(countTopics(loose.length, 'sem pai válido ligado à raiz', 'sem pai válido ligados à raiz'));
  }

  const order = new Map(topics.map((t, i) => [t, i]));
  const connected = new Set([root]);
  let cycles = 0;
  topics.forEach(start => {
    const path = new Set<MindMapNode>();
    let current = start;
    while (!connected.has(current) && !path.has(current)) {
      path.add(current);
      current = byId.get(current.parentId!)!;
    }
    if (path.has(current)) {
      const cycle = [...path].slice([...path].indexOf(current));
      cycle.reduce((a, b) => (order.get(a)! < order.get(b)! ? a : b)).parentId = root.id;
      cycles++;
    }
    path.forEach(t => connected.add(t));
  });
  if (cycles > 0) problems.push(cycles === 1 ? '1 ligação em círculo desfeita' : `${cycles} ligações em círculo desfeitas`);
}

/** Finds a place for the topics whose position is not known, next to their parents. */
function placeTopics(topics: MindMapNode[], lost: Set<string>): MindMapNode[] {
  let placed = topics.filter(t => !lost.has(t.id));
  let waiting = topics.filter(t => lost.has(t.id));
  while (waiting.length > 0) {
    const ids = new Set(placed.map(t => t.id));
    waiting = waiting.filter(topic => {
      if (topic.parentId !== null && !ids.has(topic.parentId)) return true;
      placed = topic.parentId === null ? [...placed, { ...topic, x: 0, y: 0 }] : insertTopic(placed, topic);
      return false;
    });
  }
  const byId = new Map(placed.map(t => [t.id, t]));
  return topics.map(t => byId.get(t.id)!);
}

/**
 * Checks a map that comes from outside: storage, a file or another tab. A valid map comes out
 * untouched, a damaged one is repaired without losing topics, and what is not a map is refused.
 * The id of the map is not checked: whoever calls this decides which one it has.
 */
export function parseMap(data: unknown): ParsedMap {
  if (!isObject(data)) return { ok: false, error: 'O conteúdo não é um mapa.' };
  if (!Array.isArray(data.nodes)) return { ok: false, error: 'O mapa não tem uma lista de tópicos.' };
  const items = data.nodes.filter(isObject);
  if (items.length === 0) return { ok: false, error: 'O mapa não tem nenhum tópico válido.' };

  const problems: string[] = [];
  const removed = data.nodes.length - items.length;
  if (removed > 0) problems.push(countTopics(removed, 'vazio removido', 'vazios removidos'));

  // Ids that exist anywhere in the map are not given to other topics
  const reserved = new Set(items.map(t => toId(t.id)));
  const used = new Set<string>();
  const lost = new Set<string>();
  let renamed = 0;
  let restyled = 0;
  let converted = 0;

  const topics = items.map((item, i) => {
    const ownId = toId(item.id);
    let id = ownId;
    if (id === null || used.has(id)) {
      const base = ownId ?? `topico-${i + 1}`;
      id = base;
      for (let n = 2; used.has(id) || reserved.has(id); n++) id = `${base}-${n}`;
      renamed++;
    }
    used.add(id);

    const x = toCoordinate(item.x);
    const y = toCoordinate(item.y);
    if (x === null || y === null) lost.add(id);

    const styled = repairStyle(item);
    if (differs(styled, item)) restyled++;

    const parentId = item.parentId === null ? null : toId(item.parentId) ?? '';
    const topic = { ...styled, id, parentId, x: x ?? 0, y: y ?? 0 } as unknown as MindMapNode;
    if ((ownId !== null && ownId !== item.id) || (parentId !== item.parentId && parentId !== '') ||
        (!lost.has(id) && (x !== item.x || y !== item.y))) converted++;
    return topic;
  });
  if (renamed > 0) problems.push(countTopics(renamed, 'com id repetido ou em falta', 'com id repetido ou em falta'));

  repairTree(topics, problems);
  if (lost.size > 0) problems.push(countTopics(lost.size, 'sem posição válida', 'sem posição válida'));
  if (restyled > 0) problems.push(countTopics(restyled, 'com texto ou estilo inválido', 'com texto ou estilo inválido'));
  if (converted > 0) problems.push(countTopics(converted, 'com números mal gravados', 'com números mal gravados'));

  const fields: Fields = { ...data };
  if (typeof data.name !== 'string' || data.name.trim() === '') {
    fields.name = 'Mapa sem nome';
    problems.push('O mapa não tinha nome');
  }
  // Nothing is lost by filling these in, so a missing one is not a problem worth telling
  const now = new Date().toISOString();
  if (typeof data.createdAt !== 'string') fields.createdAt = now;
  if (typeof data.updatedAt !== 'string') fields.updatedAt = now;
  if (typeof data.themeColor !== 'string') fields.themeColor = '#8B5CF6';
  if (!GRID_TYPES.includes(data.gridType as string)) fields.gridType = 'dots';
  if (!LINE_TYPES.includes(data.lineType as string)) {
    fields.lineType = 'curved';
    if (data.lineType !== undefined) problems.push('Tipo de linha desconhecido');
  }

  if (problems.length > 0) fields.nodes = placeTopics(topics, lost);
  return { ok: true, map: fields as unknown as MindMap, problems };
}
