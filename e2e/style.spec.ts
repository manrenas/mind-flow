import { expect, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';
import { dump, makeMap, saveState, seedLegacy, topics } from './helpers';

const panel = (page: Page) => page.getByRole('complementary', { name: 'Estilo do tópico' });
const undo = (page: Page) => page.getByRole('button', { name: 'Desfazer' });
const openTab = async (page: Page, id: string, tab?: string) => {
  await page.locator(`#node-${id}`).click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  if (tab) await panel(page).getByRole('tab', { name: tab }).click();
};
const readNodes = async (page: Page) => {
  await expect(saveState(page)).toHaveText('Guardado neste navegador');
  return JSON.parse((await dump(page))['mind_flow:map:um']).map.nodes as any[];
};
const readNode = async (page: Page, id: string) => (await readNodes(page)).find(n => n.id === id);

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  const nodes = [
    makeTopic('r', null),
    makeTopic('neto', 'a', { x: 420, y: -60, textColor: '#92400e', lineColor: '#00aa00', lineWidth: 5, lineStyle: 'dotted' }),
    makeTopic('a', 'r', { x: 220, y: -60, color: '#f59e0b', textColor: '#ffffff', lineColor: '#f59e0b' }),
    makeTopic('b', 'r', { x: 220, y: 60 }),
  ];
  await seedLegacy(context, [makeMap('um', { nodes })]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(4);
});

for (const [width, height] of [[360, 640], [360, 740], [390, 780], [1280, 800]]) {
  test(`a ${width}×${height}, todas as cores se veem sem deslizar`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTab(page, 'a');
    const colors = panel(page).getByRole('button', { name: /^Cor #/ });
    await expect(colors).toHaveCount(18);
    const box = (await panel(page).boundingBox())!;
    for (const color of await colors.all()) {
      await expect(color).toBeInViewport({ ratio: 1 });
      const { y, height: h } = (await color.boundingBox())!;
      expect(y + h).toBeLessThanOrEqual(box.y + box.height);
    }
  });
}

test('os separadores têm tudo o que o painel já fazia', async ({ page }) => {
  await openTab(page, 'a', 'Texto');
  await panel(page).getByPlaceholder('Escreve o texto...').fill('Outro texto');
  await panel(page).getByRole('button', { name: 'Negrito' }).click();
  await panel(page).getByRole('button', { name: 'Itálico' }).click();
  await panel(page).getByRole('slider', { name: 'Tamanho da letra' }).fill('22');
  await panel(page).getByRole('button', { name: 'Escuro' }).click();
  await panel(page).getByRole('tab', { name: 'Forma' }).click();
  await panel(page).getByRole('button', { name: 'Nuvem' }).click();
  await panel(page).getByRole('tab', { name: 'Linha' }).click();
  await panel(page).getByRole('button', { name: 'Tracejado' }).click();
  await panel(page).getByRole('slider', { name: 'Espessura' }).fill('7');
  await panel(page).getByLabel('Cor da linha').fill('#123456');
  expect(await readNode(page, 'a')).toMatchObject({
    text: 'Outro texto', isBold: true, isItalic: true, fontSize: 22, textColor: '#1E293B', shape: 'cloud',
    lineStyle: 'dashed', lineWidth: 7, lineColor: '#123456', color: '#f59e0b',
  });

  // Uma cor de texto à escolha, e a automática
  await panel(page).getByRole('tab', { name: 'Texto' }).click();
  await panel(page).getByLabel('Outra cor do texto').fill('#4a0404');
  expect((await readNode(page, 'a')).textColor).toBe('#4a0404');
  await panel(page).getByRole('button', { name: 'Automática' }).click();
  expect((await readNode(page, 'a')).textColor).toBe('#14181f');

  // As setas mudam de separador, e a raiz não tem o da linha
  await panel(page).getByRole('tab', { name: 'Texto' }).press('ArrowRight');
  await expect(panel(page).getByRole('tab', { name: 'Forma' })).toBeFocused();
  await expect(panel(page).getByRole('tab', { name: 'Forma' })).toHaveAttribute('aria-selected', 'true');
  await panel(page).getByRole('tab', { name: 'Linha' }).click();
  await page.locator('#node-r').click();
  await expect(panel(page).getByRole('tab')).toHaveText(['Cor', 'Texto', 'Forma']);
});

test('mudar a cor nunca deixa o texto ilegível, e a linha acompanha se tinha a mesma cor', async ({ page }) => {
  await openTab(page, 'b');
  await panel(page).getByRole('button', { name: 'Cor #0f172a' }).click();
  expect(await readNode(page, 'b')).toMatchObject({ color: '#0f172a', borderColor: '#0f172a', textColor: '#ffffff' });
  await panel(page).getByRole('button', { name: 'Cor #fef3c7' }).click();
  expect((await readNode(page, 'b')).textColor).toBe('#14181f');
});

test('"Pintar o ramo todo" é um só passo no Desfazer', async ({ page }) => {
  const before = await readNodes(page);
  await openTab(page, 'a');
  await expect(panel(page).getByRole('switch', { name: 'Pintar o ramo todo' })).toBeChecked();
  // Arrastar o dedo pela paleta do sistema dá muitas cores seguidas
  await panel(page).getByLabel('Outra cor').evaluate((input: HTMLInputElement) => {
    const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
    for (const color of ['#101010', '#6d28d0', '#6d28d9']) {
      set!.call(input, color);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const after = await readNodes(page);
  const get = (id: string) => after.find(n => n.id === id);
  expect(get('a')).toMatchObject({ color: '#6d28d9', borderColor: '#6d28d9', textColor: '#ffffff', lineColor: '#6d28d9' });
  // O filho fica claro, com a linha da cor do ramo; espessura, traço e posição não mudam
  expect(get('neto')).toMatchObject({ color: '#e8ddf9', lineColor: '#6d28d9', lineWidth: 5, lineStyle: 'dotted', x: 420, y: -60 });
  expect(get('b')).toEqual(before.find(n => n.id === 'b'));
  expect(get('r')).toEqual(before.find(n => n.id === 'r'));
  await undo(page).click();
  expect(await readNodes(page)).toEqual(before);
  await expect(undo(page)).toBeDisabled();
});

test('sem "Pintar o ramo todo" só muda o tópico, e a opção só aparece quando há ramo', async ({ page }) => {
  const before = await readNodes(page);
  await openTab(page, 'a');
  await panel(page).getByText('Pintar o ramo todo').click();
  await panel(page).getByRole('button', { name: 'Cor #1d4ed8' }).click();
  const after = await readNodes(page);
  expect(after.filter(n => n.id !== 'a')).toEqual(before.filter(n => n.id !== 'a'));
  for (const id of ['b', 'r']) {
    await page.locator(`#node-${id}`).click();
    await expect(panel(page).getByRole('tablist')).toBeVisible();
    await expect(panel(page).getByRole('switch')).toHaveCount(0);
  }
});

test('escrever no painel mantém as quebras de linha, e o campo cresce até 4 linhas', async ({ page }) => {
  await openTab(page, 'a', 'Texto');
  const field = panel(page).getByPlaceholder('Escreve o texto...');
  const readHeight = async () => (await field.boundingBox())!.height;
  const single = await readHeight();
  await field.fill('linha 1\nlinha 2');
  const double = await readHeight();
  expect(double).toBeGreaterThan(single + 15);
  await field.press('End');
  await page.keyboard.type('!');
  expect((await readNode(page, 'a')).text).toBe('linha 1\nlinha 2!');
  await expect(page.locator('#node-a > span')).toHaveText(['linha 1', 'linha 2!']);

  await field.fill('1\n2\n3\n4');
  const four = await readHeight();
  await field.fill('1\n2\n3\n4\n5\n6');
  expect(await readHeight()).toBe(four);
  expect(four).toBeGreaterThan(double + 30);
  await field.fill('curto');
  expect(await readHeight()).toBe(single);
});
