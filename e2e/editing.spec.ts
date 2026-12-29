import { expect, Page, test } from '@playwright/test';

const topics = (page: Page) => page.locator('.mind-map-node');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Texto do tópico' });
const undo = (page: Page) => page.getByRole('button', { name: 'Desfazer' });
/** Onde está cada tópico no mapa, e o que se vê do mapa */
const readMap = (page: Page) =>
  topics(page).evaluateAll(all => [
    (all[0].parentElement as HTMLElement).style.transform,
    ...all.map(n => `${n.firstElementChild!.id} ${(n as HTMLElement).style.left} ${(n as HTMLElement).style.top}`),
  ]);

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.goto('/');
  await expect(topics(page)).toHaveCount(13);
});

const closings: Record<string, (page: Page) => Promise<void>> = {
  'em Cancelar': page => dialog(page).getByRole('button', { name: 'Cancelar' }).click(),
  'no ✕': page => dialog(page).getByRole('button', { name: 'Fechar' }).click(),
  'com Escape': page => page.keyboard.press('Escape'),
  'fora da janela': page => page.mouse.click(5, 5),
  'ao guardar sem texto': async page => {
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
  },
};
for (const [how, close] of Object.entries(closings)) {
  test(`fechar ${how} um tópico acabado de criar não deixa rasto`, async ({ page }) => {
    const before = await readMap(page);
    await page.locator('#node-branch-2').click();
    await page.keyboard.press('Tab');
    await expect(topics(page)).toHaveCount(14);
    expect(await readMap(page)).not.toEqual(before); // os vizinhos deram espaço
    await page.keyboard.type('Escrevi isto');
    await page.keyboard.press('Control+z'); // na janela não mexe no mapa
    await expect(topics(page)).toHaveCount(14);
    await close(page);
    await expect(dialog(page)).toHaveCount(0);
    expect(await readMap(page)).toEqual(before);
    await expect(undo(page)).toBeDisabled();
    await page.reload();
    await expect(topics(page)).toHaveCount(13);
  });
}

test('o texto inicial aparece selecionado, e criar um tópico é um só passo', async ({ page }) => {
  const before = await readMap(page);
  await page.locator('#node-branch-2').click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Ideia');
  await expect(dialog(page).getByRole('textbox')).toHaveValue('Ideia');
  await page.keyboard.press('Enter');
  await expect(topics(page).filter({ hasText: /^Ideia$/ })).toHaveCount(1);
  await undo(page).click();
  expect((await readMap(page)).slice(1)).toEqual(before.slice(1));
  await expect(undo(page)).toBeDisabled();
});

test('cancelar a edição de um tópico que já existia não o remove', async ({ page }) => {
  await page.locator('#node-branch-2').dblclick();
  await page.keyboard.press('Escape');
  await expect(topics(page)).toHaveCount(13);
});
