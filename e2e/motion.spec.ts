import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';
import { makeTopic, makeVariedMap } from '../src/utils/testMaps';
import { makeMap, notice, openList, seed, seedLegacy, settled, topics } from './helpers';

const NODES = [
  makeTopic('r', null),
  makeTopic('a', 'r', { x: 260, y: -90 }),
  makeTopic('a1', 'a', { x: 500, y: -140 }),
  makeTopic('a2', 'a', { x: 500, y: -40 }),
  makeTopic('b', 'r', { x: 260, y: 90 }),
];

/** O que está a mexer, com o que muda em cada animação */
const readActive = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().filter(a => a.playState === 'running').map(a => {
      const effect = a.effect as KeyframeEffect;
      return { on: (effect.target as Element).className.toString().slice(0, 200), changes: effect.getKeyframes().flatMap(k => Object.keys(k)) };
    })
  );

/** Tudo dez vezes mais devagar, para dar tempo de ver a meio */
const slowDown = (page: Page, tokens = '--fast: 1.8s; --respond: 3.2s; --enter: 3.4s; --glide: 4.2s;') =>
  page.addStyleTag({ content: `:root:root { ${tokens} }` });

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await seedLegacy(context, [makeMap('um', { nodes: NODES }), makeMap('dois')]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(5);
  await settled(page);
});

test('painéis, menu do tópico e avisos entram e saem, sem animar o desfoque', async ({ page }) => {
  await slowDown(page);
  const seen: { on: string; changes: string[] }[] = [];
  const look = async () => seen.push(...(await readActive(page)));

  await page.locator('#node-a').click();
  await look();
  await openList(page);
  await look();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('x') });
  await expect(notice(page)).toBeVisible();
  await look();
  for (const name of ['enter-menu', 'enter-panel', 'enter-notice']) expect(seen.map(s => s.on).join('\n')).toContain(name);

  // A saída é uma cópia que ninguém pode usar nem ler
  await notice(page).getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary')).toHaveCount(0);
  const ghosts = page.locator('[data-leaving]');
  await expect(ghosts).toHaveCount(2);
  for (const ghost of await ghosts.all()) {
    await expect(ghost).toHaveAttribute('inert');
    await expect(ghost).toHaveAttribute('aria-hidden', 'true');
  }
  await look();
  await expect(ghosts).toHaveCount(0);

  const changed = new Set(seen.flatMap(s => s.changes));
  for (const name of changed) expect(name).not.toMatch(/filter|blur/i);
});

test('mudar de separador leva o painel à nova altura, e o mapa conta logo com ela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.locator('#node-a').click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await settled(page);
  await slowDown(page);
  const panel = page.getByRole('complementary');
  const before = (await panel.boundingBox())!.height;
  await page.getByRole('tab', { name: 'Forma' }).click();
  const during = (await panel.boundingBox())!.height;
  const final = Number(await panel.getAttribute('data-height'));
  expect(final).toBeLessThan(before - 40);
  expect(during).toBeGreaterThan(final + 20);
  await settled(page);
  expect((await panel.boundingBox())!.height).toBeCloseTo(final, 0);
});

const canvasOf = (page: Page) => page.locator('#mindmap-main-canvas');
const organize = (page: Page) => page.getByRole('button', { name: 'Organizar' }).click();
/** Onde cada tópico está no estado (o que o React desenhou) e onde se vê agora */
const readPlaces = (page: Page) =>
  page.locator('[data-topic]').evaluateAll(all =>
    (all as HTMLElement[]).map(el => {
      const [dx = 0, dy = 0] = el.style.translate.split(' ').map(v => parseFloat(v) || 0);
      const [x, y] = [parseFloat(el.style.left), parseFloat(el.style.top)];
      return { id: el.dataset.topic!, x, y, seenX: x + dx, seenY: y + dy };
    })
  );
const isMoving = (page: Page) => expect(page.locator('[data-moving]')).toHaveCount(1, { timeout: 1000 });
const toPlaces = (nodes: any[]) => nodes.map(({ id, x, y }) => ({ id, x, y }));
const readSaved = async (page: Page) => {
  await expect(page.getByTestId('save-state')).toHaveText('Guardado neste navegador');
  return toPlaces(await page.evaluate(() => JSON.parse(localStorage.getItem('mind_flow:map:um')!).map.nodes));
};

test('a meio de "Organizar", o estado, a gravação e a exportação já têm as posições finais', async ({ page }) => {
  await slowDown(page, '--glide: 4.2s;');
  await organize(page);
  await isMoving(page);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('button', { name: /SVG/ }).click();
  const exported = await readFile((await (await downloading).path())!, 'utf8');
  const during = await readPlaces(page);
  await isMoving(page);
  const saved = await readSaved(page);
  expect(during.some(p => Math.hypot(p.x - p.seenX, p.y - p.seenY) > 5)).toBe(true);
  expect(saved).toEqual(toPlaces(during));

  await settled(page);
  const after = await readPlaces(page);
  after.forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
  expect(toPlaces(after)).toEqual(saved);
  // A mesma exportação, já com tudo parado
  const again = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('button', { name: /SVG/ }).click();
  expect(await readFile((await (await again).path())!, 'utf8')).toBe(exported);
  const lines = await page.locator('[data-line]').evaluateAll(all => all.map(l => l.getAttribute('d')));
  lines.forEach(d => expect(exported).toContain(`d="${d}"`));
});

test('as ligações acompanham os tópicos em cada fotograma', async ({ page }) => {
  await slowDown(page);
  await organize(page);
  await isMoving(page);
  await page.waitForTimeout(300);
  const { off, paths } = await page.evaluate(() => {
    const paths = [...document.querySelectorAll<SVGPathElement>('[data-line]')];
    const off = paths.filter(path => {
      const box = document.getElementById(`node-${path.dataset.line}`)!.getBoundingClientRect();
      const line = path.getBoundingClientRect();
      return line.right < box.left - 1 || line.left > box.right + 1 || line.bottom < box.top - 1 || line.top > box.bottom + 1;
    });
    return { off: off.length, paths: paths.length };
  });
  expect(paths).toBe(4);
  expect(off).toBe(0);
});

test('desfazer e refazer a meio dão o resultado final', async ({ page }) => {
  await slowDown(page);
  await organize(page);
  const organized = toPlaces(await readPlaces(page));
  await isMoving(page);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await isMoving(page);
  expect(await readSaved(page)).toEqual(toPlaces(NODES));
  await page.getByRole('button', { name: 'Refazer' }).click();
  expect(await readSaved(page)).toEqual(organized);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await settled(page);
  expect(toPlaces(await readPlaces(page))).toEqual(toPlaces(NODES));
});

test('dois "Organizar" seguidos acabam no mesmo sítio', async ({ page }) => {
  await organize(page);
  const first = toPlaces(await readPlaces(page));
  await organize(page);
  await settled(page);
  const after = await readPlaces(page);
  expect(toPlaces(after)).toEqual(first);
  after.forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
});

test('um tópico novo nasce do pai, e o que se elimina encolhe', async ({ page }) => {
  await slowDown(page);
  await page.locator('#node-a').click();
  await page.keyboard.press('Tab');
  await isMoving(page);
  const [parent, born] = [(await readPlaces(page)).find(p => p.id === 'a')!, (await readPlaces(page)).at(-1)!];
  expect(born.seenX).toBeLessThan(born.x - 20);
  expect(born.seenX).toBeGreaterThanOrEqual(parent.x);
  await page.keyboard.press('Enter');
  await settled(page);
  await expect(topics(page)).toHaveCount(6);

  await page.locator('#node-a').click();
  await page.keyboard.press('Delete');
  await expect(topics(page)).toHaveCount(2); // r e b: o estado muda logo
  await expect(canvasOf(page).locator('div[data-leaving] > div')).not.toHaveCount(0);
  await expect(canvasOf(page).locator('[data-leaving]')).toHaveCount(0);
});

test('ao abrir um mapa, os ramos crescem da raiz', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--grow', '7s')));
  await page.reload();
  await isMoving(page);
  const places = await readPlaces(page);
  for (const p of places) expect(Math.hypot(p.seenX, p.seenY)).toBeLessThan(Math.hypot(p.x, p.y) + 0.01);
  expect(toPlaces(places)).toEqual(toPlaces(NODES));
  // Agarrar um tópico acaba logo com a animação
  await page.locator('#node-r').hover();
  await page.mouse.down();
  await expect(page.locator('[data-moving]')).toHaveCount(0);
  (await readPlaces(page)).forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
});

test('não há um render do React por fotograma', async ({ page }) => {
  await slowDown(page);
  await organize(page);
  await isMoving(page);
  await page.waitForTimeout(1200); // o render de "Guardado"
  // Um render que mude alguma coisa mexe em atributos que não são da animação
  const others = await page.evaluate(async () => {
    const seen: string[] = [];
    let moved = 0;
    const observer = new MutationObserver(all => all.forEach(m => {
      const el = m.target as Element;
      if (m.type === 'attributes' && (el.matches('[data-topic], [data-line], .node-action-menu') || el.firstElementChild?.matches('svg'))) moved++;
      else seen.push(`${m.type} ${m.attributeName}`);
    }));
    observer.observe(document.getElementById('root')!, { subtree: true, childList: true, attributes: true, characterData: true });
    await new Promise(resolve => setTimeout(resolve, 500));
    return { seen, moved };
  });
  expect(others.moved).toBeGreaterThan(20);
  expect(others.seen).toEqual([]);
});

for (const [count, moves] of [[150, true], [200, false]] as const) {
  test(`com ${count} tópicos, "Organizar" ${moves ? 'desliza' : 'vai direto ao sítio'}`, async ({ page, context }) => {
    await seed(context, { 'mind_flow:map:um': JSON.stringify({ version: 2, rev: 9, base: null, map: makeMap('um', { nodes: makeVariedMap(count) }) }) });
    await page.reload();
    await expect(topics(page)).toHaveCount(count);
    await settled(page);
    await slowDown(page);
    await organize(page);
    await expect(page.locator('[data-moving]')).toHaveCount(moves ? 1 : 0);
    const places = await readPlaces(page);
    expect(places.some(p => p.seenX !== p.x)).toBe(moves);
    expect(await readSaved(page)).toEqual(toPlaces(places));
  });
}

/** A câmara que se vê agora */
const readCamera = (page: Page) =>
  page.locator('#mindmap-main-canvas > div').first().evaluate(el => {
    const m = new DOMMatrix((el as HTMLElement).style.transform);
    return { x: m.e, y: m.f, zoom: m.a };
  });
const fit = (page: Page) => page.getByRole('button', { name: 'Ajustar' }).click();

test('a câmara desliza em "Ajustar", com o menu do tópico atrás', async ({ page }) => {
  const start = await readCamera(page);
  await page.locator('#node-a').click();
  await page.mouse.move(400, 500);
  await page.mouse.wheel(500, 300);
  const away = await readCamera(page);
  expect(away.x).toBeCloseTo(start.x - 500, 0);
  await slowDown(page);
  await fit(page);
  await isMoving(page);
  await page.waitForTimeout(200);
  const during = await readCamera(page);
  expect(during.x).toBeGreaterThan(away.x);
  expect(during.x).toBeLessThan(start.x - 1);
  // O menu acompanha o tópico a cada fotograma
  const gap = await page.evaluate(() => {
    const [menu, topic] = ['.node-action-menu', '#node-a'].map(s => document.querySelector<HTMLElement>(s)!);
    const box = topic.getBoundingClientRect();
    return Math.abs(menu.offsetLeft + menu.offsetWidth / 2 - (box.left + box.right) / 2);
  });
  expect(gap).toBeLessThan(2);
  await page.addStyleTag({ content: ':root:root:root { --glide: .1s }' });
});

for (const [name, act] of Object.entries({
  roda: async (page: Page) => page.mouse.wheel(0, 50),
  arrastar: async (page: Page) => {
    await page.mouse.down();
    await page.mouse.move(400, 450);
  },
})) {
  test(`${name}: responde na hora e interrompe a câmara e os tópicos`, async ({ page }) => {
    await page.mouse.move(400, 500);
    await page.mouse.wheel(500, 300);
    await slowDown(page);
    await organize(page);
    await isMoving(page);
    await page.waitForTimeout(150);
    await page.mouse.move(400, 500);
    const before = await readCamera(page);
    await act(page);
    await expect(page.locator('[data-moving]')).toHaveCount(0);
    const after = await readCamera(page);
    // Continua de onde se via (a câmara andou um pouco entre a leitura e o gesto), sem saltar para o destino
    expect(Math.abs(after.x - before.x)).toBeLessThan(60);
    (await readPlaces(page)).forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
    await page.waitForTimeout(200);
    expect(await readCamera(page)).toEqual(after);
    await page.mouse.up();
  });
}

test('a câmara desliza para mostrar o tópico que o painel ia tapar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await fit(page);
  await settled(page);
  await page.locator('#node-b').click();
  await slowDown(page);
  const before = await readCamera(page);
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await isMoving(page);
  await settled(page);
  expect(await readCamera(page)).not.toEqual(before);
  const [topic, panel] = [await page.locator('#node-b').boundingBox(), await page.getByRole('complementary').boundingBox()];
  expect(topic!.y + topic!.height).toBeLessThan(panel!.y);
});

test('a cor do ramo passa do tópico para os filhos, em onda', async ({ page }) => {
  await page.locator('#node-a').click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await settled(page);
  await page.getByRole('button', { name: 'Cor #1d4ed8' }).click();
  const readDelays = (selector: string) =>
    page.locator(selector).evaluate(el => el.getAnimations().map(a => a.effect!.getTiming().delay));
  const [first, child, next, line] = [await readDelays('#node-a'), await readDelays('#node-a1'), await readDelays('#node-a2'), await readDelays('[data-line=a2]')];
  expect(Math.max(...first)).toBe(0);
  expect(Math.max(...child)).toBe(70);
  expect(Math.max(...next)).toBe(105);
  expect(Math.max(...line)).toBe(105);
  // O que fica guardado são logo as cores finais
  await settled(page);
  await expect(page.locator('#node-a')).toHaveCSS('background-color', 'rgb(29, 78, 216)');
  await expect(page.locator('#node-b')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('as cores passam de um tema para o outro aos poucos', async ({ page }) => {
  await page.getByRole('button', { name: 'Aparência' }).click();
  await settled(page);
  await slowDown(page, '--theme: 3s;');
  const read = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const start = await read();
  await page.getByRole('button', { name: 'Noite' }).click();
  await page.waitForTimeout(400);
  const during = await read();
  expect([start, 'rgb(24, 19, 31)']).not.toContain(during);
  await expect.poll(read, { timeout: 6000 }).toBe('rgb(24, 19, 31)');
  // Ao abrir outra vez, já começa no tema escolhido
  await page.reload({ waitUntil: 'commit' });
  await page.waitForSelector('body', { state: 'attached' });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg'))).toMatch(/#18131f|rgb\(24, 19, 31\)/);
});

for (const how of ['no sistema', 'em "Menos movimento"']) {
  test(`com menos movimento pedido ${how}, nada se anima`, async ({ page }) => {
    if (how === 'no sistema') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Aparência' }).click();
    const option = page.getByRole('switch', { name: 'Menos movimento' });
    if (how === 'no sistema') await expect(option).toBeDisabled();
    else await page.getByText('Menos movimento').click();
    await expect(option).toBeChecked();
    // Regista tudo o que comece, por pouco que dure
    const watch = () =>
      page.evaluate(() => {
        const seen: string[] = ((window as any).seen = []);
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
          seen.push(`animate ${this.className}`);
          return animate.apply(this, args);
        };
        for (const type of ['animationstart', 'transitionrun']) document.addEventListener(type, e => seen.push(`${type} ${(e.target as Element).className}`), true);
        new MutationObserver(all => all.forEach(m => {
          if (document.querySelector('[data-moving], [data-leaving]')) seen.push(`a mexer: ${m.attributeName}`);
        })).observe(document.body, { subtree: true, childList: true, attributes: true });
      });
    const expectStill = async (what: string) => {
      const active = await page.evaluate(() => document.getAnimations().length);
      expect([what, active, await page.evaluate(() => (window as any).seen)]).toEqual([what, 0, []]);
    };
    await page.waitForTimeout(100); // os avisos do que acabou com o clique
    await watch();
    const steps: Record<string, () => Promise<unknown>> = {
      tema: () => page.getByRole('button', { name: 'Noite' }).click(),
      'fechar painel': () => page.keyboard.press('Escape'),
      menu: () => page.locator('#node-a').click(),
      estilo: () => page.getByRole('button', { name: 'Estilo do tópico' }).click(),
      'cor do ramo': () => page.getByRole('button', { name: 'Cor #1d4ed8' }).click(),
      separador: () => page.getByRole('tab', { name: 'Forma' }).click(),
      forma: () => page.getByRole('button', { name: 'Nuvem' }).click(),
      organizar: async () => {
        await page.keyboard.press('Escape');
        await organize(page);
      },
      ajustar: () => fit(page),
      desfazer: () => page.getByRole('button', { name: 'Desfazer' }).click(),
      refazer: () => page.getByRole('button', { name: 'Refazer' }).click(),
      adicionar: async () => {
        await page.locator('#node-b').click();
        await page.keyboard.press('Tab');
      },
      'cancelar o novo': () => page.keyboard.press('Escape'),
      eliminar: async () => {
        await page.locator('#node-a').click();
        await page.keyboard.press('Delete');
      },
      'outro mapa': async () => {
        await openList(page);
        await page.getByText('Mapa dois', { exact: true }).click();
      },
    };
    for (const [what, act] of Object.entries(steps)) {
      await act();
      await expectStill(what);
    }

    // Fica guardado, e a app já abre assim
    await page.reload();
    await watch();
    await expect(topics(page)).toHaveCount(2);
    if (how !== 'no sistema') await expect(page.locator('html')).toHaveAttribute('data-calm');
    await page.waitForTimeout(100);
    await expectStill('abrir');
  });
}

test('ligar "Menos movimento" acaba logo com o que está a mexer', async ({ page }) => {
  await page.getByRole('button', { name: 'Aparência' }).click();
  await settled(page);
  await slowDown(page);
  await organize(page);
  await isMoving(page);
  await page.getByText('Menos movimento').click();
  await expect(page.locator('[data-moving]')).toHaveCount(0, { timeout: 500 });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  (await readPlaces(page)).forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
});
