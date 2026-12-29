import React, { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bold, Italic } from 'lucide-react';
import { MindMapNode } from '../types';
import { textOn } from '../utils/color';
import { DEFAULT_LINE_COLOR, PALE_COLORS, SOLID_COLORS, TEXT_COLORS } from '../utils/palette';
import { play, pop } from '../utils/motion';
import { ColorField, Pill, segment, Segmented, Slider, Switch, useSlidingPill } from './controls';
import Panel from './Panel';
import TopicText from './TopicText';

interface NodeDetailsPanelProps {
  node: MindMapNode;
  onUpdateNode: (updated: Partial<MindMapNode>) => void;
  /** Null when nothing hangs from the topic, or it is the root */
  withBranch: boolean | null;
  onChangeWithBranch: (withBranch: boolean) => void;
  onPaint: (color: string) => void;
  /** A slider was released, a colour was chosen or the text was left: what follows is another step */
  onInteractionEnd: () => void;
  /** Set when the user asked to write the text: see TopicText */
  isTextAskedRef: RefObject<boolean>;
  /** The text was confirmed, or left */
  onFinishText: () => void;
  onClose: () => void;
}

/** Each one is drawn as it looks on the map */
const SHAPES: { id: MindMapNode['shape']; label: string; preview: string }[] = [
  { id: 'rounded', label: 'Suave', preview: 'w-9 h-6 rounded-lg' },
  { id: 'pill', label: 'Pílula', preview: 'w-9 h-6 rounded-full' },
  { id: 'circle', label: 'Círculo', preview: 'size-6 rounded-full' },
  { id: 'rectangle', label: 'Reto', preview: 'w-9 h-6 rounded-none' },
  { id: 'cloud', label: 'Nuvem', preview: 'w-9 h-6 rounded-lg border-dashed' },
];

const LINE_STYLES = [
  { id: 'solid', label: 'Contínuo' },
  { id: 'dashed', label: 'Tracejado' },
  { id: 'dotted', label: 'Pontilhado' },
] as const;

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function Swatches({ label, colors, value, onChange }: { label: string; colors: string[]; value: string; onChange: (color: string) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-6">
      {colors.map(color => (
        <button
          key={color}
          type="button"
          onClick={e => {
            onChange(color);
            pop(e.currentTarget.firstElementChild);
          }}
          aria-label={`Cor ${color}`}
          aria-pressed={isSame(color, value)}
          className="group h-11 desk:h-12 flex items-center justify-center rounded-full cursor-pointer"
        >
          <span
            className="size-9 rounded-full ring-1 ring-line group-aria-pressed:ring-[3px] group-aria-pressed:ring-accent group-aria-pressed:ring-offset-2 ring-offset-pane"
            style={{ backgroundColor: color }}
          />
        </button>
      ))}
    </div>
  );
}

const toggle =
  'flex-1 h-11 flex items-center justify-center gap-2 rounded-2xl bg-soft text-sm font-semibold cursor-pointer aria-pressed:bg-accent aria-pressed:text-on-accent';

type Tab = 'Cor' | 'Texto' | 'Forma' | 'Linha';

/** Style of a topic: beside the map in a computer, under it in a phone. */
export default function NodeDetailsPanel({
  node,
  withBranch,
  onChangeWithBranch,
  onUpdateNode,
  onPaint,
  onInteractionEnd,
  isTextAskedRef,
  onFinishText,
  onClose,
}: NodeDetailsPanelProps) {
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

  // The root has no line to a parent
  const tabs: Tab[] = node.parentId === null ? ['Cor', 'Texto', 'Forma'] : ['Cor', 'Texto', 'Forma', 'Linha'];
  const [chosenTab, setTab] = useState<Tab>(isTextAskedRef.current ? 'Texto' : 'Cor');
  useLayoutEffect(() => {
    if (isTextAskedRef.current) setTab('Texto');
  });
  const changeTab = (next: Tab) => {
    if (next === tab) return;
    onFinishText();
    setTab(next);
  };
  const tab = tabs.includes(chosenTab) ? chosenTab : 'Cor';

  const tabsRef = useSlidingPill(tab);

  // The panel goes to its new height, and what is in the tab comes in from the side it is on
  const lastRef = useRef({ tab, height: 0 });
  useLayoutEffect(() => {
    const panel = panelRef.current!;
    const last = lastRef.current;
    const height = panel.offsetHeight;
    lastRef.current = { tab, height };
    if (last.tab === tab) return;

    const resize = last.height !== height && play(panel, [{ height: `${last.height}px` }, { height: `${height}px` }], 'enter', 'settle');
    if (resize) {
      panel.dataset.height = String(height); // for who needs to know how much it will cover
      resize.onfinish = resize.oncancel = () => delete panel.dataset.height;
    }
    const side = tabs.indexOf(tab) > tabs.indexOf(last.tab) ? 14 : -14;
    [...document.getElementById('separador')!.children].forEach((part, i) =>
      play(part, [{ opacity: 0, translate: `${side}px 0` }, { opacity: 1, translate: '0 0' }], 'enter', 'settle', {
        delay: i * 30,
        fill: 'backwards',
      })
    );
  });

  const handleTabKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    changeTab(next);
    document.getElementById(`separador-${next}`)?.focus();
  };

  const automatic = textOn(node.color);
  const textChoice = isSame(node.textColor, automatic)
    ? 'auto'
    : TEXT_COLORS.find(({ color }) => isSame(color, node.textColor))?.color ?? null;

  return (
    <Panel ref={panelRef} title="Estilo do tópico" isHalf onClose={onClose}>
      <div ref={tabsRef} role="tablist" aria-label="Estilo" onKeyDown={handleTabKey} className="flex p-1 rounded-[1.1rem] bg-soft">
        {tabs.map(name => (
          <button
            key={name}
            id={`separador-${name}`}
            type="button"
            role="tab"
            aria-selected={name === tab}
            aria-controls="separador"
            tabIndex={name === tab ? 0 : -1}
            onClick={() => changeTab(name)}
            className={segment}
          >
            {name === tab && <Pill />}
            {name}
          </button>
        ))}
      </div>

      <div key={tab} id="separador" role="tabpanel" aria-labelledby={`separador-${tab}`} className="pt-2.5 space-y-2">
        {tab === 'Cor' && (
          <>
            <Swatches label="Cores fortes" colors={SOLID_COLORS} value={node.color} onChange={onPaint} />
            <Swatches label="Cores claras" colors={PALE_COLORS} value={node.color} onChange={onPaint} />
            <div className="px-2">
              <ColorField label="Outra cor" value={node.color} onChange={onPaint} />
              {withBranch !== null && <Switch label="Pintar o ramo todo" isOn={withBranch} onChange={onChangeWithBranch} />}
            </div>
          </>
        )}

        {tab === 'Texto' && (
          <>
            <TopicText text={node.text} isAskedRef={isTextAskedRef} onChange={text => onUpdateNode({ text })} onConfirm={onClose} />
            <div className="flex gap-2">
              <button type="button" aria-pressed={node.isBold} onClick={() => onUpdateNode({ isBold: !node.isBold })} className={toggle}>
                <Bold size={16} /> Negrito
              </button>
              <button type="button" aria-pressed={node.isItalic} onClick={() => onUpdateNode({ isItalic: !node.isItalic })} className={toggle}>
                <Italic size={16} /> Itálico
              </button>
            </div>
            <div className="px-2">
              <Slider label="Tamanho da letra" value={node.fontSize} min={11} max={28} onChange={fontSize => onUpdateNode({ fontSize })} />
            </div>
            <Segmented
              label="Cor do texto"
              options={[{ id: 'auto', label: 'Automática' }, ...TEXT_COLORS.map(({ color, label }) => ({ id: color, label }))]}
              value={textChoice}
              onChange={id => onUpdateNode({ textColor: id === 'auto' ? automatic : id })}
            />
            <div className="px-2">
              <ColorField label="Outra cor do texto" value={node.textColor} onChange={textColor => onUpdateNode({ textColor })} />
            </div>
          </>
        )}

        {tab === 'Forma' && (
          <div role="group" aria-label="Formato" className="grid grid-cols-5 gap-1">
            {SHAPES.map(({ id, label, preview }) => (
              <button
                key={id}
                type="button"
                aria-pressed={node.shape === id}
                onClick={e => {
                  onUpdateNode({ shape: id });
                  pop(e.currentTarget.firstElementChild);
                }}
                className="min-w-0 py-3 flex flex-col items-center gap-2 rounded-2xl text-xs font-semibold cursor-pointer hover:bg-soft aria-pressed:bg-accent aria-pressed:text-on-accent"
              >
                <span data-shape={id} className={`block border-[2.5px] border-current ${preview}`} />
                {label}
              </button>
            ))}
          </div>
        )}

        {tab === 'Linha' && (
          <>
            <Segmented
              label="Traço"
              options={LINE_STYLES}
              value={node.lineStyle || 'solid'}
              onChange={lineStyle => onUpdateNode({ lineStyle })}
            />
            <div className="px-2 space-y-2">
              <Slider label="Espessura" value={node.lineWidth || 2} min={1} max={8} onChange={lineWidth => onUpdateNode({ lineWidth })} />
              <ColorField label="Cor da linha" value={node.lineColor || DEFAULT_LINE_COLOR} onChange={lineColor => onUpdateNode({ lineColor })} />
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
