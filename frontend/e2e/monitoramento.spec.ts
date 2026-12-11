import { expect, test } from '@playwright/test';

import { entrar } from './contas';

test('admin abre o Monitoramento: tabela por empresa e formulário em etapas', async ({ page }) => {
  await entrar(page, 'admin');
  await page.getByRole('link', { name: 'Monitoramento' }).click();

  await expect(page).toHaveURL(/\/monitoramento$/);
  await expect(page.getByRole('heading', { name: 'Monitoramento' })).toBeVisible();
  // Espera a lista sair do "Carregando" antes de decidir se há empresa.
  await expect(page.getByText('Carregando as empresas…')).toHaveCount(0);
  const registrar = page.getByRole('link', { name: /^Registrar/ }).first();
  test.skip((await registrar.count()) === 0, 'nenhuma empresa com plano aprovado no banco');

  await registrar.click();
  await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();
  await expect(page.getByLabel('Nome da startup')).toHaveCount(0);

  await page.getByLabel('Estado').selectOption('RJ');
  await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
  await page.locator('#mon-forma_ingresso').fill('Startup');
  await page.getByRole('option', { name: 'Startup Campos' }).click();
  await page.getByRole('button', { name: 'Próximo' }).click();

  await expect(page.getByRole('heading', { name: 'Eixo Empreendedor' })).toBeVisible();
  // A equipe vem da etapa 4 do plano: o total já chega escolhido.
  await expect(page.getByLabel('Qual o número total de pessoas na equipe?')).not.toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Doutores' })).not.toHaveValue('');
});

test('o Power BI do monitoramento fica na Visão geral do admin', async ({ page }) => {
  await entrar(page, 'admin');
  await page.getByRole('link', { name: 'Visão geral' }).click();

  await expect(page.locator('iframe[src*="app.powerbi.com"]')).toBeVisible();
  // Para o admin a visão geral é só o painel: os cartões de conta saíram.
  await expect(page.getByRole('heading', { name: 'Sua conta' })).toHaveCount(0);
});

test('incubado não entra no Monitoramento', async ({ page }) => {
  await entrar(page, 'incubado');
  await page.goto('/monitoramento');

  await expect(page).not.toHaveURL(/\/monitoramento$/);
  await expect(page.getByRole('link', { name: 'Monitoramento' })).toHaveCount(0);
});
