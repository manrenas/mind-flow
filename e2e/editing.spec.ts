import { expect, Page, test } from '@playwright/test';
import { dump, saveState, settled, topics } from './helpers';

const panel = (page: Page) => page.getByRole('complementary', { name: 'Estilo do tópico' });
const field = (page: Page) => panel(page).getByRole('textbox', { name: 'Texto do tópico' });
// No telemóvel, a barra fica escondida atrás do painel
const undo = (page: Page) => page.locator('nav button[title=Desfazer]');
const tab = (page: Page, name: string) => panel(page).getByRole('tab', { name });
const topic = (page: Page, text: RegExp) => topics(page).filter({ hasText: text });
/** Onde está cada tópico no mapa, e o que se vê do mapa */
const readMap = async (page: Page) => {
  await settled(page);
  return topics(page).evaluateAll(all => [
    (all[0].parentElement as HTMLElement).style.transform,
    ...all.map(n => `${n.firstElementChild!.id} ${(n as HTMLElement).style.left} ${(n as HTMLElement).style.top}`),
  ]);
};
const readSelection = (page: Page) =>
  field(page).evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd));
const readTexts = async (page: Page) => {
  await expect(saveState(page)).toHaveText('Guardado neste navegador');
  const maps = await dump(page);
  return JSON.parse(maps['mind_flow:map:demo-map']).map.nodes.map((n: { text: string }) => n.text) as string[];
};
/** Um ponto do mapa sem nada por cima */
const tapMap = (page: Page) => page.mouse.click(page.viewportSize()!.width / 2, 110);

async function openApp(page: Page) {
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.goto('/');
  await expect(topics(page)).toHaveCount(13);
  await settled(page);
}

for (const [width, height] of [[1280, 800], [390, 780]] as const) {
  test.describe(`a ${width} px`, () => {
    test.use({ viewport: { width, height } });
    test.beforeEach(({ page }) => openApp(page));

    test('"Adicionar", "Editar texto" e duplo clique abrem o separador Texto, com o texto selecionado', async ({ page }) => {
      const expectWriting = async (text: string) => {
        await expect(tab(page, 'Texto')).toHaveAttribute('aria-selected', 'true');
        await expect(field(page)).toBeFocused();
        await expect(field(page)).toHaveValue(text);
        expect(await readSelection(page)).toBe(text);
        await expect(page.getByRole('dialog')).toHaveCount(0);
      };
      const text = 'Design da experiência 🎨';
      await page.locator('#node-branch-2').click();
      await page.getByRole('button', { name: 'Editar texto' }).click();
      await expectWriting(text);
      await page.keyboard.press('Escape');
      await settled(page);

      await page.locator('#node-branch-2').dblclick();
      await expectWriting(text);
      await page.keyboard.press('Escape');
      await settled(page);

      await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await expectWriting('Novo Tópico');
      await expect(topics(page)).toHaveCount(14);
      // O tópico que nasce está à vista
      await settled(page);
      const [born, box] = [(await topics(page).last().boundingBox())!, (await panel(page).boundingBox())!];
      const covers = born.x < box.x + box.width && box.x < born.x + born.width && born.y < box.y + box.height && box.y < born.y + born.height;
      expect(covers).toBe(false);
      await expect(topics(page).last()).toBeInViewport({ ratio: 0.99 });
    });

    const confirmations: Record<string, (page: Page) => Promise<unknown>> = {
      'Enter': page => page.keyboard.press('Enter'),
      'o ✕': page => panel(page).getByRole('button', { name: 'Fechar' }).click(),
      'um toque no mapa': tapMap,
      'outro separador': page => tab(page, 'Cor').click(),
    };
    for (const [how, confirm] of Object.entries(confirmations)) {
      test(`${how} confirma um tópico novo, num só passo no Desfazer`, async ({ page }) => {
        const before = await readMap(page);
        await page.locator('#node-branch-2').click();
        await page.keyboard.press('Tab');
        await page.keyboard.type('Ideia');
        await page.keyboard.press('Shift+Enter');
        await page.keyboard.type('nova');
        await expect(topic(page, /^Ideianova$/)).toHaveCount(1); // vê-se no mapa enquanto se escreve
        await expect(undo(page)).toBeDisabled();
        expect(Object.keys(await dump(page)).filter(k => k.startsWith('mind_flow:map:'))).toEqual([]);
        await confirm(page);
        expect(await readTexts(page)).toContain('Ideia\nnova');
        if (how === 'outro separador') await expect(tab(page, 'Cor')).toHaveAttribute('aria-selected', 'true');
        else await expect(panel(page)).toHaveCount(0);

        await page.keyboard.press('Escape');
        await undo(page).click();
        await expect(topics(page)).toHaveCount(13);
        expect((await readMap(page)).slice(1)).toEqual(before.slice(1));
        await expect(undo(page)).toBeDisabled();
      });
    }

    const cancellations: Record<string, (page: Page) => Promise<unknown>> = {
      'Escape': page => page.keyboard.press('Escape'),
      'Enter sem texto': async page => {
        await field(page).fill('  ');
        await page.keyboard.press('Enter');
      },
      'o ✕ sem texto': async page => {
        await field(page).fill('');
        await panel(page).getByRole('button', { name: 'Fechar' }).click();
      },
    };
    for (const [how, cancel] of Object.entries(cancellations)) {
      test(`${how} cancela um tópico novo e repõe tudo`, async ({ page }) => {
        const before = await readMap(page);
        await page.locator('#node-branch-2').click();
        await page.keyboard.press('Tab');
        await expect(topics(page)).toHaveCount(14);
        expect(await readMap(page)).not.toEqual(before); // os vizinhos deram espaço
        await page.keyboard.type('Escrevi isto');
        await page.keyboard.press('Control+z'); // no texto não mexe no mapa
        await expect(topics(page)).toHaveCount(14);
        await cancel(page);
        await expect(panel(page)).toHaveCount(0);
        await expect(topics(page)).toHaveCount(13);
        expect(await readMap(page)).toEqual(before);
        await expect(undo(page)).toBeDisabled();
        await expect(page.locator('.node-action-menu')).toBeVisible(); // o pai volta a ficar selecionado
        await page.reload();
        await expect(topics(page)).toHaveCount(13);
      });
    }
  });
}

test.describe('no computador', () => {
  test.beforeEach(({ page }) => openApp(page));

  test('num tópico que já existia, Enter fica com o texto e apagar tudo repõe-no', async ({ page }) => {
    await page.locator('#node-branch-2').dblclick();
    await page.keyboard.type('Outro');
    await page.keyboard.press('Enter');
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator('#node-branch-2')).toHaveText('Outro');

    const before = await readMap(page);
    for (const leave of ['Enter', 'Escape', 'blur', 'mapa'] as const) {
      await page.locator('#node-branch-2').dblclick();
      await page.keyboard.press('Backspace');
      await expect(field(page)).toHaveValue('');
      if (leave === 'blur') await panel(page).getByRole('button', { name: 'Itálico' }).focus();
      else if (leave === 'mapa') await tapMap(page);
      else await page.keyboard.press(leave);
      await expect(page.locator('#node-branch-2')).toHaveText('Outro');
      await page.keyboard.press('Escape');
      await settled(page);
      expect((await readMap(page)).slice(1)).toEqual(before.slice(1));
    }
    // Não ficou nenhum passo vazio: o primeiro Desfazer desfaz mesmo o texto
    await undo(page).click();
    await expect(page.locator('#node-branch-2')).toHaveText('Design da experiência 🎨');
    await expect(undo(page)).toBeDisabled();
  });

  test('o estilo de um tópico novo muda antes de ele ser confirmado, no mesmo passo', async ({ page }) => {
    await page.locator('#node-branch-2').click();
    await page.keyboard.press('Tab');
    await page.keyboard.type('Forte');
    await panel(page).getByRole('button', { name: 'Negrito' }).click();
    await expect(topic(page, /^Forte$/).locator('> div')).toHaveCSS('font-weight', '700');
    await expect(undo(page)).toBeDisabled(); // continua por confirmar
    await tapMap(page);
    await expect(undo(page)).toBeEnabled();
    await undo(page).click();
    await expect(topics(page)).toHaveCount(13);
    await expect(undo(page)).toBeDisabled();
  });

  test('qualquer outra ação confirma primeiro o tópico novo', async ({ page }) => {
    const add = async (text: string) => {
      await page.locator('#node-branch-2').click();
      await page.keyboard.press('Tab');
      await page.keyboard.type(text);
    };
    await add('Um');
    await page.getByRole('button', { name: 'Organizar' }).click();
    await expect(topic(page, /^Um$/)).toHaveCount(1);
    await add('Dois');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click(); // um filho do novo
    await page.keyboard.type('Três');
    await page.locator('#node-branch-1').click();
    await expect(topics(page)).toHaveCount(16);
    await add('Quatro');
    await page.getByTitle('Os meus mapas').click();
    await page.getByRole('button', { name: 'Criar novo mapa' }).click();
    await expect(topics(page)).toHaveCount(1);
    expect(await readTexts(page)).toEqual(expect.arrayContaining(['Um', 'Dois', 'Três', 'Quatro']));
  });

  test('os emojis estão numa linha que desliza, e juntam-se ao texto sem tirar o foco', async ({ page }) => {
    await page.locator('#node-branch-2').click();
    await page.keyboard.press('Tab');
    const row = panel(page).getByRole('group', { name: 'Juntar um emoji' });
    const { scroll, client, height } = await row.evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth, height: el.clientHeight }));
    expect(scroll).toBeGreaterThan(client);
    expect(height).toBeLessThan(60);
    await row.getByRole('button', { name: 'Juntar 🚀' }).click();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('🚀 Novo Tópico');
    expect(await readSelection(page)).toBe('Novo Tópico'); // continua a escrever-se por cima
    await page.keyboard.type('Lançar');
    await page.keyboard.press('Enter');
    expect(await readTexts(page)).toContain('🚀 Lançar');
  });
});

for (const [width, height, keyboard] of [[390, 780, 330], [360, 640, 280]] as const) {
  test(`a ${width}×${height}, com o teclado aberto veem-se o campo e o tópico`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // O teclado tapa a página sem a encolher: só `visualViewport` muda
    await page.addInitScript(() => {
      const fake = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: fake });
    });
    await openApp(page);
    const setKeyboard = (size: number) =>
      page.evaluate(size => {
        Object.assign(visualViewport!, { height: innerHeight - size });
        visualViewport!.dispatchEvent(new Event('resize'));
      }, size);
    await page.locator('#node-branch-3').click();
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await setKeyboard(keyboard);
    await settled(page);
    const visible = height - keyboard;
    const [born, text, box, header] = await Promise.all(
      [topics(page).last(), field(page), panel(page), page.locator('header')].map(async l => (await l.boundingBox())!)
    );
    expect(text.y + text.height).toBeLessThanOrEqual(box.y + box.height);
    expect(box.y + box.height).toBeLessThanOrEqual(visible);
    expect(born.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(born.y + born.height).toBeLessThanOrEqual(box.y);
    await page.keyboard.press('Enter');
    await setKeyboard(0);
    await settled(page);
    const bar = (await page.getByRole('navigation', { name: 'Ações do mapa' }).boundingBox())!;
    expect(bar.y + bar.height).toBe(height - 12);
  });
}
