import { expect, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';
import { makeMap, notice, openList, seedLegacy, settled, topics } from './helpers';

const NODES = [
  makeTopic('r', null),
  makeTopic('a', 'r', { x: 260, y: -90 }),
  makeTopic('a1', 'a', { x: 500, y: -140 }),
  makeTopic('a2', 'a', { x: 500, y: -40 }),
  makeTopic('b', 'r', { x: 260, y: 90 }),
];

/** O que está a mexer, com o que muda em cada animação */
const readActive = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().filter(a => a.playState === 'running').map(a => {
      const effect = a.effect as KeyframeEffect;
      return { on: (effect.target as Element).className.toString().slice(0, 200), changes: effect.getKeyframes().flatMap(k => Object.keys(k)) };
    })
  );

/** Tudo dez vezes mais devagar, para dar tempo de ver a meio */
const slowDown = (page: Page) =>
  page.addStyleTag({ content: ':root { --fast: 1.8s !important; --respond: 3.2s !important; --enter: 3.4s !important; --glide: 4.2s !important; }' });

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await seedLegacy(context, [makeMap('um', { nodes: NODES }), makeMap('dois')]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(5);
  await settled(page);
});

test('painéis, menu do tópico e avisos entram e saem, sem animar o desfoque', async ({ page }) => {
  await slowDown(page);
  const seen: { on: string; changes: string[] }[] = [];
  const look = async () => seen.push(...(await readActive(page)));

  await page.locator('#node-a').click();
  await look();
  await openList(page);
  await look();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('x') });
  await expect(notice(page)).toBeVisible();
  await look();
  for (const name of ['enter-menu', 'enter-panel', 'enter-notice']) expect(seen.map(s => s.on).join('\n')).toContain(name);

  // A saída é uma cópia que ninguém pode usar nem ler
  await notice(page).getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary')).toHaveCount(0);
  const ghosts = page.locator('[data-leaving]');
  await expect(ghosts).toHaveCount(2);
  for (const ghost of await ghosts.all()) {
    await expect(ghost).toHaveAttribute('inert');
    await expect(ghost).toHaveAttribute('aria-hidden', 'true');
  }
  await look();
  await expect(ghosts).toHaveCount(0);

  const changed = new Set(seen.flatMap(s => s.changes));
  for (const name of changed) expect(name).not.toMatch(/filter|blur/i);
});

test('mudar de separador leva o painel à nova altura, e o mapa conta logo com ela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.locator('#node-a').click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await settled(page);
  await slowDown(page);
  const panel = page.getByRole('complementary');
  const before = (await panel.boundingBox())!.height;
  await page.getByRole('tab', { name: 'Forma' }).click();
  const during = (await panel.boundingBox())!.height;
  const final = Number(await panel.getAttribute('data-height'));
  expect(final).toBeLessThan(before - 40);
  expect(during).toBeGreaterThan(final + 20);
  await settled(page);
  expect((await panel.boundingBox())!.height).toBeCloseTo(final, 0);
});

test('quem pede menos movimento ao sistema não vê nenhuma animação', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const expectStill = async () => {
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect(page.locator('[data-leaving], [data-moving]')).toHaveCount(0);
  };
  await page.locator('#node-a').click();
  await expectStill();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await expectStill();
  await page.getByRole('tab', { name: 'Texto' }).click();
  await expectStill();
  await page.keyboard.press('Escape');
  await expectStill();
});
