import { expect, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';

const topics = (page: Page) => page.locator('.mind-map-node');
const notice = (page: Page) => page.getByTestId('notice');

const makeMap = (id: string, props: object = {}) => ({
  id,
  name: `Mapa ${id}`,
  nodes: [makeTopic('r', null, { text: `Raiz ${id}` }), makeTopic('a', 'r', { x: 200 })],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  themeColor: '#8B5CF6',
  gridType: 'dots',
  lineType: 'curved',
  ...props,
});

test.beforeEach(async ({ page }) => {
  await page.context().route(/^https?:\/\/(?!localhost)/, route => route.abort());
  // Nenhuma mensagem pode vir em janelas do browser
  page.on('dialog', dialog => {
    throw new Error(`alert ou confirm inesperado: ${dialog.message()}`);
  });
});

const importFile = (page: Page, content: unknown) =>
  page.locator('input[type=file]').setInputFiles({
    name: 'mapa.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
  });

test.describe('importar', () => {
  for (const [name, content] of [
    ['só com tópicos vazios', makeMap('x', { nodes: [null] })],
    ['que não é JSON', 'olá'],
    ['com outra coisa', { a: 1 }],
  ] as const) {
    test(`um ficheiro ${name} é recusado e nada muda`, async ({ page }) => {
      await page.goto('/');
      await expect(topics(page)).toHaveCount(13);
      const before = await page.evaluate(() => JSON.stringify(localStorage));
      await importFile(page, content);
      await expect(notice(page)).toContainText('Este ficheiro não é um mapa do Mind Flow. Nada foi alterado.');
      await expect(topics(page)).toHaveCount(13);
      expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
      await page.reload();
      await expect(topics(page)).toHaveCount(13);
    });
  }

  test('um mapa bom entra, com um aviso que se pode fechar', async ({ page }) => {
    await page.goto('/');
    await importFile(page, makeMap('x'));
    await expect(notice(page)).toContainText('Mapa «Mapa x» importado.');
    await expect(topics(page)).toHaveCount(2);
    await notice(page).getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(notice(page)).toHaveCount(0);
  });

  test('um mapa estragado é reparado, e o aviso diz o que mudou', async ({ page }) => {
    await page.goto('/');
    const map = makeMap('x');
    await importFile(page, { ...map, nodes: [null, ...map.nodes, makeTopic('b', 'fantasma')] });
    await expect(notice(page)).toContainText('O mapa «Mapa x» tinha 2 problemas e foi reparado.');
    await notice(page).getByRole('button', { name: 'Ver detalhes' }).click();
    await expect(notice(page)).toContainText('1 tópico vazio removido');
    await expect(topics(page)).toHaveCount(3);
  });
});

test('uma exportação PNG que falha avisa na interface', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.toBlob = callback => callback(null);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('button', { name: /PNG/ }).click();
  await expect(notice(page)).toContainText('Não foi possível exportar a imagem PNG');
});
