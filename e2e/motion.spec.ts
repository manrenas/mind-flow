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
const slowDown = (page: Page, tokens = '--rapido: 1.7s; --medio: 3.2s; --mapa: 4.2s;') =>
  page.addStyleTag({ content: `:root:root { ${tokens} }` });

test.use({ contextOptions: { reducedMotion: 'no-preference' } });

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
  await slowDown(page, '--mapa: 8s;');
  await organize(page);
  await isMoving(page);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('button', { name: /SVG/ }).click();
  const exported = await readFile((await (await downloading).path())!, 'utf8');
  const savePNG = async () => {
    const saving = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar' }).click();
    await page.getByRole('button', { name: /PNG/ }).click();
    return (await readFile((await (await saving).path())!)).toString('base64');
  };
  const png = await savePNG();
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
  expect((await savePNG()) === png).toBe(true);
  const lines = await page.locator('[data-line]').evaluateAll(all => all.map(l => l.getAttribute('d')));
  lines.forEach(d => expect(exported).toContain(`d="${d}"`));
});

test('as ligações tocam nos tópicos em todos os fotogramas', async ({ page }) => {
  await page.getByRole('button', { name: 'Desfazer' }).waitFor();
  const { frames, off } = await page.evaluate(async () => {
    const touches = (a: DOMRect, b: DOMRect) => a.left <= b.right + 1 && b.left <= a.right + 1 && a.top <= b.bottom + 1 && b.top <= a.bottom + 1;
    [...document.querySelectorAll<HTMLElement>('nav button')].find(b => b.textContent === 'Organizar')!.click();
    let [frames, off] = [0, 0];
    do {
      await new Promise(requestAnimationFrame);
      frames++;
      for (const line of document.querySelectorAll<SVGPathElement>('[data-line]')) {
        const id = line.dataset.line!;
        const parent = { a: 'r', b: 'r', a1: 'a', a2: 'a' }[id]!;
        for (const end of [id, parent]) {
          if (!touches(line.getBoundingClientRect(), document.getElementById(`node-${end}`)!.getBoundingClientRect())) off++;
        }
      }
    } while (document.querySelector('[data-moving]'));
    return { frames, off };
  });
  expect(frames).toBeGreaterThan(8);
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
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--abertura', '7s')));
  await page.reload();
  await isMoving(page);
  const places = await readPlaces(page);
  for (const p of places) expect(Math.hypot(p.seenX, p.seenY)).toBeLessThan(Math.hypot(p.x, p.y) + 0.01);
  expect(toPlaces(places)).toEqual(toPlaces(NODES));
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
  await page.addStyleTag({ content: ':root:root:root { --mapa: .1s }' });
});

const isClose = (a: Record<string, number>, b: Record<string, number>, precision = 1) => {
  for (const key of Object.keys(b)) expect(a[key], key).toBeCloseTo(b[key], precision);
};
/** Guarda a câmara que se vê no instante de cada gesto, antes de a app o receber */
const watchCamera = (page: Page, type: string) =>
  page.evaluate(type => {
    const layer = document.querySelector<HTMLElement>('#mindmap-main-canvas > div')!;
    const read = () => {
      const m = new DOMMatrix(layer.style.transform);
      return { x: m.e, y: m.f, zoom: m.a };
    };
    window.addEventListener(type, () => ((window as any).atGesture ??= read()), true);
  }, type);
const atGesture = (page: Page) => page.evaluate(() => (window as any).atGesture as { x: number; y: number; zoom: number });

/** Deixa o mapa longe e manda-o voltar, muito devagar. "Organizar" também põe os tópicos a andar. */
async function startMoving(page: Page, how: typeof organize) {
  await page.mouse.move(400, 500);
  await page.mouse.wheel(300, 200);
  await settled(page);
  await slowDown(page);
  await how(page);
  await isMoving(page);
  await page.waitForTimeout(200);
}

test('a roda interrompe a câmara sem salto, e os tópicos acabam o seu caminho', async ({ page }) => {
  await startMoving(page, organize);
  await watchCamera(page, 'wheel');
  await page.mouse.move(400, 500);
  await page.mouse.wheel(10, 50);
  await expect.poll(() => atGesture(page)).toBeTruthy();
  const before = await atGesture(page);
  await page.waitForTimeout(150);
  isClose(await readCamera(page), { x: before.x - 10, y: before.y - 50, zoom: before.zoom });
  await isMoving(page); // os tópicos
  const [one, two] = [await readPlaces(page), (await page.waitForTimeout(150), await readPlaces(page))];
  expect(two).not.toEqual(one);
  isClose(await readCamera(page), { x: before.x - 10, y: before.y - 50 });
  await settled(page);
  (await readPlaces(page)).forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
});

test('arrastar o fundo a meio de "Ajustar" segue o dedo, sem salto', async ({ page }) => {
  await startMoving(page, fit);
  await watchCamera(page, 'pointerdown');
  await page.mouse.move(400, 600);
  await page.mouse.down();
  const before = await atGesture(page);
  for (const [x, y] of [[401, 600], [420, 590], [470, 560]]) {
    await page.mouse.move(x, y);
    await expect.poll(async () => (await readCamera(page)).x).toBeCloseTo(before.x + x - 400, 1);
    isClose(await readCamera(page), { y: before.y + y - 600, zoom: before.zoom });
  }
  await page.mouse.up();
  await expect(page.locator('[data-moving]')).toHaveCount(0);
  isClose(await readCamera(page), { x: before.x + 70, y: before.y - 40, zoom: before.zoom });
});

test.describe('com dois dedos', () => {
  test.use({ hasTouch: true });

  test('a pinça interrompe a câmara sem salto, e amplia a partir do que se vê', async ({ page }) => {
    await startMoving(page, fit);
    await watchCamera(page, 'touchstart');
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: number[][]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [[350, 600], [450, 600]]);
    const before = await atGesture(page);
    isClose(await readCamera(page), before); // parou onde estava
    await page.waitForTimeout(150);
    isClose(await readCamera(page), before);
    // Os dedos afastam-se de 100 para 150 px, com o meio no mesmo sítio
    await touch('touchMove', [[325, 600], [475, 600]]);
    const after = { zoom: before.zoom * 1.5, x: 400 - (400 - before.x) * 1.5, y: 600 - (600 - before.y) * 1.5 };
    await expect.poll(async () => (await readCamera(page)).zoom).toBeCloseTo(after.zoom, 2);
    isClose(await readCamera(page), after, 0);
    await touch('touchEnd', []);
    await page.waitForTimeout(150);
    isClose(await readCamera(page), after, 0); // e a animação não volta
    await expect(page.locator('[data-moving]')).toHaveCount(0);
  });
});

test('agarrar um ramo a meio de "Organizar" parte de onde ele se vê, sem saltos', async ({ page }) => {
  await slowDown(page);
  await organize(page);
  await isMoving(page);
  await page.waitForTimeout(250);
  const readSeen = async () => Object.fromEntries((await readPlaces(page)).map(p => [p.id, [p.seenX, p.seenY]])) as Record<string, number[]>;
  // O tópico anda: agarra-se onde ele estiver nesse instante
  const box = (await page.locator('#node-a').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  const caught = await readSeen();
  await page.waitForTimeout(200);
  const waited = await readSeen();
  for (const id of ['a', 'a1', 'a2']) expect(waited[id]).toEqual(caught[id]); // espera pelo dedo
  expect(waited.b).not.toEqual(caught.b); // o resto continua

  const { zoom } = await readCamera(page);
  for (const [dx, dy] of [[8, 0], [30, 20], [60, -40]]) {
    await page.mouse.move(x + dx, y + dy);
    await expect.poll(async () => Math.abs((await readSeen()).a[0] - caught.a[0] - dx / zoom)).toBeLessThan(1.5);
    const seen = await readSeen();
    for (const id of ['a', 'a1', 'a2']) {
      expect(Math.abs(seen[id][0] - caught[id][0] - dx / zoom)).toBeLessThan(1.5);
      expect(Math.abs(seen[id][1] - caught[id][1] - dy / zoom)).toBeLessThan(1.5);
    }
  }
  await page.mouse.up();
  await settled(page);
  const places = await readPlaces(page);
  places.forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
  expect(await readSaved(page)).toEqual(toPlaces(places));
  // Arrastar foi um passo, e organizar outro
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  expect(await readSaved(page)).toEqual(toPlaces(NODES));
});

test('tocar num tópico a meio do caminho não o prende: acaba por chegar', async ({ page }) => {
  await slowDown(page, '--mapa: 1.5s;');
  await organize(page);
  await isMoving(page);
  await page.locator('#node-a').click({ force: true });
  await settled(page);
  (await readPlaces(page)).forEach(p => expect([p.seenX, p.seenY]).toEqual([p.x, p.y]));
});

for (const [width, height] of [[390, 780], [1280, 800]] as const) {
  test(`a ${width} px, o tópico novo nasce à vista, com o painel aberto`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await fit(page);
    await settled(page);
    await page.locator('#node-b').click();
    await settled(page);
    await slowDown(page, '--mapa: 1.2s; --medio: .9s;');
    const parent = (await readPlaces(page)).find(p => p.id === 'b')!;
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    const first = (await readPlaces(page)).at(-1)!;
    expect(Math.hypot(first.seenX - parent.x, first.seenY - parent.y)).toBeLessThan(Math.hypot(first.x - parent.x, first.y - parent.y));
    // Em cada fotograma está dentro do ecrã, e o painel não o tapa
    const seen = await page.evaluate(async () => {
      const frames: { isInside: boolean; isCovered: boolean }[] = [];
      while (document.querySelector('[data-moving]')) {
        const topic = [...document.querySelectorAll<HTMLElement>('[data-topic]')].at(-1)!.firstElementChild!.getBoundingClientRect();
        const panel = document.querySelector('[data-covers=panel]')!.getBoundingClientRect();
        const [x, y] = [(topic.left + topic.right) / 2, (topic.top + topic.bottom) / 2];
        frames.push({
          isInside: topic.left >= 0 && topic.right <= innerWidth && topic.top >= 0 && topic.bottom <= innerHeight,
          isCovered: x > panel.left && x < panel.right && y > panel.top && y < panel.bottom,
        });
        await new Promise(requestAnimationFrame);
      }
      return frames;
    });
    expect(seen.length).toBeGreaterThan(10);
    expect(seen.filter(f => !f.isInside)).toEqual([]);
    // Só nos primeiros instantes, ainda quase transparente, pode o painel passar-lhe por cima ao subir
    expect(seen.filter(f => f.isCovered).length / seen.length).toBeLessThan(0.06);
    expect(seen.slice(Math.ceil(seen.length * 0.06)).some(f => f.isCovered)).toBe(false);
    await expect(page.getByPlaceholder('Escreve o texto...')).toBeFocused();
    await settled(page);
    const [born, panel] = [(await topics(page).last().boundingBox())!, (await page.getByRole('complementary').boundingBox())!];
    if (width < 768) expect(born.y + born.height).toBeLessThan(panel.y);
    else expect(born.x + born.width).toBeLessThan(panel.x);
  });
}

test('abrir e fechar um painel depressa, 5 vezes, não deixa nenhum preso', async ({ page }) => {
  for (const name of ['Aparência', 'Exportar']) {
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name }).click();
      await page.keyboard.press('Escape');
    }
  }
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(page.locator('[data-leaving]')).toHaveCount(0);
  await openList(page);
  await expect(page.locator('aside')).toHaveCount(1);
});

for (const [width, height] of [[360, 740], [390, 780]] as const) {
  test(`a ${width} px, trocar de separador mantém o tópico visível`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.locator('#node-b').click();
    await page.getByRole('button', { name: 'Estilo do tópico' }).click();
    for (const name of ['Forma', 'Texto', 'Linha', 'Cor']) {
      await page.getByRole('tab', { name }).click();
      await settled(page);
      const [topic, panel] = [(await page.locator('#node-b').boundingBox())!, (await page.getByRole('complementary').boundingBox())!];
      const header = (await page.locator('header').boundingBox())!;
      expect(topic.y).toBeGreaterThan(header.y + header.height);
      expect(topic.y + topic.height).toBeLessThan(panel.y);
      expect(topic.x).toBeGreaterThanOrEqual(0);
      expect(topic.x + topic.width).toBeLessThanOrEqual(width);
    }
  });
}

test('ao mudar o tamanho da letra, o tópico muda na hora e só os vizinhos deslizam', async ({ page }) => {
  await page.locator('#node-a1').click();
  await page.getByRole('button', { name: 'Estilo do tópico' }).click();
  await page.getByRole('tab', { name: 'Texto' }).click();
  await settled(page);
  await slowDown(page);
  await page.getByPlaceholder('Escreve o texto...').fill('1\n2\n3\n4\n5\n6');
  await isMoving(page);
  const places = await readPlaces(page);
  const [own, neighbour] = ['a1', 'a2'].map(id => places.find(p => p.id === id)!);
  expect([own.seenX, own.seenY]).toEqual([own.x, own.y]);
  expect(neighbour.seenY).toBeLessThan(neighbour.y - 5);
});

test('arrastar um seletor de cor muda a app na hora', async ({ page }) => {
  await page.getByRole('button', { name: 'Aparência' }).click();
  await page.getByRole('button', { name: 'Noite' }).click();
  await settled(page);
  await slowDown(page, '--tema: 5s;');
  await page.getByLabel('Cor do fundo').fill('#204060');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(32, 64, 96)', { timeout: 500 });
});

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
  expect(Math.max(...next)).toBe(70);
  expect(Math.max(...line)).toBe(70);
  // O que fica guardado são logo as cores finais
  await settled(page);
  await expect(page.locator('#node-a')).toHaveCSS('background-color', 'rgb(29, 78, 216)');
  await expect(page.locator('#node-b')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('as cores passam de um tema para o outro aos poucos', async ({ page }) => {
  await page.getByRole('button', { name: 'Aparência' }).click();
  await settled(page);
  await slowDown(page, '--tema: 3s;');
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
