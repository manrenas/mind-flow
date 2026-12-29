import { expect, Page, test } from '@playwright/test';
import { dump, empty, fill, makeMap, notice, openList, saveState, seedLegacy, settled, title, topics } from './helpers';

const readMap = async (page: Page, id = 'um') => JSON.parse((await dump(page))[`mind_flow:map:${id}`]).map;

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await context.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    (window as any).writes = 0;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('mind_flow:map:')) (window as any).writes++;
      return setItem.call(this, key, value);
    };
  });
  await seedLegacy(context, [makeMap('um'), makeMap('dois')]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(2);
  await expect(saveState(page)).toHaveText('Guardado neste navegador');
  await page.evaluate(() => ((window as any).writes = 0));
});

test('escrever de seguida grava uma só vez, e o topo diz o que se passa', async ({ page }) => {
  await title(page).fill('');
  await title(page).pressSequentially('Nome novo', { delay: 30 });
  await expect(saveState(page)).toHaveText('A guardar…');
  expect((await readMap(page)).name).toBe('Mapa um');
  await expect(saveState(page)).toHaveText('Guardado neste navegador');
  expect((await readMap(page)).name).toContain('Nome novo');
  expect(await page.evaluate(() => (window as any).writes)).toBe(1);
});

test('uma alteração contínua nunca fica mais de 2 s por gravar', async ({ page }) => {
  await settled(page);
  const box = (await page.locator('#node-a').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  const start = Date.now();
  for (let i = 1; Date.now() - start < 2600; i++) {
    await page.mouse.move(box.x + 20 + i * 2, box.y + 20);
    await page.waitForTimeout(80);
  }
  expect((await readMap(page)).nodes[1].x).toBeGreaterThan(200);
  expect(await page.evaluate(() => (window as any).writes)).toBeLessThanOrEqual(2);
  await page.mouse.up();
});

for (const [how, leave] of Object.entries({
  'ao passar para segundo plano': () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  },
  'ao sair da página': () => window.dispatchEvent(new Event('pagehide')),
})) {
  test(`grava logo ${how}`, async ({ page }) => {
    await title(page).fill('Mesmo a tempo');
    await page.evaluate(leave);
    expect((await readMap(page)).name).toBe('Mesmo a tempo');
  });
}

test('recarregar ou trocar de mapa logo a seguir não perde nada', async ({ page }) => {
  await title(page).fill('Antes de recarregar');
  await page.reload();
  await expect(title(page)).toHaveValue('Antes de recarregar');
  await openList(page);
  await title(page).fill('Antes de trocar');
  await page.getByText('Mapa dois').click();
  expect((await readMap(page)).name).toBe('Antes de trocar');
});

for (const width of [390, 1280]) {
  test(`se não couber, o topo e um aviso dizem-no, a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await fill(page);
    await title(page).click();
    await title(page).fill('Um nome bastante mais comprido do que o anterior');
    await expect(saveState(page)).toHaveText('Não foi possível guardar');
    await expect(saveState(page).getByText('Não foi possível guardar')).toBeVisible();

    const downloading = page.waitForEvent('download');
    await notice(page).getByRole('button', { name: 'Descarregar mapa' }).click();
    expect((await downloading).suggestedFilename()).toContain('.json');

    // Só neste estado se pergunta antes de fechar
    const asking = page.waitForEvent('dialog');
    const closing = page.close({ runBeforeUnload: true });
    const dialog = await asking;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
    await closing;

    await empty(page);
    await title(page).fill('Agora cabe');
    await expect(saveState(page)).toHaveText('Guardado neste navegador');
    await expect(notice(page)).toHaveCount(0);
    expect((await readMap(page)).name).toBe('Agora cabe');
  });
}
