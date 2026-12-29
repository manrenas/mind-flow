import { expect, Locator, Page, test } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';
import { settled } from './helpers';

const NAME = 'Planeamento completo do segundo semestre de Biologia e Química'.slice(0, 60);
const SIZES = [
  [320, 568], [360, 740], [390, 780], [430, 932], [768, 1024], [1024, 768], [1280, 800],
  // Telemóveis deitados
  [667, 375], [844, 390], [932, 430],
] as const;
/** Estreito ou baixo: a disposição de telemóvel */
const isPhone = (width: number, height: number) => width < 768 || height < 500;
const isLying = (width: number, height: number) => width >= 600 && height < 500;

const more = (page: Page) => page.getByRole('button', { name: 'Mais opções' });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Estilo do tópico' });

async function openApp(page: Page, width: number, height: number) {
  expect(NAME).toHaveLength(60);
  await page.setViewportSize({ width, height });
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.addInitScript(map => {
    if (!localStorage.mind_flow_maps) localStorage.mind_flow_maps = JSON.stringify([map, { ...map, id: 'm2' }]);
  }, {
    id: 'm', name: NAME, createdAt: '2026-01-01', updatedAt: '2026-01-01', themeColor: '', gridType: 'dots', lineType: 'curved',
    nodes: [
      makeTopic('raiz', null, { text: 'Biologia', shape: 'pill' }),
      ...['a', 'b', 'c', 'd'].map((id, i) =>
        makeTopic(id, 'raiz', { text: `Tópico ${id}`, x: i % 2 ? 260 : -260, y: i < 2 ? -120 : 120 })
      ),
    ],
  });
  await page.goto('/');
  await expect(page.locator('.mind-map-node')).toHaveCount(5);
}

const openHelp = async (page: Page) => {
  if (await more(page).isVisible()) await more(page).click();
  await page.getByRole('button', { name: 'Ajuda' }).click();
};
const openPanel = async (page: Page, id = 'c') => {
  await page.locator(`#node-${id}`).click();
  await page.locator('.node-action-menu button').nth(2).click();
};

/** O que se abre por cima da app, com o elemento que tem de ficar visível */
const STATES: Record<string, (page: Page) => Promise<Locator | null>> = {
  'sem nada aberto': async () => null,
  'com o painel de estilo': async page => {
    await openPanel(page);
    return page.getByRole('tab', { name: 'Cor' });
  },
  'com o menu "mais"': async page => {
    const { width, height } = page.viewportSize()!;
    await (isPhone(width, height) ? more(page) : page.getByRole('button', { name: 'Exportar' })).click();
    return page.getByRole('button', { name: /PNG/ });
  },
  'com a Aparência': async page => {
    await page.getByRole('button', { name: 'Aparência' }).click();
    return page.getByRole('button', { name: 'Kalandula' });
  },
  'com a lista de mapas': async page => {
    await page.getByTitle(/meus mapas/i).click();
    return page.getByRole('button', { name: /novo mapa/i });
  },
  'com a Ajuda': async page => {
    await openHelp(page);
    return page.getByRole('heading', { name: /Como usar/ });
  },
};

/** Botões, campos e textos visíveis dentro de um elemento, com o sítio que ocupam no ecrã */
const readBoxes = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll(roots =>
    roots.flatMap(root =>
      [...root.querySelectorAll('button, input, [data-testid="save-state"]')]
        // Um menu aberto a partir do topo fica por cima de propósito
        .filter(el => !el.closest('[data-popover]') && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0)
        .map(el => {
          const { left, top, right, bottom } = el.getBoundingClientRect();
          return { name: el.getAttribute('aria-label') || el.textContent || el.tagName, left, top, right, bottom };
        })
    )
  );

for (const [width, height] of SIZES) {
  for (const [state, open] of Object.entries(STATES)) {
    test(`a ${width}×${height} px, ${state}, nada no topo nem na barra se sobrepõe ou sai do ecrã`, async ({ page }) => {
      await openApp(page, width, height);
      const opened = await open(page);
      if (opened) await expect(opened).toBeVisible();
      await settled(page);

      const boxes = await readBoxes(page, 'header, nav[aria-label="Ações do mapa"]');
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      // No telemóvel, um painel fica no lugar da barra
      const hasPanel = (await page.locator('[data-covers="panel"]').count()) > 0;
      await expect(bar(page)).toBeVisible({ visible: !(isPhone(width, height) && hasPanel) });

      // Os menus flutuantes não se tapam uns aos outros, e o vidro nunca está dentro de vidro nem num tópico
      const glasses = await page.locator('.glass').evaluateAll(all =>
        all.filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.closest('[role=dialog], .node-action-menu')).map(el => {
          const { left, top, right, bottom } = el.getBoundingClientRect();
          return { name: el.textContent!.slice(0, 25), left, top, right, bottom };
        }));
      const covered = glasses.flatMap((a, i) => [
        ...(a.left < 0 || a.top < 0 || a.right > width || a.bottom > height ? [`${a.name} sai do ecrã`] : []),
        ...glasses.slice(i + 1).filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(b => `${a.name} × ${b.name}`),
      ]);
      expect(covered).toEqual([]);
      await expect(page.locator('.glass .glass, .glass .mind-map-node, .mind-map-node .glass, .mind-map-node.glass')).toHaveCount(0);
      const wrong = boxes.flatMap((a, i) => [
        ...(a.left < 0 || a.top < 0 || a.right > width || a.bottom > height ? [`${a.name} sai do ecrã`] : []),
        ...boxes
          .slice(i + 1)
          .filter(b => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)
          // O estado fica dentro do campo do nome, por baixo do texto
          .filter(b => !(a.name === 'Nome do mapa' && b.name.startsWith('Guardado')))
          .map(b => `${a.name} × ${b.name}`),
      ]);
      expect(wrong).toEqual([]);

      // O que se abriu também cabe na largura
      const wide = await page.locator('body').evaluate((body, w) =>
        [...body.querySelectorAll('button, input, h2, h3, p')]
          .filter(el => !el.closest('#mindmap-main-canvas') && el.checkVisibility({ visibilityProperty: true }))
          .filter(el => el.getBoundingClientRect().left < -0.5 || el.getBoundingClientRect().right > w + 0.5)
          .map(el => el.getAttribute('aria-label') || el.textContent), width);
      expect(wide).toEqual([]);

      // Os botões e os títulos do que se abriu cabem também na altura, ou deslizam até lá
      const cut = await page.locator('body').evaluate((body, h) =>
        [...body.querySelectorAll('button, h2, h3')]
          .filter(el => !el.closest('#mindmap-main-canvas') && el.checkVisibility({ visibilityProperty: true }))
          .filter(el => {
            const box = el.getBoundingClientRect();
            if (box.top >= -0.5 && box.bottom <= h + 0.5) return false;
            for (let p = el.parentElement; p; p = p.parentElement) {
              if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return false;
            }
            return true;
          })
          .map(el => el.getAttribute('aria-label') || el.textContent), height);
      expect(cut).toEqual([]);

      // O nome fica com espaço para se ler
      const name = (await page.locator('header input[type=text]').boundingBox())!;
      expect(name.width).toBeGreaterThan((isLying(width, height) && hasPanel) || !isPhone(width, height) ? 60 : width < 360 ? 120 : 150);
    });
  }
}

const bar = (page: Page) => page.getByRole('navigation', { name: 'Ações do mapa' });

test.describe('barra inferior', () => {
  test('está sempre no fundo do ecrã', async ({ page }) => {
    await openApp(page, 390, 780);
    const names = await bar(page).getByRole('button').allTextContents();
    expect(names).toEqual(['Desfazer', 'Refazer', 'Adicionar', 'Organizar', 'Ajustar']);
    const box = (await bar(page).boundingBox())!;
    expect(box.y + box.height).toBe(780 - 12);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(bar(page)).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(bar(page)).toBeInViewport({ ratio: 1 });
  });

  test('"Adicionar" cria um filho da raiz ou do tópico selecionado', async ({ page }) => {
    await openApp(page, 390, 780);
    const readParent = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('mind_flow:map:m')!).map.nodes.at(-1).parentId);
    const add = async () => {
      await bar(page).getByRole('button', { name: 'Adicionar' }).click();
      await page.keyboard.press('Enter');
    };
    await add();
    await expect.poll(readParent).toBe('raiz');
    await page.keyboard.press('Escape');
    await page.locator('#node-a').click();
    await add();
    await expect.poll(readParent).toBe('a');

    await bar(page).getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.locator('.mind-map-node')).toHaveCount(6);
    await bar(page).getByRole('button', { name: 'Refazer' }).click();
    await expect(page.locator('.mind-map-node')).toHaveCount(7);
  });
});

test('o menu "mais" tem exportar, importar, tipo de linha, zoom e ajuda', async ({ page }) => {
  await openApp(page, 360, 740);
  await more(page).click();
  const menu = page.getByRole('complementary', { name: 'Exportar e mais' });
  for (const name of [/PNG/, /SVG/, /JSON/, 'Importar mapa', 'Curva', 'Reta', 'Grade', 'Ajuda']) {
    await menu.getByRole('button', { name }).scrollIntoViewIfNeeded();
    await expect(menu.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }

  await menu.getByRole('button', { name: 'Reta' }).click();
  await expect(menu.getByRole('button', { name: 'Reta' })).toHaveAttribute('aria-pressed', 'true');
  const zoom = menu.getByRole('group', { name: 'Zoom' });
  const before = await zoom.textContent();
  await zoom.getByRole('button', { name: 'Diminuir zoom' }).click();
  await expect(zoom).not.toHaveText(before!);

  const choosing = page.waitForEvent('filechooser');
  await menu.getByRole('button', { name: 'Importar mapa' }).click();
  await choosing;
  await expect(menu).toHaveCount(0);

  await more(page).click();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

/** O que o topo, a barra e o painel deixam livre */
const readFreeArea = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => {
      const el = document.querySelector<HTMLElement>(selector);
      return el?.checkVisibility({ visibilityProperty: true }) ? el.getBoundingClientRect() : null;
    };
    const free = { left: 0, top: box('header')!.bottom, right: innerWidth, bottom: box('[data-covers=bottom]')?.top ?? innerHeight };
    const panel = box('[data-covers=panel]');
    if (panel && panel.width > innerWidth * 0.7) free.bottom = panel.top;
    else if (panel) free.right = panel.left;
    return free;
  });

for (const [width, height] of [[320, 568], [390, 780], [667, 375], [844, 390], [1280, 800]] as const) {
  test(`a ${width}×${height}, nada tapa o mapa ajustado nem o menu do tópico, e não sobra espaço`, async ({ page }) => {
    await openApp(page, width, height);
    // Um mapa alto, para a altura ser o que limita
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('mind_flow:map:m')!);
      record.map.nodes.forEach((n: { x: number; y: number }) => Object.assign(n, { x: n.x / 4, y: n.y * 6 }));
      localStorage.setItem('mind_flow:map:m', JSON.stringify(record));
    });
    await page.reload();
    await bar(page).getByRole('button', { name: 'Ajustar' }).click();
    await settled(page);

    const free = await readFreeArea(page);
    const boxes = await page.locator('.mind-map-node').evaluateAll(all => all.map(n => n.getBoundingClientRect().toJSON()));
    const top = Math.min(...boxes.map(b => b.top));
    const bottom = Math.max(...boxes.map(b => b.bottom));
    expect(top).toBeGreaterThanOrEqual(free.top);
    expect(bottom).toBeLessThanOrEqual(free.bottom);
    expect(top - free.top + free.bottom - bottom).toBeLessThan(60);

    for (const id of ['raiz', 'a', 'b', 'c', 'd']) {
      await page.keyboard.press('Escape');
      await page.locator(`#node-${id}`).click();
      await settled(page);
      const menu = (await page.locator('.node-action-menu').boundingBox())!;
      expect(menu.y).toBeGreaterThanOrEqual(free.top);
      expect(menu.y + menu.height).toBeLessThanOrEqual(free.bottom);
    }
  });
}

test.describe('painel de estilo no telemóvel', () => {
  for (const [width, height] of [[320, 568], [360, 740], [390, 780], [667, 375], [844, 390]] as const) {
    test(`a ${width}×${height}, ocupa até metade do ecrã e o tópico fica à vista`, async ({ page }) => {
      await openApp(page, width, height);
      for (const id of ['a', 'd', 'raiz']) {
        await bar(page).getByRole('button', { name: 'Ajustar' }).click();
        await openPanel(page, id);
        await settled(page);
        const box = (await panel(page).boundingBox())!;
        // Por baixo do mapa ou, deitado, ao lado
        if (isLying(width, height)) expect(box.width).toBeLessThanOrEqual(width / 2);
        else expect(box.height).toBeLessThanOrEqual(height / 2 + 0.5);
        expect(box.y + box.height).toBeCloseTo(height - 12, 0);
        const expectVisible = () => expect(async () => {
          const topic = (await page.locator(`#node-${id}`).boundingBox())!;
          const free = await readFreeArea(page);
          expect(topic.y).toBeGreaterThanOrEqual(free.top);
          expect(topic.y + topic.height).toBeLessThanOrEqual(free.bottom);
          expect(topic.x).toBeGreaterThanOrEqual(free.left);
          expect(topic.x + topic.width).toBeLessThanOrEqual(free.right);
        }).toPass({ timeout: 2000 });
        await expectVisible();
        // Continua à vista quando cresce, e nada recebe o toque por ele
        await panel(page).getByRole('tab', { name: 'Texto' }).click();
        await expectVisible();
        await panel(page).getByRole('slider').first().fill('24');
        await expectVisible();
        await page.locator(`#node-${id}`).click({ trial: true });
        await panel(page).getByRole('button', { name: 'Fechar' }).click();
        await expect(panel(page)).toHaveCount(0);
      }
    });
  }

  test('cada formato mostra a sua forma', async ({ page }) => {
    await openApp(page, 390, 780);
    await openPanel(page);
    await panel(page).getByRole('tab', { name: 'Forma' }).click();
    const shapes = await panel(page).getByRole('group', { name: 'Formato' }).getByRole('button').evaluateAll(buttons =>
      buttons.map(b => {
        const { width, height, borderRadius, borderStyle } = getComputedStyle(b.querySelector('[data-shape]')!);
        return [width === height, borderRadius, borderStyle].join();
      })
    );
    expect(shapes).toHaveLength(5);
    expect(new Set(shapes).size).toBe(5);
  });
});

const SCREENS: typeof STATES = {
  ...STATES,
  ...Object.fromEntries(
    ['Texto', 'Forma', 'Linha'].map(name => [
      `no separador ${name}`,
      async (page: Page) => {
        await openPanel(page);
        await page.getByRole('tab', { name }).click();
        return page.getByRole('tab', { name });
      },
    ])
  ),
  'com a janela de texto': async page => {
    await page.locator('#node-c').dblclick();
    return page.locator('textarea');
  },
  'com um aviso': async page => {
    await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('x') });
    return page.getByTestId('notice');
  },
};

test.describe('em ecrãs táteis', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of [[320, 568], [820, 1180], [844, 390]] as const) {
    for (const [state, open] of Object.entries(SCREENS)) {
      test(`a ${width} px, ${state}: alvos de 44 px, letra de 12 px e nomes nos botões de ícone`, async ({ page }) => {
        await openApp(page, width, height);
        const opened = await open(page);
        if (opened) await expect(opened).toBeVisible();
        await settled(page);
        const problems = await page.locator('body').evaluate(body => {
          const found: string[] = [];
          for (const el of body.querySelectorAll<HTMLElement>('*')) {
            if (el.closest('.mind-map-node') || el.closest('svg') || !el.checkVisibility({ visibilityProperty: true })) continue;
            const style = getComputedStyle(el);
            const name = `${el.tagName} ${el.getAttribute('aria-label') ?? el.title} ${el.textContent?.slice(0, 30)}`;
            if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(style.fontSize) < 12) {
              found.push(`letra de ${style.fontSize}: ${name}`);
            }
            if (el.matches('button, input, textarea')) {
              const { width: w, height: h } = el.getBoundingClientRect();
              if (w < 43.9 || h < 43.9) found.push(`${Math.round(w)}×${Math.round(h)}: ${name}`);
              if (parseFloat(style.opacity) === 0 || el.closest('[class*="opacity-0"]') && getComputedStyle(el.closest('[class*="opacity-0"]')!).opacity === '0') {
                found.push(`invisível: ${name}`);
              }
            }
            const isIconOnly = el.matches('button') && !/[\p{L}]/u.test(el.innerText);
            if (isIconOnly && !el.getAttribute('aria-label')) found.push(`sem aria-label: ${name}`);
          }
          return found;
        });
        expect(problems).toEqual([]);
      });
    }
  }
});

test('os textos estão em português europeu e dizem sempre "tópico"', async ({ page }) => {
  const wrong = /bal[ãõ]|\bnós?\b|sub-n|salvar|baixar|buscar|exclu|customiz|gerenci|planej|usuári|\btoque|\buse\b|\btela\b|navegando|selecione|insira|deseja|certeza|arquivo|\bfonte|\bseu\b|\bundo\b|\bredo\b/i;
  for (const width of [390, 1280]) {
    for (const open of Object.values(SCREENS)) {
      await openApp(page, width, 780);
      await open(page);
      const texts = await page.locator('body').evaluate(body =>
        [...body.querySelectorAll('*')].flatMap(el => [
          ...[...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent!),
          ...['title', 'aria-label', 'placeholder'].map(name => el.getAttribute(name) ?? ''),
        ])
      );
      expect(texts.filter(text => wrong.test(text))).toEqual([]);
      await page.goto('about:blank');
    }
  }
  // E o mapa de exemplo, que só vê quem ainda não tem mapas
  const fresh = await page.context().browser()!.newPage();
  await fresh.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await fresh.goto('http://localhost:4273/');
  await expect(fresh.locator('.mind-map-node')).toHaveCount(13);
  expect(await fresh.locator('main').innerText()).not.toMatch(wrong);
  await expect(fresh.getByRole('textbox', { name: 'Nome do mapa' })).toHaveValue('Planeamento do meu projeto 🎯');
  expect(await fresh.locator('html').getAttribute('lang')).toBe('pt-PT');
  await fresh.close();
});
