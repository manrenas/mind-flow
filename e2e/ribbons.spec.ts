import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';
import { makeMap, seedLegacy, settled, topics } from './helpers';

const STYLES = ['solid', 'dashed', 'dotted'] as const;
const COLORS = ['#ff0000', '#00aa00', '#0000ff'];

async function exportAs(page: Page, name: RegExp) {
  await page.getByRole('button', { name: 'Exportar' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name }).click();
  return readFile(await (await downloading).path());
}

/** Quantos pontos de cada cor tem a imagem, por unidade de área do mapa */
const countColors = (page: Page, src: string, scale: number) =>
  page.evaluate(async ({ src, scale }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width * scale, height: img.height * scale });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    const count = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 200 && g < 60 && b < 60) count[0]++;
      if (r < 60 && g > 130 && b < 60) count[1]++;
      if (r < 60 && g < 60 && b > 200) count[2]++;
    }
    return count.map(n => n / 9);
  }, { src, scale });

for (const lineType of ['curved', 'straight', 'orthogonal']) {
  test(`as fitas são iguais no ecrã, no SVG e no PNG: ${lineType}`, async ({ page, context }) => {
    await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
    const nodes = [
      makeTopic('r', null),
      ...STYLES.map((lineStyle, i) =>
        makeTopic(`t${i}`, 'r', { x: 380, y: (i - 1) * 120, lineStyle, lineColor: COLORS[i], lineWidth: 6 })
      ),
    ];
    await seedLegacy(context, [makeMap('um', { nodes, lineType })]);
    await page.goto('/');
    await expect(topics(page)).toHaveCount(4);

    await settled(page);
    const onScreen = await page.locator('#mindmap-main-canvas svg path[data-line]').evaluateAll(paths =>
      paths.map(p => [p.getAttribute('d'), p.getAttribute('fill')])
    );
    expect(onScreen).toHaveLength(3);
    const svg = (await exportAs(page, /SVG/)).toString();
    const exported = [...svg.matchAll(/<path d="([^"]*)" fill="([^"]*)"/g)].map(m => [m[1], m[2]]);
    expect(exported).toEqual(onScreen);

    const png = (await exportAs(page, /PNG/)).toString('base64');
    const fromPNG = await countColors(page, `data:image/png;base64,${png}`, 1);
    const fromSVG = await countColors(page, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, 3);
    fromPNG.forEach((area, i) => {
      expect(area).toBeGreaterThan(200);
      expect(Math.abs(area - fromSVG[i]) / area).toBeLessThan(0.03);
    });
    // Tracejado e pontilhado têm falhas
    expect(fromPNG[1]).toBeLessThan(fromPNG[0] * 0.85);
  });
}
