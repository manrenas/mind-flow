import { BrowserContext, Page } from '@playwright/test';
import { makeTopic } from '../src/utils/testMaps';

export const topics = (page: Page) => page.locator('.mind-map-node');
export const notice = (page: Page) => page.getByTestId('notice');
export const title = (page: Page) => page.getByRole('textbox', { name: 'Nome do mapa' });
export const saveState = (page: Page) => page.getByTestId('save-state');
export const openList = (page: Page) => page.getByTitle('Os meus mapas').click();
export const dump = (page: Page) => page.evaluate(() => ({ ...localStorage }) as Record<string, string>);

export const makeMap = (id: string, props: object = {}) => ({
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

/** Espera que tudo o que está a mexer chegue ao sítio */
export const settled = (page: Page) =>
  page.waitForFunction(
    () => !document.querySelector('[data-moving]') && !document.getAnimations().some(a => a.playState === 'running' || a.pending)
  );

/** Põe dados no armazenamento antes de a app abrir, uma só vez */
export async function seed(context: BrowserContext, data: Record<string, string>) {
  const page = await context.newPage();
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<p>vazio' }));
  await page.goto('/');
  await page.evaluate(items => Object.entries(items).forEach(([k, v]) => localStorage.setItem(k, v)), data);
  await page.close();
}
export const seedLegacy = (context: BrowserContext, maps: unknown[]) =>
  seed(context, { mind_flow_maps: JSON.stringify(maps) });

/** Enche o armazenamento até ao último carácter */
export const fill = (page: Page) =>
  page.evaluate(() => {
    let text = '';
    for (let step = 1 << 22; step >= 1; step = step >> 1) {
      try {
        localStorage.setItem('enchimento', text + 'x'.repeat(step));
        text += 'x'.repeat(step);
      } catch {}
    }
  });
export const empty = (page: Page) => page.evaluate(() => localStorage.removeItem('enchimento'));
