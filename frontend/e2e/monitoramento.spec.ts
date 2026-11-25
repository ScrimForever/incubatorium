import { expect, test } from '@playwright/test';

import { entrar } from './contas';

test('admin abre o Monitoramento pelo menu e vê o painel do Power BI', async ({ page }) => {
  await entrar(page, 'admin');
  await page.getByRole('link', { name: 'Monitoramento' }).click();

  await expect(page).toHaveURL(/\/monitoramento$/);
  await expect(page.getByRole('heading', { name: 'Monitoramento' })).toBeVisible();
  await expect(page.locator('iframe[src*="app.powerbi.com"]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir em nova aba' })).toHaveAttribute(
    'target',
    '_blank',
  );

  await page.getByRole('switch', { name: 'Mostrar painel nesta tela' }).uncheck();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('incubado não entra no Monitoramento', async ({ page }) => {
  await entrar(page, 'incubado');
  await page.goto('/monitoramento');

  await expect(page).not.toHaveURL(/\/monitoramento$/);
  await expect(page.getByRole('link', { name: 'Monitoramento' })).toHaveCount(0);
});
