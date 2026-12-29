import { expect, Page, test } from '@playwright/test';
import { dump, empty, fill, makeMap, notice, openList, seed, seedLegacy, settled, title, topics } from './helpers';

test.use({ actionTimeout: 3000 });

const DAY = 24 * 60 * 60 * 1000;
const readRecord = async (page: Page, id: string) => JSON.parse((await dump(page))[`mind_flow:map:${id}`] ?? 'null');
const remove = async (page: Page, id: string) => {
  await page.getByText(`Mapa ${id}`, { exact: true }).hover();
  await page.getByRole('button', { name: `Eliminar Mapa ${id}`, exact: true }).click();
};
const deletedSection = (page: Page) => page.getByRole('region', { name: 'Eliminados' });
const openDeleted = (page: Page) => page.getByRole('button', { name: /^Eliminados/ }).click();
const deletedNames = (page: Page) => deletedSection(page).getByRole('listitem').locator('p:first-child');
const dragTopic = async (page: Page) => {
  await settled(page);
  const box = (await page.locator('#node-a').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 120, { steps: 4 });
  await page.mouse.up();
};

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  page.on('dialog', dialog => {
    throw new Error(`janela do browser inesperada: ${dialog.message()}`);
  });
});

test.describe('com três mapas', () => {
  test.beforeEach(async ({ page, context }) => {
    await seedLegacy(context, [makeMap('um'), makeMap('dois'), makeMap('três')]);
    await page.goto('/');
    await expect(topics(page)).toHaveCount(2);
  });

  test('"Anular" repõe o mapa no lugar, com as últimas alterações e o seu Desfazer', async ({ page }) => {
    await dragTopic(page);
    const readPlace = () => topics(page).nth(1).evaluate(n => [(n as HTMLElement).style.left, (n as HTMLElement).style.top]);
    const place = await readPlace();
    await openList(page);
    await remove(page, 'um');
    await expect(title(page)).toHaveValue('Mapa dois');
    await expect(notice(page)).toContainText('Mapa «Mapa um» eliminado');
    await notice(page).getByRole('button', { name: 'Anular' }).click();
    await expect(notice(page)).toHaveCount(0);
    await expect(title(page)).toHaveValue('Mapa um');
    await expect(page.getByText(/^Mapa (um|dois|três)$/)).toHaveText(['Mapa um', 'Mapa dois', 'Mapa três']);
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    expect(await readPlace()).toEqual(place);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await page.reload();
    await expect(title(page)).toHaveValue('Mapa um');
    expect((await readRecord(page, 'um')).map.nodes[1].x).toBe(200);
  });

  test('Ctrl+Z anula a eliminação, mas só enquanto o aviso está aberto e nada mais mudou', async ({ page }) => {
    await openList(page);
    await remove(page, 'um');
    await page.keyboard.press('Control+z');
    await expect(title(page)).toHaveValue('Mapa um');
    await expect(notice(page)).toHaveCount(0);

    await remove(page, 'um');
    await notice(page).getByRole('button', { name: 'Fechar aviso' }).click();
    await page.keyboard.press('Control+z');
    await expect(title(page)).toHaveValue('Mapa dois');

    await remove(page, 'dois');
    await expect(title(page)).toHaveValue('Mapa três');
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await dragTopic(page);
    await page.keyboard.press('Control+z'); // desfaz o arrasto
    await expect(title(page)).toHaveValue('Mapa três');
    await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled();
  });

  test('o aviso fecha ao fim de 10 s', async ({ page }) => {
    await page.clock.install();
    await openList(page);
    await remove(page, 'um');
    await page.clock.runFor(9000);
    await expect(notice(page)).toHaveCount(1);
    await page.clock.runFor(1500);
    await expect(notice(page)).toHaveCount(0);
  });

  test('recupera-se em "Eliminados", também depois de recarregar', async ({ page }) => {
    const before = await readRecord(page, 'dois');
    await openList(page);
    await remove(page, 'dois');
    await page.reload();
    await openList(page);
    await openDeleted(page);
    await expect(deletedNames(page)).toHaveText(['Mapa dois']);
    await expect(deletedSection(page)).toContainText('faltam 30 dias');
    await deletedSection(page).getByRole('button', { name: 'Recuperar Mapa dois' }).click();
    await expect(deletedSection(page)).toHaveCount(0);
    expect((await readRecord(page, 'dois')).map).toEqual(before.map);
    await page.reload();
    await openList(page);
    await expect(page.getByText('Mapa dois', { exact: true })).toBeVisible();
  });

  test('"Eliminar definitivamente" pede confirmação, e o mapa não volta', async ({ page }) => {
    await openList(page);
    await remove(page, 'um');
    await remove(page, 'dois');
    await openDeleted(page);
    const erase = deletedSection(page).getByRole('button', { name: 'Eliminar definitivamente Mapa um' });
    await erase.click();
    await expect(deletedSection(page)).toContainText('Não dá para recuperar');
    await deletedSection(page).getByRole('button', { name: 'Cancelar' }).click();
    expect((await readRecord(page, 'um')).deletedAt).toBeTruthy();

    await erase.click();
    await deletedSection(page).getByRole('button', { name: 'Sim, eliminar' }).click();
    await expect(deletedNames(page)).toHaveText(['Mapa dois']);
    expect(await readRecord(page, 'um')).toBeNull();
    // A chave antiga ainda o tem, e nem por isso volta
    await page.reload();
    await page.waitForTimeout(2300);
    await openList(page);
    await expect(page.getByText(/Mapa um/)).toHaveCount(0);
    expect(JSON.parse((await dump(page)).mind_flow_maps)).toHaveLength(3);
  });

  test('"Esvaziar" pede confirmação e só leva os eliminados', async ({ page }) => {
    await openList(page);
    await remove(page, 'um');
    await remove(page, 'dois');
    await openDeleted(page);
    await deletedSection(page).getByRole('button', { name: 'Esvaziar' }).click();
    await expect(deletedSection(page)).toContainText('Eliminar definitivamente 2 mapas?');
    expect(await readRecord(page, 'um')).not.toBeNull();
    await deletedSection(page).getByRole('button', { name: 'Sim, eliminar' }).click();
    await expect(deletedSection(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0); // já não há o que anular
    expect(await readRecord(page, 'um')).toBeNull();
    expect(await readRecord(page, 'dois')).toBeNull();
    expect((await readRecord(page, 'três')).map.name).toBe('Mapa três');
  });

  test('com o armazenamento cheio, elimina, recupera e esvazia', async ({ page }) => {
    await fill(page);
    await openList(page);
    await remove(page, 'um');
    await fill(page);
    await openDeleted(page);
    await deletedSection(page).getByRole('button', { name: 'Recuperar Mapa um' }).click();
    expect((await readRecord(page, 'um')).deletedAt).toBeUndefined();
    await fill(page);
    await remove(page, 'um');
    await openDeleted(page);
    await deletedSection(page).getByRole('button', { name: 'Esvaziar' }).click();
    await deletedSection(page).getByRole('button', { name: 'Sim, eliminar' }).click();
    expect(await readRecord(page, 'um')).toBeNull();
    await empty(page);
  });

  test('a 390 px, tudo cabe na lista', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await openList(page);
    await remove(page, 'um');
    await notice(page).getByRole('button', { name: 'Fechar aviso' }).click();
    await openDeleted(page);
    for (const name of ['Recuperar Mapa um', 'Eliminar definitivamente Mapa um', 'Esvaziar']) {
      await expect(deletedSection(page).getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    // Eliminar o último mapa que resta não é possível
    await remove(page, 'dois');
    await expect(page.getByRole('button', { name: 'Eliminar Mapa três', exact: true })).toHaveCount(0);
  });
});

test('ao fim de 30 dias um eliminado desaparece, antes disso nunca, e os originais ficam', async ({ page, context }) => {
  const record = (id: string, days?: number) =>
    JSON.stringify({
      version: 2,
      rev: '0'.repeat(16),
      ...(days === undefined ? { base: '0'.repeat(16) } : { deletedAt: Date.now() - days * DAY }),
      map: makeMap(id),
    });
  const backup = JSON.stringify({ version: 2, name: 'Velho', createdAt: '2020-01-01T00:00:00.000Z', source: 'x', problems: ['p'], raw: '{}' });
  await seed(context, {
    'mind_flow:map:fica': record('fica'),
    'mind_flow:map:recente': record('recente', 29.9),
    'mind_flow:map:antigo': record('antigo', 30.1),
    'mind_flow:map:futuro': record('futuro', -400), // o relógio andou para trás
    'mind_flow:map:novo-formato': JSON.stringify({ version: 99, deletedAt: 1, map: {} }),
    'mind_flow:backup:velho': backup,
  });
  await page.goto('/');
  await expect(title(page)).toHaveValue('Mapa fica');
  const data = await dump(page);
  expect(data['mind_flow:map:antigo']).toBeUndefined();
  for (const key of ['map:recente', 'map:futuro', 'map:novo-formato']) expect(data[`mind_flow:${key}`]).toBeTruthy();
  expect(data['mind_flow:backup:velho']).toBe(backup);
  await openList(page);
  await openDeleted(page);
  await expect(deletedNames(page)).toHaveCount(2);
  await expect(deletedSection(page)).toContainText('falta 1 dia');
});
