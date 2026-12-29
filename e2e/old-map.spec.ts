import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { dump, seedLegacy, topics } from './helpers';

test('um mapa antigo abre com os mesmos dados: só muda o desenho', async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  const legacy = await readFile('src/utils/fixtures/mind_flow_maps.json', 'utf8');
  const maps = JSON.parse(legacy);
  await seedLegacy(context, maps);
  await page.goto('/');
  for (const map of maps) {
    await page.getByTitle('Os meus mapas').click();
    await page.getByRole('button', { name: map.name, exact: false }).filter({ hasText: /\d{2}\/\d{2}/ }).filter({ hasText: map.name }).first().click();
    await expect(topics(page)).toHaveCount(map.nodes.length);
    // Cores, textos, formas e posições no ecrã são os do mapa
    const shown = await topics(page).evaluateAll(all =>
      all.map(n => {
        const box = n.firstElementChild as HTMLElement;
        const { left, top } = (n as HTMLElement).style;
        return { id: box.id.slice(5), x: parseFloat(left), y: parseFloat(top), text: box.textContent!.replace(/[\s\u200b]/g, ''), color: box.style.backgroundColor, ink: box.style.color };
      })
    );
    const toRGB = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
    expect(shown).toEqual(
      map.nodes.map((n: any) => ({ id: n.id, x: n.x, y: n.y, text: n.text.replace(/\s/g, ''), color: toRGB(n.color), ink: toRGB(n.textColor) }))
    );
  }
  await page.waitForTimeout(700);
  const data = await dump(page);
  expect(data.mind_flow_maps).toBe(JSON.stringify(maps));
  for (const map of maps) expect(JSON.parse(data[`mind_flow:map:${map.id}`]).map).toEqual(map);
});
