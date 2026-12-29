import { describe, expect, it } from 'vitest';
import { getConnectorPath } from './connector';
import { buildSVG, getPNGScale, toFilename } from './export';
import { measureTopic } from './measure';
import { makeTopic, makeVariedMap } from './testMaps';
import { fitView, zoomAt } from './viewport';

describe('measureTopic', () => {
  it('não perde texto ao partir em linhas', () => {
    makeVariedMap(50).forEach(node => {
      const { lines } = measureTopic(node);
      expect(lines.join('').replace(/\s/g, '')).toBe(node.text.replace(/\s/g, ''));
    });
  });

  it('mantém as quebras de linha, incluindo linhas vazias', () => {
    expect(measureTopic(makeTopic('a', null, { text: 'um\n\ntrês' })).lines).toEqual(['um', '', 'três']);
  });

  it('parte palavras compridas sem cortar emojis', () => {
    const { lines } = measureTopic(makeTopic('a', null, { text: '👨‍👩‍👧'.repeat(12) }));
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach(line => expect(line.replaceAll('👨‍👩‍👧', '')).toBe(''));
  });
});

describe('getConnectorPath', () => {
  it('sai da borda do pai e chega à borda do filho', () => {
    const parent = makeTopic('a', null);
    const child = makeTopic('b', 'a', { x: -400, y: 50 });
    const { width } = measureTopic(parent);
    expect(getConnectorPath(parent, child, 'straight')).toBe(`M ${-width / 2} 0 L ${-400 + width / 2} 50`);
  });

  it('usa o topo e a base quando um está por cima do outro', () => {
    const parent = makeTopic('a', null);
    const child = makeTopic('b', 'a', { x: 10, y: 300 });
    const { height } = measureTopic(parent);
    expect(getConnectorPath(parent, child, 'straight')).toBe(`M 0 ${height / 2} L 10 ${300 - height / 2}`);
  });
});

describe('exportação', () => {
  it('cria nomes de ficheiro sem acentos', () => {
    expect(toFilename('Análise')).toBe('analise');
    expect(toFilename(' Revisão de Ciências 📚 ')).toBe('revisao_de_ciencias');
    expect(toFilename('🎯')).toBe('mapa_mental');
  });

  it('limita a escala em mapas muito grandes', () => {
    expect(getPNGScale(1000, 800)).toBe(3);
    for (const [w, h] of [[3000, 12000], [40000, 300], [20000, 20000]]) {
      const scale = getPNGScale(w, h);
      expect(w * scale * h * scale).toBeLessThanOrEqual(16_000_001);
      expect(Math.max(w, h) * scale).toBeLessThanOrEqual(16_000.01);
    }
  });

  it('calcula os limites pelas caixas e protege o texto', () => {
    const node = makeTopic('a', null, { text: '<b>"&' });
    const map = { id: 'm', name: 'm', nodes: [node], createdAt: '', updatedAt: '', themeColor: '', gridType: 'dots', lineType: 'curved' } as const;
    const { svg, width } = buildSVG({ ...map, nodes: [node] });
    expect(width).toBe(measureTopic(node).width + 96);
    expect(svg).toContain('&lt;b&gt;&quot;&amp;');
  });
});

describe('vista', () => {
  it('mostra o mapa inteiro, mesmo com 200 tópicos num ecrã de telemóvel', () => {
    const nodes = makeVariedMap(200).map((n, i) => ({ ...n, y: i * 100 }));
    const v = fitView(nodes, { width: 390, height: 730, coveredBottom: 0 });
    nodes.forEach(n => {
      const { height } = measureTopic(n);
      expect((n.y - height / 2) * v.zoom + v.y).toBeGreaterThanOrEqual(0);
      expect((n.y + height / 2) * v.zoom + v.y).toBeLessThanOrEqual(730);
    });
  });

  it('faz zoom sem mover o ponto indicado', () => {
    const v = zoomAt({ x: 30, y: -20, zoom: 1 }, { x: 200, y: 100 }, 2);
    expect((200 - v.x) / v.zoom).toBeCloseTo(170);
    expect((100 - v.y) / v.zoom).toBeCloseTo(120);
  });
});
