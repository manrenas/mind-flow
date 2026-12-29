import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, mix, textOn } from './color';
import { DEFAULT_LOOK, Look, parseLook, THEMES, ThemeColors, toVariables, withBackground } from './theme';

const EXTREMES = ['#000000', '#ffffff', '#777777', '#767676', '#ffff00', '#0000ff', '#ff0000', '#00ff00', '#ff00ff', '#7f7f00'];
/** Sempre as mesmas cores, espalhadas por todo o espaço */
const SPREAD = Array.from({ length: 300 }, (_, i) => '#' + ((i * 5_592_405 + i * i * 7919) % 0x1000000).toString(16).padStart(6, '0'));

const LOOKS: [string, ThemeColors][] = [
  ...Object.entries(THEMES),
  ...EXTREMES.flatMap(bg => EXTREMES.map((accent): [string, ThemeColors] => [`${bg} ${accent}`, withBackground([bg, accent, bg, bg], bg)])),
  ...SPREAD.map((bg, i): [string, ThemeColors] => [bg, withBackground([bg, SPREAD[299 - i], bg, bg], bg)]),
];

describe('aparência', () => {
  it('o texto tem 4,5:1 em todos os temas, com cores extremas e com qualquer coisa por trás do vidro', () => {
    const bad: string[] = [];
    for (const [name, colors] of LOOKS) {
      for (const glass of [0, 50, 90, 100]) {
        for (const isSolid of [false, true]) {
          const v = toVariables({ ...DEFAULT_LOOK, colors, glass, isSolid });
          for (const behind of ['#000000', mix('#000000', '#ffffff', Number(v['--dim']))]) {
            const surface = mix(v['--pane'], behind, Number(v['--clear']));
            for (const under of [surface, mix(surface, v['--ink'], 0.09), v['--pane'], v['--raised']]) {
              for (const text of ['--ink', '--muted']) {
                if (contrast(v[text], under) < 4.5) bad.push(`${name} ${glass}: ${text} ${contrast(v[text], under).toFixed(2)}`);
              }
            }
          }
          if (contrast(v['--accent'], v['--on-accent']) < 4.5) bad.push(`${name}: botão`);
          if (contrast(v['--danger'], v['--on-danger']) < 4.5) bad.push(`${name}: eliminar`);
          if (contrast(v['--accent'], v['--pane']) < 3) bad.push(`${name}: destaque`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('nos 8 temas o vidro continua a ser vidro', () => {
    for (const colors of Object.values(THEMES)) {
      expect(Number(toVariables({ ...DEFAULT_LOOK, colors })['--clear'])).toBeGreaterThan(0.3);
    }
  });

  it('há sempre uma cor de texto legível', () => {
    [...EXTREMES, ...SPREAD].forEach(color => expect(contrast(textOn(color), color)).toBeGreaterThanOrEqual(4.5));
  });

  it('o CSS começa com os valores do tema inicial', () => {
    const css = readFileSync('index.css', 'utf8');
    const root = css.match(/:root \{([^}]*)\}/)![1];
    for (const [name, value] of Object.entries(toVariables(DEFAULT_LOOK))) expect(root).toContain(`${name}: ${value};`);
  });

  it('uma aparência guardada estragada nunca impede a app de abrir', () => {
    for (const data of [null, 1, 'x', {}, { colors: ['red'], glass: 'x', pattern: 3 }, { theme: 'toString' }]) {
      expect(parseLook(data)).toEqual(DEFAULT_LOOK);
    }
    const look: Look = { theme: null, colors: ['#111111', '#222222', '#333333', '#444444'], glass: 20, pattern: 'plain', isSolid: true, isCalm: true };
    expect(parseLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
    expect(parseLook({ ...look, glass: 900 }).glass).toBe(100);
  });
});

it('nenhum componente tem cores fixas', () => {
  const files = ['src/App.tsx', ...readdirSync('src/components').map(name => `src/components/${name}`)];
  const fixed = /\b(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b|\b(bg|text|border|ring)-(white|black)\b|#[0-9a-f]{6}\b/i;
  const found = files.flatMap(file =>
    readFileSync(file, 'utf8').split('\n').filter(line => fixed.test(line)).map(line => `${file}: ${line.trim()}`)
  );
  expect(found).toEqual([]);
});
