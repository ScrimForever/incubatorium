import { expect, test } from '@playwright/test';

import { entrar } from './contas';
import { API } from './massa';

test('admin vê o login recusado na auditoria, filtrado por e-mail e evento', async ({
  page,
  request,
}) => {
  // Uma recusa com e-mail único: a linha é desta execução, não de outra.
  const email = `pw.auditoria.${Date.now()}@teccampos.com`;
  const recusa = await request.post(`${API}/auth/jwt/login`, {
    form: { username: email, password: 'senha-errada' },
  });
  expect(recusa.status()).toBe(400);

  await entrar(page, 'admin');
  await page.getByRole('link', { name: 'Auditoria' }).click();
  await expect(page).toHaveURL(/\/auditoria$/);
  await expect(page.getByRole('heading', { name: 'Auditoria' })).toBeVisible();

  await page.getByRole('button', { name: 'Logins recusados' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Filtrar' }).click();

  const linha = page.locator('.tabela tbody tr', { hasText: email });
  await expect(linha).toHaveCount(1);
  await expect(linha).toContainText('Login recusado');
  await expect(linha).toContainText('e-mail ou senha errados');

  // O mesmo e-mail na aba de logins com sucesso não tem nada.
  await page.getByRole('button', { name: 'Logins', exact: true }).click();
  await expect(page.getByText('Nenhum acesso com esses filtros.')).toBeVisible();
});

test('admin baixa o PDF de acessos com falha', async ({ page }) => {
  await entrar(page, 'admin');
  await page.goto('/auditoria');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Acessos com falha' }).click();
  expect((await download).suggestedFilename()).toMatch(/^acessos-falha-\d{4}-\d{2}-\d{2}\.pdf$/);
});

test('quem não é admin não entra na auditoria', async ({ page }) => {
  await entrar(page, 'colaborador');
  await page.goto('/auditoria');
  await expect(page).toHaveURL(/\/dashboard\/colaborador$/);
});
