import { expect, Page, test } from '@playwright/test';
import { dump, makeMap, openList, seed, title, topics } from './helpers';

const panel = (page: Page) => page.getByRole('complementary', { name: 'Aparência' });
const openLook = async (page: Page) => {
  await page.getByRole('button', { name: 'Aparência' }).click();
  await expect(panel(page)).toBeVisible();
};
const readBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
});

/**
 * Contraste de cada texto da interface com o que tem por trás. Por baixo do vidro supõe o pior: um
 * tópico preto ou um branco.
 */
const readPoorContrast = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const parse = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: number[], under: number[]) => under.map((v, i) => top[i] * top[3] + v * (1 - top[3]));
    const luminance = (c: number[]) => {
      const [r, g, b] = c.map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bad: string[] = [];
    let count = 0;
    for (const el of document.querySelectorAll<HTMLElement>('#root *')) {
      const isField = el.matches('input[type=text], textarea');
      const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim());
      if (!(hasText || isField) || !el.checkVisibility() || el.closest('.mind-map-node, svg, :disabled, [aria-disabled=true]')) continue;
      const style = getComputedStyle(el);
      const layers: number[][] = [];
      let glass: Element | null = null;
      for (let p: Element | null = el; p && !glass; p = p.parentElement) {
        layers.push(parse(getComputedStyle(p).backgroundColor));
        if (p.matches('.glass')) glass = p;
      }
      if (!glass) {
        bad.push(`fora do vidro: ${el.textContent}`);
        continue;
      }
      const filter = getComputedStyle(glass).backdropFilter;
      const brightest = 255 * Number(filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1);
      count++;
      for (const behind of [[0, 0, 0], [brightest, brightest, brightest]]) {
        const background = layers.reduceRight((under, layer) => over(layer, under), behind);
        const [light, dark] = [luminance(over(parse(style.color), background)), luminance(background)].sort((a, b) => b - a);
        const ratio = (light + 0.05) / (dark + 0.05);
        if (ratio < 4.45) bad.push(`${ratio.toFixed(2)}: ${(el.textContent || el.getAttribute('aria-label'))!.slice(0, 30)}`);
      }
    }
    if (count < 8) bad.push(`só ${count} textos vistos`);
    return [...new Set(bad)];
  });

const pick = (page: Page, label: string, color: string) => panel(page).getByLabel(label).fill(color);

const LOOKS: Record<string, (page: Page) => Promise<unknown>> = {
  ...Object.fromEntries(
    ['Ilha', 'Acácia', 'Mulemba', 'Namibe', 'Kalandula', 'Jacarandá', 'Noite', 'Papel'].map(name => [
      name, (page: Page) => panel(page).getByRole('button', { name }).click(),
    ])
  ),
  ...Object.fromEntries(
    [['#000000', '#000000'], ['#ffffff', '#ffffff'], ['#777777', '#808080'], ['#ffff00', '#ffff00'], ['#0000ff', '#ff0000']].map(([bg, accent]) => [
      `fundo ${bg} e botões ${accent}`,
      async (page: Page) => {
        await pick(page, 'Cor do fundo', bg);
        await pick(page, 'Cor dos botões', accent);
      },
    ])
  ),
};

for (const [name, choose] of Object.entries(LOOKS)) {
  test(`contraste de 4,5:1 em todo o texto: ${name}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openLook(page);
    await choose(page);
    await panel(page).getByRole('slider', { name: 'Vidro' }).fill('100');
    const problems: Record<string, string[]> = {};
    const check = async (state: string) => {
      await page.waitForTimeout(250); // cores e entradas
      const bad = await readPoorContrast(page);
      if (bad.length) problems[state] = bad;
    };
    await check('aparência');
    await openList(page);
    await check('mapas');
    await page.getByTitle('Exportar ou importar').click();
    await check('mais');
    await page.keyboard.press('Escape');
    await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('x') });
    await page.locator('#node-branch-2').click();
    await page.getByRole('button', { name: 'Estilo do tópico' }).click();
    await check('estilo e aviso');
    for (const tab of ['Texto', 'Forma', 'Linha']) {
      await page.getByRole('tab', { name: tab }).click();
      await check(tab);
    }
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Ajuda' }).click();
    await check('ajuda');
    await page.keyboard.press('Escape');
    await page.locator('#node-branch-1').dblclick();
    await check('a escrever o texto');
    expect(problems).toEqual({});
  });
}

test('a aparência fica guardada à parte e não muda os mapas', async ({ page, context }) => {
  const map = makeMap('um');
  await seed(context, { mind_flow_maps: JSON.stringify([map]) });
  await page.goto('/');
  await expect(topics(page)).toHaveCount(2);
  const before = await dump(page);
  await openLook(page);
  await panel(page).getByRole('button', { name: 'Noite' }).click();
  await panel(page).getByRole('button', { name: 'Linhas' }).click();
  await panel(page).getByText('Sem transparência').click();
  await expect(panel(page).getByRole('slider', { name: 'Vidro' })).toBeDisabled();
  await expect.poll(() => readBackground(page)).toBe('rgb(24, 19, 31)');
  const { 'mind_flow:look': look, ...after } = await dump(page);
  expect(after).toEqual(before);
  expect(JSON.parse(look)).toMatchObject({ version: 1, theme: 'Noite', pattern: 'lines', isSolid: true });
  await page.reload();
  await expect(title(page)).toHaveValue('Mapa um');
  expect(await readBackground(page)).toBe('rgb(24, 19, 31)');
  await openLook(page);
  await expect(panel(page).getByRole('button', { name: 'Noite' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('.glass').first().evaluate(el => getComputedStyle(el).backdropFilter)).toBe('none');

  await panel(page).getByRole('button', { name: 'Repor aparência' }).click();
  await expect.poll(() => readBackground(page)).toBe('rgb(201, 232, 241)');
});

test('é aplicada antes do primeiro desenho, sem piscar', async ({ page }) => {
  await page.goto('/');
  await openLook(page);
  await panel(page).getByRole('button', { name: 'Noite' }).click();
  // Sem o JavaScript da app, só com o que vem na página
  await page.route(/\/assets\/.*\.js$/, route => route.abort());
  await page.reload();
  await expect(topics(page)).toHaveCount(0);
  expect(await readBackground(page)).toBe('rgb(24, 19, 31)');
  // E está no cabeçalho, antes do corpo e do CSS
  const html = await (await page.request.get('/')).text();
  expect(html.indexOf('mind_flow:look')).toBeLessThan(html.indexOf('rel="stylesheet"'));
  expect(html.indexOf('mind_flow:look')).toBeLessThan(html.indexOf('<body'));
});

test('respeita quem pede menos transparência, e uma aparência estragada não impede de abrir', async ({ page, context }) => {
  await seed(context, { 'mind_flow:look': '{"colors":[1],"variables":{"--bg":3}' });
  const client = await context.newCDPSession(page);
  await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await page.goto('/');
  await expect(topics(page)).toHaveCount(13);
  await openLook(page);
  await expect(panel(page).getByRole('switch', { name: 'Sem transparência' })).toBeChecked();
  const styles = await page.locator('.glass').evaluateAll(all => all.map(el => [getComputedStyle(el).backdropFilter, getComputedStyle(el).backgroundColor]));
  styles.forEach(style => expect(style).toEqual(['none', 'rgb(255, 255, 255)']));
});
