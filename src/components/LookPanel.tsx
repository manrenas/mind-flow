import React from 'react';
import { DEFAULT_LOOK, Look, THEMES, withBackground } from '../utils/theme';
import { isCalmBySystem, pop } from '../utils/motion';
import { ColorField, plainButton, Segmented, Slider, Switch } from './controls';
import Panel from './Panel';

interface LookPanelProps {
  look: Look;
  onChange: (changes: Partial<Look>) => void;
  onClose: () => void;
}

const PATTERNS = [
  { id: 'dots', label: 'Pontos' },
  { id: 'lines', label: 'Linhas' },
  { id: 'plain', label: 'Liso' },
] as const;

/** The look of the app. The maps are not touched. */
export default function LookPanel({ look, onChange, onClose }: LookPanelProps) {
  const [background, accent, glow1, glow2] = look.colors;
  const isSolidBySystem = matchMedia('(prefers-reduced-transparency: reduce)').matches;
  const isCalmAlready = isCalmBySystem();
  const isSolid = look.isSolid || isSolidBySystem;

  return (
    <Panel title="Aparência" onClose={onClose}>
      <div role="group" aria-label="Tema" className="grid grid-cols-4 gap-1.5">
        {Object.entries(THEMES).map(([name, colors]) => (
          <button
            key={name}
            type="button"
            aria-pressed={look.theme === name}
            onClick={e => {
              onChange({ theme: name, colors });
              pop(e.currentTarget.firstElementChild);
            }}
            className="group min-w-0 p-1 flex flex-col items-center gap-1.5 rounded-2xl text-xs font-semibold cursor-pointer"
          >
            <span
              className="relative block w-full h-11.5 rounded-xl ring-1 ring-line group-aria-pressed:ring-[3px] group-aria-pressed:ring-accent group-aria-pressed:ring-offset-2 ring-offset-pane"
              style={{
                background: `radial-gradient(circle at 10% 0, ${colors[2]}, transparent 65%), radial-gradient(circle at 100% 100%, ${colors[3]}, transparent 65%), ${colors[0]}`,
              }}
            >
              <span className="absolute right-1.5 bottom-1.5 size-4 rounded-full ring-2 ring-pane" style={{ backgroundColor: colors[1] }} />
            </span>
            {name}
          </button>
        ))}
      </div>

      <div className="mt-3 px-1 space-y-2">
        <ColorField
          label="Cor dos botões"
          value={accent}
          onChange={color => onChange({ theme: null, colors: [background, color, glow1, glow2] })}
        />
        <ColorField
          label="Cor do fundo"
          value={background}
          onChange={color => onChange({ theme: null, colors: withBackground(look.colors, color) })}
        />
        <Slider label="Vidro" value={look.glass} min={0} max={100} unit="%" isDisabled={isSolid} onChange={glass => onChange({ glass })} />
        <Segmented label="Padrão do fundo" options={PATTERNS} value={look.pattern} onChange={pattern => onChange({ pattern })} />
        <Switch label="Sem transparência" isOn={isSolid} isDisabled={isSolidBySystem} onChange={isOn => onChange({ isSolid: isOn })} />
        {isSolidBySystem && <p className="text-xs text-muted">O teu sistema pede menos transparência.</p>}
        <Switch
          label="Menos movimento"
          isOn={look.isCalm || isCalmAlready}
          isDisabled={isCalmAlready}
          onChange={isOn => onChange({ isCalm: isOn })}
        />
        {isCalmAlready && <p className="text-xs text-muted">O teu sistema pede menos movimento.</p>}
        <p className="text-xs text-muted">Muda só a app. As cores dos teus mapas ficam como estão.</p>
        <button type="button" onClick={() => onChange(DEFAULT_LOOK)} className={`w-full ${plainButton}`}>
          Repor aparência
        </button>
      </div>
    </Panel>
  );
}
