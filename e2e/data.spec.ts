import { readFile } from 'node:fs/promises';
import { BrowserContext, expect, Page, test } from '@playwright/test';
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
    if (dialog.message().startsWith('Eliminar o mapa')) return dialog.accept();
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

const LEGACY = 'mind_flow_maps';
const real = () => readFile('src/utils/fixtures/mind_flow_maps.json', 'utf8');

/** Põe dados no armazenamento antes de a app abrir, uma só vez */
async function seed(context: BrowserContext, data: Record<string, string>) {
  const page = await context.newPage();
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<p>vazio' }));
  await page.goto('/');
  await page.evaluate(items => Object.entries(items).forEach(([k, v]) => localStorage.setItem(k, v)), data);
  await page.close();
}
const seedLegacy = (context: BrowserContext, maps: unknown[]) => seed(context, { [LEGACY]: JSON.stringify(maps) });
const dump = (page: Page) => page.evaluate(() => ({ ...localStorage }) as Record<string, string>);
/** Enche o armazenamento até ao último carácter */
const fill = (page: Page) =>
  page.evaluate(() => {
    let text = '';
    for (let step = 1 << 22; step >= 1; step = step >> 1) {
      try {
        localStorage.setItem('enchimento', text + 'x'.repeat(step));
        text += 'x'.repeat(step);
      } catch {}
    }
  });
const openList = (page: Page) => page.getByTitle('Os meus mapas').click();
const title = (page: Page) => page.getByRole('textbox', { name: 'Nome do mapa' });
async function readDownload(page: Page, click: () => Promise<void>) {
  const downloading = page.waitForEvent('download');
  await click();
  return readFile(await (await downloading).path(), 'utf8');
}

test.describe('arranque', () => {
  test('os dados reais da versão antiga passam sem diferenças', async ({ page, context }) => {
    const legacy = await real();
    await seed(context, { [LEGACY]: legacy });
    await page.goto('/');
    await expect(topics(page)).toHaveCount(4);
    await openList(page);
    for (const name of ['Análise de Biologia 🧬 (Cópia)', 'Planejamento do Meu Projeto 🎯']) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }
    const data = await dump(page);
    expect(data[LEGACY]).toBe(legacy);
    for (const map of JSON.parse(legacy)) {
      expect(JSON.stringify(JSON.parse(data[`mind_flow:map:${map.id}`]).map)).toBe(JSON.stringify(map));
    }
    await expect(notice(page)).toHaveCount(0);
  });

  test('um mapa estragado não impede os outros, e o original fica na lista', async ({ page, context }) => {
    const bad = makeMap('mau', { nodes: [null] });
    const loose = makeMap('solto', { nodes: [...makeMap('x').nodes, makeTopic('b', 'fantasma')] });
    await seedLegacy(context, [bad, makeMap('bom'), loose]);
    await page.goto('/');
    await expect(topics(page)).toHaveCount(2);
    await expect(notice(page)).toHaveCount(2);
    const rejected = notice(page).filter({ hasText: 'Não foi possível abrir o mapa «Mapa mau».' });
    expect(await readDownload(page, () => rejected.getByRole('button', { name: 'Descarregar original' }).click())).toBe(JSON.stringify(bad));
    await expect(notice(page).filter({ hasText: 'O mapa «Mapa solto» tinha 1 problema e foi reparado.' })).toBeVisible();

    // Os avisos não voltam, mas os originais continuam acessíveis e sem repetições
    for (let i = 0; i < 2; i++) {
      await page.reload();
      await expect(topics(page)).toHaveCount(2);
      await expect(notice(page)).toHaveCount(0);
    }
    await openList(page);
    await expect(page.getByRole('button', { name: /^Descarregar original/ })).toHaveCount(2);
    const button = page.getByRole('button', { name: 'Descarregar original de Mapa solto' });
    expect(await readDownload(page, () => button.click())).toBe(JSON.stringify(loose));
  });

  test('abre o último mapa usado', async ({ page, context }) => {
    await seedLegacy(context, [makeMap('um'), makeMap('dois'), makeMap('três')]);
    await page.goto('/');
    await expect(title(page)).toHaveValue('Mapa um');
    await openList(page);
    await page.getByText('Mapa três').click();
    await page.reload();
    await expect(title(page)).toHaveValue('Mapa três');
    // Também numa janela nova
    const other = await context.newPage();
    await other.goto('/');
    await expect(title(other)).toHaveValue('Mapa três');
  });

  test('um mapa apagado não volta depois de recarregar', async ({ page, context }) => {
    await seedLegacy(context, [makeMap('um'), makeMap('dois')]);
    await page.goto('/');
    await openList(page);
    await page.getByText('Mapa um').hover();
    await page.getByTitle('Eliminar mapa').first().click();
    await expect(title(page)).toHaveValue('Mapa dois');
    await page.reload();
    await expect(title(page)).toHaveValue('Mapa dois');
    await openList(page);
    await expect(page.getByText('Mapa um')).toHaveCount(0);
    expect(JSON.parse((await dump(page))[LEGACY])).toHaveLength(2);
  });

  test('sem espaço para migrar, bloqueia a edição e deixa descarregar tudo', async ({ page, context }) => {
    const legacy = await real();
    await seed(context, { [LEGACY]: legacy });
    const filler = await context.newPage();
    await filler.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<p>vazio' }));
    await filler.goto('/');
    await fill(filler);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Não há espaço para abrir os teus mapas' })).toBeVisible();
    await expect(topics(page)).toHaveCount(0);
    expect(await readDownload(page, () => page.getByRole('button', { name: 'Descarregar todos os mapas' }).click())).toBe(legacy);
    expect(Object.keys(await dump(page)).sort()).toEqual(['enchimento', LEGACY].sort());

    await filler.evaluate(() => localStorage.removeItem('enchimento'));
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(topics(page)).toHaveCount(4);
  });

  test('eliminar um mapa funciona com o armazenamento cheio, e uma edição que não coube avisa', async ({ page, context }) => {
    await seedLegacy(context, [makeMap('um'), makeMap('dois'), makeMap('três')]);
    await page.goto('/');
    await expect(topics(page)).toHaveCount(2);
    await fill(page);
    await openList(page);
    await page.getByText('Mapa um').hover();
    await page.getByTitle('Eliminar mapa').first().click();
    await expect(title(page)).toHaveValue('Mapa dois');
    await expect(notice(page)).toHaveCount(0);
    await fill(page);

    await title(page).fill('Um nome bastante mais comprido do que o anterior');
    await expect(notice(page)).toContainText('Não foi possível guardar');
    await page.evaluate(() => localStorage.removeItem('enchimento'));
    await title(page).fill('Agora cabe');
    await expect(notice(page)).toHaveCount(0);
    await page.reload();
    await expect(title(page)).toHaveValue('Agora cabe');
    await expect(page.getByText('Mapa um')).toHaveCount(0);
  });

  test('sem espaço para guardar o original, um mapa reparado abre só para leitura', async ({ page, context }) => {
    await seedLegacy(context, [makeMap('um'), makeMap('dois')]);
    await page.goto('/');
    await expect(topics(page)).toHaveCount(2);
    const damaged = await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('mind_flow:map:um')!);
      record.map.nodes.push(null);
      localStorage.setItem('mind_flow:map:um', JSON.stringify(record));
      return JSON.stringify(record);
    });
    await fill(page);
    await page.reload();
    await expect(notice(page)).toContainText('abre só para leitura');
    await title(page).fill('Outro nome');
    await expect(title(page)).toHaveValue('Mapa um');
    await topics(page).first().click();
    await page.keyboard.press('Tab');
    await expect(topics(page)).toHaveCount(2);
    expect((await dump(page))['mind_flow:map:um']).toBe(damaged);
    await openList(page);
    await expect(page.getByRole('button', { name: 'Descarregar original de Mapa um' })).toBeVisible();
  });

  test('um erro ao desenhar um mapa deixa descarregar os dados e abrir outro', async ({ page, context }) => {
    await page.addInitScript(() => {
      const measureText = CanvasRenderingContext2D.prototype.measureText;
      CanvasRenderingContext2D.prototype.measureText = function (text) {
        if (text.includes('BOOM')) throw new Error('BOOM');
        return measureText.call(this, text);
      };
    });
    const maps = [makeMap('mau', { nodes: [makeTopic('r', null, { text: 'BOOM' })] }), makeMap('bom')];
    await seedLegacy(context, maps);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Algo correu mal' })).toBeVisible();
    const all = JSON.parse(await readDownload(page, () => page.getByRole('button', { name: 'Descarregar todos os dados' }).click()));
    expect(all[LEGACY]).toBe(JSON.stringify(maps));
    expect(JSON.parse(all['mind_flow:map:mau']).map).toEqual(maps[0]);
    await page.getByRole('button', { name: 'Abrir outro mapa' }).click();
    await expect(title(page)).toHaveValue('Mapa bom');
  });
});

test.describe('como em http://IP:3000 no telemóvel', () => {
  test('sem Web Locks nem crypto.subtle, dois separadores migram bem', async ({ context }) => {
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'locks', { value: undefined });
      Object.defineProperty(Crypto.prototype, 'subtle', { value: undefined });
      Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined });
    });
    const legacy = await real();
    await seed(context, { [LEGACY]: legacy });
    const pages = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all(pages.map(p => p.goto('/')));
    for (const p of pages) await expect(topics(p)).toHaveCount(4);
    const data = await dump(pages[0]);
    expect(Object.keys(data).filter(k => k.startsWith('mind_flow:map:'))).toHaveLength(3);
    expect(data['mind_flow:lock']).toBeUndefined();
    expect(data[LEGACY]).toBe(legacy);
  });

  test('com o armazenamento bloqueado, abre e avisa que nada fica guardado', async ({ page }) => {
    await page.addInitScript(() => {
      for (const kind of ['localStorage', 'sessionStorage']) {
        Object.defineProperty(window, kind, {
          get() {
            throw new DOMException('bloqueado', 'SecurityError');
          },
        });
      }
    });
    await page.goto('/');
    await expect(topics(page)).toHaveCount(13);
    await expect(notice(page)).toContainText('nada do que fizeres aqui fica guardado');
    await expect(page.getByText('Guardado automaticamente')).toHaveCount(0);
    await title(page).fill('Ainda dá para usar');
    await expect(title(page)).toHaveValue('Ainda dá para usar');
  });
});

test('uma versão antiga aberta noutro separador dá uma única cópia, quando acaba de gravar', async ({ page, context }) => {
  await seedLegacy(context, [makeMap('um'), makeMap('dois')]);
  await page.goto('/');
  await expect(topics(page)).toHaveCount(2);

  // A versão antiga grava a lista toda a cada movimento do arrasto
  const old = await context.newPage();
  await old.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<p>antiga' }));
  await old.goto('/');
  const drag = (from: number) =>
    old.evaluate(async start => {
      for (let i = 1; i <= 25; i++) {
        const maps = JSON.parse(localStorage.mind_flow_maps);
        maps[0].nodes[1].x = start + i;
        localStorage.mind_flow_maps = JSON.stringify(maps);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }, from);
  const readCopies = async () =>
    Object.entries(await dump(page))
      .filter(([key]) => key.startsWith('mind_flow:map:um-anterior'))
      .map(([, value]) => JSON.parse(value).map.nodes[1].x);

  await drag(1000);
  expect(await readCopies()).toEqual([]);
  await expect(notice(page)).toContainText('«Mapa um» mudou numa versão antiga da app');
  expect(await readCopies()).toEqual([1025]);
  await openList(page);
  await expect(page.getByText('Mapa um (versão anterior)')).toHaveCount(1);

  await page.reload();
  await expect(topics(page)).toHaveCount(2);
  await page.waitForTimeout(2600);
  await expect(notice(page)).toHaveCount(0);
  expect(await readCopies()).toEqual([1025]);
});
