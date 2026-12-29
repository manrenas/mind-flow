import React, { useEffect, useRef } from 'react';
import { Bold, Italic, Palette, X } from 'lucide-react';
import { MindMapNode } from '../types';
import { COLOR_PALETTE } from '../utils/defaultData';

interface NodeDetailsPanelProps {
  node: MindMapNode;
  onUpdateNode: (updated: Partial<MindMapNode>) => void;
  /** A slider was released, a colour was chosen or the text was left: what follows is another step */
  onInteractionEnd: () => void;
  onClose: () => void;
}

/** Each one is drawn as it looks on the map */
const SHAPES: { id: MindMapNode['shape']; label: string; preview: string }[] = [
  { id: 'rounded', label: 'Arredondado', preview: 'w-7 h-4.5 rounded-md border-2' },
  { id: 'pill', label: 'Pílula', preview: 'w-7 h-4.5 rounded-full border-2' },
  { id: 'circle', label: 'Círculo', preview: 'w-5 h-5 rounded-full border-2' },
  { id: 'rectangle', label: 'Retângulo', preview: 'w-7 h-4.5 rounded-none border-2' },
  { id: 'cloud', label: 'Nuvem', preview: 'w-7 h-4.5 rounded-lg border-2 border-dashed' },
];

const TEXT_COLORS = [
  { color: '#FFFFFF', label: 'Branco' },
  { color: '#1E293B', label: 'Escuro' },
];

const LINE_STYLES = [
  { id: 'solid', label: 'Contínuo' },
  { id: 'dashed', label: 'Tracejado' },
  { id: 'dotted', label: 'Pontilhado' },
] as const;

const choice = (isActive: boolean) =>
  `h-9 px-3 border rounded-lg text-xs font-medium transition-colors cursor-pointer ${
    isActive ? 'bg-indigo-50 border-indigo-400 text-indigo-800' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
  }`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} className="space-y-2">
      <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
      {children}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <label className="flex items-center gap-3 text-xs font-medium text-slate-700 cursor-pointer">
      <input type="color" value={value} onChange={e => onChange(e.target.value)} className="w-9 h-9 rounded-md cursor-pointer" />
      {label}
    </label>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

function Slider({ label, value, min, max, onChange }: SliderProps) {
  return (
    <label className="block text-xs font-medium text-slate-600">
      <span className="flex justify-between">
        {label}
        <span className="font-semibold text-indigo-700 tabular-nums">{value} px</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={e => onChange(parseInt(e.target.value))}
        className="block w-full cursor-pointer accent-indigo-600"
      />
    </label>
  );
}

/** Style of a topic: beside the map in a computer, under it in a phone. It never covers the map. */
export default function NodeDetailsPanel({ node, onUpdateNode, onInteractionEnd, onClose }: NodeDetailsPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const onEndRef = useRef(onInteractionEnd);
  onEndRef.current = onInteractionEnd;

  useEffect(() => {
    const panel = panelRef.current!;
    const isSlider = (e: Event) => (e.target as HTMLInputElement).type === 'range';
    let isKeyHeld = false; // in a slider, a key that is held down changes it many times
    const handleKeyDown = (e: Event) => {
      if (isSlider(e)) isKeyHeld = true;
    };
    const handleKeyUp = (e: Event) => {
      if (isSlider(e)) handleEnd();
    };
    // The browser's own `change`: React calls that to what is really `input`
    const handleChange = () => {
      if (!isKeyHeld) handleEnd();
    };
    const handleEnd = () => {
      isKeyHeld = false;
      onEndRef.current();
    };
    panel.addEventListener('keydown', handleKeyDown);
    panel.addEventListener('keyup', handleKeyUp);
    panel.addEventListener('change', handleChange);
    panel.addEventListener('focusout', handleEnd);
    return () => {
      panel.removeEventListener('keydown', handleKeyDown);
      panel.removeEventListener('keyup', handleKeyUp);
      panel.removeEventListener('change', handleChange);
      panel.removeEventListener('focusout', handleEnd);
    };
  }, []);

  const isRoot = node.parentId === null;

  return (
    <aside
      ref={panelRef}
      aria-label="Estilo do tópico"
      className="shrink-0 z-40 h-[50dvh] desk:h-full desk:w-80 lying:h-full lying:w-80 flex flex-col bg-white text-slate-800 border-t desk:border-t-0 desk:border-l lying:border-t-0 lying:border-l border-slate-200 shadow-xl animate-fade-in"
    >
      <div className="shrink-0 flex items-center gap-2 pl-4 pr-1.5 py-1 desk:py-2.5 border-b border-slate-200">
        <Palette size={18} className="text-indigo-600 shrink-0" />
        <h2 className="flex-1 font-semibold text-sm truncate">Estilo do tópico</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          title="Fechar"
          className="size-9 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <Section title="Texto">
          <input
            type="text"
            value={node.text}
            onChange={e => onUpdateNode({ text: e.target.value })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 font-medium text-sm"
            placeholder="Escreve o texto..."
            aria-label="Texto do tópico"
          />
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={node.isBold}
              onClick={() => onUpdateNode({ isBold: !node.isBold })}
              className={`flex-1 flex items-center justify-center gap-2 ${choice(node.isBold)}`}
            >
              <Bold size={16} /> Negrito
            </button>
            <button
              type="button"
              aria-pressed={node.isItalic}
              onClick={() => onUpdateNode({ isItalic: !node.isItalic })}
              className={`flex-1 flex items-center justify-center gap-2 ${choice(node.isItalic)}`}
            >
              <Italic size={16} /> Itálico
            </button>
          </div>
          <Slider label="Tamanho da letra" value={node.fontSize} min={11} max={28} onChange={fontSize => onUpdateNode({ fontSize })} />
        </Section>

        <Section title="Formato">
          <div className="grid grid-cols-2 gap-2">
            {SHAPES.map(({ id, label, preview }) => (
              <button
                key={id}
                type="button"
                aria-pressed={node.shape === id}
                onClick={() => onUpdateNode({ shape: id })}
                className={`flex items-center gap-2 ${choice(node.shape === id)}`}
              >
                <span className="w-7 shrink-0 flex justify-center">
                  <span data-shape={id} className={`block border-current ${preview}`} />
                </span>
                {label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Cor de fundo">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
            {COLOR_PALETTE.map(color => {
              const isActive = node.color.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => onUpdateNode({ color, borderColor: color })}
                  aria-label={`Cor ${color}`}
                  aria-pressed={isActive}
                  title={color}
                  className="h-11 flex items-center justify-center rounded-full cursor-pointer"
                >
                  <span
                    className={`size-8 rounded-full border border-black/15 ${isActive ? 'ring-2 ring-indigo-600 ring-offset-2' : ''}`}
                    style={{ backgroundColor: color }}
                  />
                </button>
              );
            })}
          </div>
          <ColorField label="Outra cor de fundo" value={node.color} onChange={color => onUpdateNode({ color, borderColor: color })} />
        </Section>

        <Section title="Cor do texto">
          <div className="flex gap-2">
            {TEXT_COLORS.map(({ color, label }) => (
              <button
                key={color}
                type="button"
                aria-pressed={node.textColor === color}
                onClick={() => onUpdateNode({ textColor: color })}
                className={`flex-1 ${choice(node.textColor === color)}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ColorField label="Outra cor do texto" value={node.textColor} onChange={textColor => onUpdateNode({ textColor })} />
        </Section>

        {/* The root has no line to a parent */}
        {!isRoot && (
          <Section title="Linha até ao tópico anterior">
            <ColorField label="Cor da linha" value={node.lineColor || '#94a3b8'} onChange={lineColor => onUpdateNode({ lineColor })} />
            <Slider label="Espessura" value={node.lineWidth || 2} min={1} max={8} onChange={lineWidth => onUpdateNode({ lineWidth })} />
            <div className="flex gap-1.5">
              {LINE_STYLES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={(node.lineStyle || 'solid') === id}
                  onClick={() => onUpdateNode({ lineStyle: id })}
                  className={`flex-1 phone:px-1 ${choice((node.lineStyle || 'solid') === id)}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Section>
        )}
      </div>
    </aside>
  );
}
