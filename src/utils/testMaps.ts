import type { MindMapNode } from '../types';

const SHAPES: MindMapNode['shape'][] = ['rounded', 'pill', 'rectangle', 'cloud', 'circle'];
const TEXTS = [
  'Sim',
  'Análise de concorrentes 📊',
  'Um tópico com texto suficiente para ocupar várias linhas dentro da mesma caixa',
  'Primeira linha\nSegunda linha\n\nQuarta linha',
  'Otorrinolaringologistas-e-mais-uma-palavra-sem-espaços',
];

export function makeTopic(id: string, parentId: string | null, props: Partial<MindMapNode> = {}): MindMapNode {
  return {
    id,
    parentId,
    x: 0,
    y: 0,
    text: id,
    color: '#FFFFFF',
    textColor: '#000000',
    borderColor: '#000000',
    shape: 'rounded',
    fontSize: 13,
    isBold: false,
    isItalic: false,
    ...props,
  };
}

/** Test map with topics of many sizes, in a tree a few levels deep. All start piled up. */
export function makeVariedMap(count: number): MindMapNode[] {
  return Array.from({ length: count }, (_, i) =>
    makeTopic(`t${i}`, i === 0 ? null : `t${Math.floor((i - 1) / 4)}`, {
      text: TEXTS[(i * 7) % TEXTS.length],
      shape: SHAPES[(i * 3 + Math.floor(i / 5)) % SHAPES.length],
      fontSize: 11 + ((i * 5) % 18),
      isBold: i % 3 === 0,
      isItalic: i % 4 === 0,
      x: i === 0 ? 0 : ((i * 37) % 11) * 20 - 100,
      y: ((i * 53) % 13) * 20 - 120,
    })
  );
}
