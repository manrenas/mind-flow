import { expect, test } from '@playwright/test';

test('cria um tópico e mantém-no depois de recarregar', async ({ page }) => {
  // Os testes não dependem da rede nem enviam visitas para o Analytics.
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort());
  await page.goto('/');

  const topics = page.locator('.mind-map-node');
  await expect(topics).toHaveCount(13);

  await page.locator('#node-root-node').click();
  await page.locator('.node-action-menu button').first().click();
  await page.getByPlaceholder('Escreve o texto...').fill('Tópico de teste');
  await page.keyboard.press('Enter');

  await expect(topics).toHaveCount(14);
  await expect(topics.filter({ hasText: 'Tópico de teste' })).toBeVisible();

  await page.reload();

  await expect(topics).toHaveCount(14);
  await expect(topics.filter({ hasText: 'Tópico de teste' })).toBeVisible();
});
