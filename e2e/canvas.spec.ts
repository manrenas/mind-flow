import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';
import type { MindMapNode } from '../src/types';
import { makeTopic, makeVariedMap } from '../src/utils/testMaps';
import { settled } from './helpers';

const topics = (page: Page) => page.locator('.mind-map-node > [id^="node-"]');
const waitUntilSaved = (page: Page) => expect(page.getByTestId('save-state')).toHaveText('Guardado neste navegador');
const canvas = (page: Page) => page.locator('#mindmap-main-canvas');

async function openMap(page: Page, nodes: MindMapNode[], name = 'Análise de Teste') {
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.addInitScript(map => {
    if (!localStorage.mind_flow_maps) localStorage.mind_flow_maps = JSON.stringify([map]);
  }, { id: 'm', name, nodes, createdAt: '2026-01-01', updatedAt: '2026-01-01', themeColor: '', gridType: 'dots', lineType: 'curved' });
  await page.goto('/');
  await expect(topics(page)).toHaveCount(nodes.length);
}

/** Position and size on screen of every topic */
const readBoxes = async (page: Page) => {
  await settled(page);
  return topics(page).evaluateAll(items =>
    items.map(item => {
      const { left, top, right, bottom, width, height } = item.getBoundingClientRect();
      return { id: item.id, left, top, right, bottom, width, height };
    })
  );
};

/** Where a point of the map is on screen, using the transform of the canvas */
const readView = async (page: Page) => {
  await settled(page);
  return canvas(page).locator('> div').first().evaluate(el => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { x: m.e, y: m.f, zoom: m.a };
  });
};

async function expectNoOverlap(page: Page) {
  const boxes = await readBoxes(page);
  const overlaps = boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      .map(b => `${a.id} × ${b.id}`)
  );
  expect(overlaps).toEqual([]);
}

async function expectAllVisible(page: Page) {
  const area = (await canvas(page).boundingBox())!;
  for (const box of await readBoxes(page)) {
    expect(box.left).toBeGreaterThanOrEqual(area.x);
    expect(box.top).toBeGreaterThanOrEqual(area.y);
    expect(box.right).toBeLessThanOrEqual(area.x + area.width);
    expect(box.bottom).toBeLessThanOrEqual(area.y + area.height);
  }
}

for (const count of [5, 50, 200]) {
  test(`"Organizar" não deixa sobreposições com ${count} tópicos`, async ({ page }) => {
    await openMap(page, makeVariedMap(count));
    await page.getByRole('button', { name: 'Organizar' }).click();
    await expectNoOverlap(page);
    await expectAllVisible(page);

    // All the text is drawn, and inside its topic
    const outside = await topics(page).evaluateAll(items =>
      items.flatMap(item => {
        const box = item.getBoundingClientRect();
        return [...item.children]
          .filter(line => {
            const range = document.createRange();
            range.selectNodeContents(line);
            const text = range.getBoundingClientRect();
            return text.left < box.left || text.right > box.right || text.top < box.top || text.bottom > box.bottom;
          })
          .map(line => line.textContent);
      })
    );
    expect(outside).toEqual([]);
  });
}

test('o mesmo texto tem a mesma largura à esquerda e à direita', async ({ page }) => {
  const text = 'Pesquisa e planeamento do projeto';
  await openMap(page, [
    makeTopic('raiz', null),
    makeTopic('esquerda', 'raiz', { x: -400, text }),
    makeTopic('direita', 'raiz', { x: 400, text }),
  ]);
  const [, left, right] = await readBoxes(page);
  expect(left.width).toBe(right.width);
  expect(left.height).toBe(right.height);
  expect(left.width).toBeGreaterThan(200);
});

test('o PNG de um tópico com 140 caracteres não corta nada', async ({ page }) => {
  const text = 'Um texto comprido que tem de caber inteiro na imagem exportada, '.repeat(3).slice(0, 139) + 'W';
  expect(text).toHaveLength(140);
  await openMap(page, [
    makeTopic('raiz', null, { text, color: '#ffff00', borderColor: '#ff0000', textColor: '#0000ff', shape: 'rectangle' }),
  ]);
  const lines = await topics(page).locator('span').allTextContents();
  expect(lines.join(' ')).toBe(text);
  const box = (await topics(page).boundingBox())!;

  await page.getByRole('button', { name: 'Exportar' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: /PNG/ }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('analise_de_teste.png');

  // Find the coloured areas of the image: red border, yellow box and blue letters
  const png = (await readFile(await file.path())).toString('base64');
  const image = await page.evaluate(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    const area = () => ({ left: Infinity, top: Infinity, right: -1, bottom: -1 });
    const border = area();
    const letters = area();
    const rows = new Set<number>();
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const [r, g, b] = data.subarray((y * c.width + x) * 4);
        const found = r > 200 && g < 60 && b < 60 ? border : b > 200 && r < 60 && g < 60 ? letters : null;
        if (!found) continue;
        found.left = Math.min(found.left, x);
        found.right = Math.max(found.right, x);
        found.top = Math.min(found.top, y);
        found.bottom = Math.max(found.bottom, y);
        if (found === letters) rows.add(y);
      }
    }
    return { width: c.width, height: c.height, border, letters, rows: [...rows] };
  }, `data:image/png;base64,${png}`);

  const { border, letters } = image;
  const scale = 3;
  // The whole box is there, with the size it has on screen and a margin around it
  expect(Math.abs(border.right - border.left + 1 - box.width * scale)).toBeLessThanOrEqual(2);
  expect(Math.abs(border.bottom - border.top + 1 - box.height * scale)).toBeLessThanOrEqual(2);
  expect(border.left).toBeGreaterThan(100);
  expect(image.width - border.right).toBeGreaterThan(100);
  // All the letters are inside it, away from the border, in every line
  expect(letters.left).toBeGreaterThan(border.left + 10 * scale);
  expect(letters.right).toBeLessThan(border.right - 10 * scale);
  expect(letters.top).toBeGreaterThan(border.top + 8 * scale);
  expect(letters.bottom).toBeLessThan(border.bottom - 8 * scale);
  const lineHeight = (box.height - 28) / lines.length;
  const drawnLines = new Set(
    image.rows.map(y => Math.floor(((y - border.top) / scale - 14) / lineHeight))
  );
  expect(drawnLines.size).toBe(lines.length);
});

test('um tópico novo não fica por cima de outro, nem depois de escrever muito', async ({ page }) => {
  await openMap(page, makeVariedMap(20));
  await page.getByRole('button', { name: 'Organizar' }).click();
  for (const parent of ['t1', 't2', 't1']) {
    await page.locator(`#node-${parent}`).click();
    await page.locator('.node-action-menu button').first().click();
    await page.getByPlaceholder('Escreve o texto...').fill('Um texto bem comprido para obrigar os vizinhos a afastarem-se daqui');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expectNoOverlap(page);
  }
  await expect(topics(page)).toHaveCount(23);
});

test('a roda move o mapa, Ctrl+roda faz zoom no cursor e os botões no centro', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('ERR_FAILED')) errors.push(message.text());
  });
  await openMap(page, makeVariedMap(5));
  const area = (await canvas(page).boundingBox())!;
  const pointer = { x: 300, y: 200 };
  await page.mouse.move(area.x + pointer.x, area.y + pointer.y);

  const start = await readView(page);
  await page.mouse.wheel(30, 50);
  await expect.poll(() => readView(page)).toEqual({ ...start, x: start.x - 30, y: start.y - 50 });

  const mapPoint = (v: typeof start, p: typeof pointer) => [(p.x - v.x) / v.zoom, (p.y - v.y) / v.zoom];
  const expectFixed = async (before: typeof start, p: typeof pointer) => {
    const after = await readView(page);
    mapPoint(after, p).forEach((value, i) => expect(value).toBeCloseTo(mapPoint(before, p)[i], 1));
    return after;
  };

  let before = await readView(page);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await readView(page)).zoom).toBeGreaterThan(before.zoom);
  before = await expectFixed(before, pointer);

  // O centro do que os menus deixam livre
  const top = (await page.locator('header').boundingBox())!;
  const bottom = (await page.locator('[data-covers=bottom]').boundingBox())!;
  const centre = { x: area.width / 2, y: (top.y + top.height + bottom.y) / 2 };
  for (const title of ['Aumentar zoom', 'Diminuir zoom']) {
    await page.getByTitle(title).click();
    before = await expectFixed(before, centre);
  }
  expect(errors).toEqual([]);
});

test('"Ajustar" mostra o mapa inteiro', async ({ page }) => {
  await openMap(page, makeVariedMap(50).map((n, i) => ({ ...n, x: (i % 7) * 400, y: i * 90 })));
  await page.mouse.move(500, 400);
  await page.mouse.wheel(3000, 3000);
  await expect.poll(async () => (await readView(page)).x).toBeLessThan(-1000);
  await page.getByRole('button', { name: 'Ajustar' }).click();
  await expectAllVisible(page);
});

test('abrir um mapa antigo não lhe muda os dados', async ({ page }) => {
  await openMap(page, makeVariedMap(20));
  await page.reload();
  await expect(topics(page)).toHaveCount(20);
  await waitUntilSaved(page);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mind_flow:map:m')!).map.nodes);
  expect(saved).toEqual(makeVariedMap(20));
});

/** The menu of the selected topic is all inside the canvas. Returns the size of its buttons. */
async function expectMenuInside(page: Page) {
  await settled(page);
  const area = (await canvas(page).boundingBox())!;
  const menu = (await page.locator('.node-action-menu').boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(area.x);
  expect(menu.y).toBeGreaterThanOrEqual(area.y);
  expect(menu.x + menu.width).toBeLessThanOrEqual(area.x + area.width);
  expect(menu.y + menu.height).toBeLessThanOrEqual(area.y + area.height);
  return page.locator('.node-action-menu button').evaluateAll(buttons =>
    buttons.map(b => {
      const { width, height } = b.getBoundingClientRect();
      return [Math.round(width), Math.round(height)];
    })
  );
}

test('o menu do tópico não muda de tamanho com o zoom nem sai do ecrã', async ({ page }) => {
  await openMap(page, makeVariedMap(5));
  await page.getByRole('button', { name: 'Organizar' }).click();
  await topics(page).nth(1).click();
  const sizes = await expectMenuInside(page);
  expect(sizes).toHaveLength(4);

  for (const title of ['Diminuir zoom', 'Aumentar zoom']) {
    const before = (await readView(page)).zoom;
    for (let i = 0; i < 12; i++) await page.getByTitle(title).click();
    expect((await readView(page)).zoom).not.toBeCloseTo(before);
    expect(await expectMenuInside(page)).toEqual(sizes);
  }

  // The style panel takes part of the canvas away
  await page.locator('.node-action-menu button').nth(2).click();
  await expect(page.getByRole('tablist')).toBeVisible();
  await expectMenuInside(page);

  // Even with the topic off screen, in any direction
  await page.mouse.move(500, 400);
  for (const [x, y] of [[4000, 0], [-8000, 0], [4000, 4000], [0, -8000]]) {
    const before = await readView(page);
    await page.mouse.wheel(x, y);
    await expect.poll(() => readView(page)).not.toEqual(before);
    await expectMenuInside(page);
  }
});

const readPositions = async (page: Page) => {
  await waitUntilSaved(page);
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem('mind_flow:map:demo-map')!).map.nodes.map((n: MindMapNode) => [n.id, n.x, n.y])
  );
};

test('aumentar a letra ou o texto e voltar atrás repõe as posições exatas', async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Organizar' }).click();
  const start = await readPositions(page);
  // A topic with others close by
  await page.locator('#node-sub-2a').click();
  /** Topics that are not where they were, apart from the one being changed */
  const readPushed = async () => {
    const now = await readPositions(page);
    return start.filter(([id, x, y]: [string, number, number], i: number) =>
      id !== 'sub-2a' && (now[i][1] !== x || now[i][2] !== y));
  };
  await page.locator('.node-action-menu button').nth(2).click();

  await page.getByRole('tab', { name: 'Texto' }).click();
  const slider = page.getByRole('slider').first();
  const fontSize = Number(await slider.inputValue());
  for (let size = fontSize; size <= 28; size++) await slider.fill(String(size));
  expect((await readPushed()).length).toBeGreaterThan(0);
  for (let size = 28; size >= fontSize; size--) await slider.fill(String(size));
  expect(await readPositions(page)).toEqual(start);

  const input = page.getByPlaceholder('Escreve o texto...');
  const extra = ' com muito mais texto para ocupar várias linhas';
  await input.press('End');
  await input.pressSequentially(extra);
  expect((await readPushed()).length).toBeGreaterThan(0);
  for (let i = 0; i < extra.length; i++) await input.press('Backspace');
  expect(await readPositions(page)).toEqual(start);
});

test.describe('no telemóvel', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('o mapa de exemplo abre legível e centrado na raiz', async ({ page }) => {
    await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
    await page.goto('/');
    await expect(topics(page)).toHaveCount(13);
    expect((await readView(page)).zoom).toBeCloseTo(0.6);
    const area = (await canvas(page).boundingBox())!;
    const root = (await page.locator('#node-root-node').boundingBox())!;
    expect(root.x + root.width / 2).toBeCloseTo(area.x + area.width / 2, 0);
    expect(root.y).toBeGreaterThan(area.y + area.height / 4);
    expect(root.y + root.height).toBeLessThan(area.y + (area.height * 3) / 4);

    await page.getByRole('button', { name: 'Ajustar' }).tap();
    await expectAllVisible(page);
    expect((await readView(page)).zoom).toBeLessThan(0.6);
  });

  test('o menu de qualquer tópico tem alvos de 44 px e cabe no ecrã', async ({ page }) => {
    await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
    await page.goto('/');
    await expect(topics(page)).toHaveCount(13);
    await page.getByRole('button', { name: 'Ajustar' }).tap();
    for (let i = 0; i < 13; i++) {
      await page.keyboard.press('Escape'); // the menu of the last one could be on top
      await topics(page).nth(i).tap();
      for (const [width, height] of await expectMenuInside(page)) {
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      // Nothing covers the buttons
      for (const button of await page.locator('.node-action-menu button').all()) {
        await button.tap({ trial: true });
      }
    }
  });

  test('a pinça faz zoom entre os dedos e dois dedos movem o mapa', async ({ page }) => {
    await openMap(page, makeVariedMap(5));
    const area = (await canvas(page).boundingBox())!;
    const start = await readView(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: number[][]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x: area.x + x, y: area.y + y, id })),
      });
    await touch('touchStart', [[100, 300]]);
    await touch('touchStart', [[100, 300], [200, 300]]);
    await touch('touchMove', [[70, 340], [270, 340]]);
    await touch('touchEnd', []);

    await expect.poll(async () => (await readView(page)).zoom).toBeCloseTo(start.zoom * 2, 3);
    const end = await readView(page);
    // What was between the fingers (150, 300) is still between them (170, 340)
    expect((170 - end.x) / end.zoom).toBeCloseTo((150 - start.x) / start.zoom, 1);
    expect((340 - end.y) / end.zoom).toBeCloseTo((300 - start.y) / start.zoom, 1);
  });
});
