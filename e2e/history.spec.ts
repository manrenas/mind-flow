import { expect, Locator, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';
import { dump, makeMap, openList, seedLegacy, title, topics, settled } from './helpers';

const undo = (page: Page) => page.getByRole('button', { name: 'Desfazer' });
const redo = (page: Page) => page.getByRole('button', { name: 'Refazer' });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Estilo do tópico' });
/** Tudo menos o contorno, que muda com a seleção */
const readTopics = (page: Page) =>
  topics(page).evaluateAll(all =>
    all.map(n => [(n as HTMLElement).style.left, (n as HTMLElement).style.top, n.firstElementChild!.getAttribute('style')!.replace(/border-color[^;]*;/, ''), n.textContent].join('|'))
  );
/** Desfaz uma vez e confirma que ficou tudo como estava, sem mais nada para desfazer */
async function expectOneStep(page: Page, before: string[]) {
  await expect(undo(page)).toBeEnabled();
  expect(await readTopics(page)).not.toEqual(before);
  await undo(page).click();
  expect(await readTopics(page)).toEqual(before);
  await expect(undo(page)).toBeDisabled();
}
async function drag(page: Page, topic: Locator, dx: number, dy: number) {
  await settled(page);
  const box = (await topic.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}
const openPanel = async (page: Page, id: string, tab = 'Texto') => {
  await page.locator(`#node-${id}`).click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await panel(page).getByRole('tab', { name: tab }).click();
};

// Um botão desativado falha depressa
test.use({ actionTimeout: 3000 });

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  const nodes = [
    makeTopic('r', null),
    makeTopic('a', 'r', { x: 250, y: -40 }),
    makeTopic('b', 'r', { x: 250, y: 30 }),
    makeTopic('c', 'r', { x: 250, y: 100 }),
  ];
  await seedLegacy(context, [makeMap('um', { nodes }), makeMap('dois', { nodes })]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(4);
});

test('um arrasto é um passo, e outro arrasto é outro', async ({ page }) => {
  const start = await readTopics(page);
  await drag(page, page.locator('#node-b'), 60, 90);
  const middle = await readTopics(page);
  await drag(page, page.locator('#node-b'), 40, 20);
  await undo(page).click();
  expect(await readTopics(page)).toEqual(middle);
  await undo(page).click();
  expect(await readTopics(page)).toEqual(start);
  await expect(undo(page)).toBeDisabled();
  await redo(page).click();
  expect(await readTopics(page)).toEqual(middle);
});

test('escrever no painel é um passo, até sair do campo', async ({ page }) => {
  const before = await readTopics(page);
  await openPanel(page, 'b');
  const field = panel(page).getByPlaceholder('Escreve o texto...');
  await field.click();
  await page.keyboard.type(' com mais texto, para o tópico crescer bastante');
  await expectOneStep(page, before);

  await openPanel(page, 'b');
  await field.fill('um');
  await field.blur();
  await field.fill('dois');
  await undo(page).click();
  await expect(page.locator('#node-b')).toHaveText('um');
});

test('um slider com uma pausa a meio é um passo, e repõe as posições exatas', async ({ page }) => {
  const before = await readTopics(page);
  await openPanel(page, 'b');
  await settled(page);
  const box = (await panel(page).getByRole('slider').first().boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 });
  await page.waitForTimeout(700); // já foi gravado
  await page.mouse.move(box.x + box.width * 0.95, y, { steps: 5 });
  await page.mouse.up();
  await expectOneStep(page, before);
});

test('uma tecla premida num slider é um passo', async ({ page }) => {
  const before = await readTopics(page);
  await openPanel(page, 'b');
  await panel(page).getByRole('slider').first().focus();
  for (let i = 0; i < 6; i++) await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  await expectOneStep(page, before);
});

test('escolher uma cor é um passo, e escolher outra é outro', async ({ page }) => {
  const before = await readTopics(page);
  await openPanel(page, 'b', 'Cor');
  const pick = (colors: string[]) =>
    panel(page).locator('input[type=color]').first().evaluate((input: HTMLInputElement, all) => {
      const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
      for (const color of all) {
        set!.call(input, color);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, colors);
  await pick(['#111111', '#222222', '#333333']);
  await pick(['#444444', '#555555']);
  await undo(page).click();
  await expect(page.locator('#node-b')).toHaveCSS('background-color', 'rgb(51, 51, 51)');
  await undo(page).click();
  expect(await readTopics(page)).toEqual(before);
  await expect(undo(page)).toBeDisabled();
});

test('cada mapa tem o seu histórico', async ({ page }) => {
  const before = await readTopics(page);
  await drag(page, page.locator('#node-b'), 60, 90);
  const moved = await readTopics(page);
  await openList(page);
  await page.getByText('Mapa dois').click();
  await expect(title(page)).toHaveValue('Mapa dois');
  await expect(undo(page)).toBeDisabled();
  await page.keyboard.press('Control+z');
  await drag(page, page.locator('#node-c'), 30, 60);
  await undo(page).click();
  expect(await readTopics(page)).toEqual(before);

  await openList(page);
  await page.getByText('Mapa um').click();
  expect(await readTopics(page)).toEqual(moved);
  await undo(page).click();
  expect(await readTopics(page)).toEqual(before);
});

test('desfazer não muda o nome, nem apaga um mapa acabado de criar', async ({ page }) => {
  await drag(page, page.locator('#node-b'), 60, 90);
  await title(page).fill('Nome novo');
  await title(page).blur();
  await undo(page).click();
  await expect(title(page)).toHaveValue('Nome novo');
  await expect(undo(page)).toBeDisabled();

  await openList(page);
  await page.getByRole('button', { name: 'Criar novo mapa' }).click();
  await expect(topics(page)).toHaveCount(1);
  await expect(undo(page)).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(topics(page)).toHaveCount(1);
});

test('guardar sem mudar nada não cria um passo', async ({ page }) => {
  await page.locator('#node-b').dblclick();
  await page.keyboard.press('Enter');
  await expect(undo(page)).toBeDisabled();
});

test('o que se desfaz também fica gravado', async ({ page }) => {
  await drag(page, page.locator('#node-b'), 60, 90);
  await undo(page).click();
  await page.reload();
  await expect(topics(page)).toHaveCount(4);
  expect(JSON.parse((await dump(page))['mind_flow:map:um']).map.nodes[2]).toMatchObject({ x: 250, y: 30 });
});

/** Onde ficaram os tópicos, do que está gravado */
const readPlaces = async (page: Page) => {
  await expect(page.getByTestId('save-state')).toHaveText('Guardado neste navegador');
  const { nodes } = JSON.parse((await dump(page))['mind_flow:map:um']).map;
  return Object.fromEntries(nodes.map((n: any) => [n.id, [n.x, n.y]])) as Record<string, number[]>;
};

test('arrastar um tópico leva o ramo todo, num só passo', async ({ page }) => {
  const nodes = [
    makeTopic('r', null),
    makeTopic('a1', 'a', { x: 400.5, y: -90 }), // um filho pode vir antes do pai
    makeTopic('a', 'r', { x: 200, y: -60 }),
    makeTopic('a11', 'a1', { x: 560, y: -120 }),
    makeTopic('b', 'r', { x: 200, y: 60 }),
  ];
  await page.evaluate(map => {
    localStorage.setItem('mind_flow:map:um', JSON.stringify({ version: 2, rev: 9, base: null, map }));
  }, makeMap('um', { nodes }));
  await page.reload();
  await expect(topics(page)).toHaveCount(5);
  const before = await readPlaces(page);

  await drag(page, page.locator('#node-a'), 30, 90);
  const after = await readPlaces(page);
  const shift = [after.a[0] - before.a[0], after.a[1] - before.a[1]];
  expect(shift[1]).toBeGreaterThan(50);
  for (const id of ['a1', 'a11']) expect(after[id]).toEqual([before[id][0] + shift[0], before[id][1] + shift[1]]);
  for (const id of ['r', 'b']) expect(after[id]).toEqual(before[id]);
  await undo(page).click();
  expect(await readPlaces(page)).toEqual(before);
  await expect(undo(page)).toBeDisabled();

  // Com Alt, só o tópico
  await page.keyboard.down('Alt');
  await drag(page, page.locator('#node-a'), 30, 90);
  await page.keyboard.up('Alt');
  const alone = await readPlaces(page);
  expect(alone.a).not.toEqual(before.a);
  for (const id of ['r', 'b', 'a1', 'a11']) expect(alone[id]).toEqual(before[id]);
});
