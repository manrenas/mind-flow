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

describe('palavras compridas', () => {
  // Nos testes, cada letra mede 0,6 × o tamanho da letra
  const measure = (text: string, props = {}) => measureTopic(makeTopic('a', null, { text, fontSize: 20, ...props }));
  const shapes = ['rounded', 'rectangle', 'pill', 'cloud', 'circle'] as const;

  it('uma palavra que não cabe em 200 px alarga o tópico, em todos os formatos', () => {
    for (const shape of shapes) {
      const { lines, lineWidths, width } = measure('O Desenvolvimentoso já', { shape }); // 17 letras: 204 px
      expect(lines).toContain('Desenvolvimentoso');
      expect(width).toBeGreaterThan(Math.max(...lineWidths));
    }
  });

  it('só alarga até 320 px, e depois parte a palavra', () => {
    expect(measure('x'.repeat(26)).lines).toEqual(['x'.repeat(26)]); // 312 px
    expect(measure('x'.repeat(27)).lines).toEqual(['x'.repeat(26), 'x']); // 324 px
    for (const shape of shapes) {
      expect(Math.max(...measure('x'.repeat(300), { shape }).lineWidths)).toBeLessThanOrEqual(320);
    }
  });

  it('os tópicos sem palavras compridas ficam exatamente com o mesmo tamanho', () => {
    const texts = ['Sim', 'Análise de concorrentes 📊', 'Um tópico com texto suficiente para ocupar várias linhas dentro da mesma caixa', 'um\n\ntrês', 'x'.repeat(16)];
    const sizes = shapes.map(shape =>
      texts.flatMap(text => [11, 13, 20].map(fontSize => {
        const { width, height, lines } = measure(text, { shape, fontSize });
        return `${width}x${height}/${lines.length}`;
      })).join(' ')
    );
    expect(sizes).toMatchInlineSnapshot(`
      [
        "120x46/1 120x48/1 120x58/1 216x46/1 224x68/2 224x88/2 242x78/3 224x106/4 236x208/6 120x78/3 120x88/3 120x118/3 150x46/1 170x48/1 236x58/1",
        "120x46/1 120x48/1 120x58/1 216x46/1 224x68/2 224x88/2 242x78/3 224x106/4 236x208/6 120x78/3 120x88/3 120x118/3 150x46/1 170x48/1 236x58/1",
        "120x46/1 120x48/1 120x58/1 224x46/1 232x68/2 232x88/2 250x78/3 232x106/4 304x208/6 120x78/3 120x88/3 120x118/3 158x46/1 178x48/1 244x58/1",
        "130x56/1 130x58/1 130x68/1 226x56/1 234x78/2 234x98/2 252x88/3 234x116/4 246x218/6 130x88/3 130x98/3 130x128/3 160x56/1 180x58/1 246x68/1",
        "96x96/1 96x96/1 96x96/1 110x110/3 114x114/3 176x176/3 162x162/6 188x188/7 278x278/7 96x96/3 96x96/3 118x118/3 102x102/2 104x104/2 132x132/3",
      ]
    `);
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
    const v = fitView(nodes, { width: 390, height: 730, covered: { top: 60, right: 0, bottom: 80, left: 0 } });
    nodes.forEach(n => {
      const { height } = measureTopic(n);
      expect((n.y - height / 2) * v.zoom + v.y).toBeGreaterThanOrEqual(60);
      expect((n.y + height / 2) * v.zoom + v.y).toBeLessThanOrEqual(650);
    });
  });

  it('faz zoom sem mover o ponto indicado', () => {
    const v = zoomAt({ x: 30, y: -20, zoom: 1 }, { x: 200, y: 100 }, 2);
    expect((200 - v.x) / v.zoom).toBeCloseTo(170);
    expect((100 - v.y) / v.zoom).toBeCloseTo(120);
  });
});
