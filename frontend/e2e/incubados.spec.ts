import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

import { expect, test } from '@playwright/test';

import { CONTAS, entrar } from './contas';
import { API, criarConta } from './massa';

/**
 * Nada no backend preenche `situacao_incubacao` (T079 do Scrim): sem ela o
 * incubado não aparece no painel e a troca dá `409`. Para exercitar a tela, a
 * situação entra direto no Postgres do Docker, como na receita do CLAUDE.md.
 * Sem Docker à mão, o teste que depende disso é pulado — não falha.
 */
function definirSituacao(email: string, situacao: 'ativo' | 'concluido' | 'desistente'): boolean {
  const sql = `update "user" set situacao_incubacao='${situacao}' where email='${email}'`;
  try {
    execSync(
      `docker compose exec -T -e PGPASSWORD=teccampos123 db psql -h localhost -U teccampos -d teccampos -c "${sql.replace(/"/g, '\\"')}"`,
      { cwd: resolve(__dirname, '..', '..'), stdio: 'pipe' },
    );
    return true;
  } catch {
    return false;
  }
}

test('colaborador abre Incubados pelo menu', async ({ page }) => {
  await entrar(page, 'colaborador');
  await page.getByRole('link', { name: 'Incubados' }).click();

  await expect(page).toHaveURL(/\/incubados$/);
  await expect(page.getByRole('heading', { name: 'Incubados' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filtrar por situação' })).toBeVisible();
});

test('incubado e admin não entram em Incubados', async ({ page }) => {
  await entrar(page, 'incubado');
  await page.goto('/incubados');
  await expect(page).not.toHaveURL(/\/incubados$/);

  await entrar(page, 'admin');
  await page.goto('/incubados');
  await expect(page).toHaveURL(/\/dashboard\/admin$/);
});

test('colaborador troca a situação de um incubado e abre o plano dele', async ({
  page,
  request,
}) => {
  const incubado = await criarConta(request, 'incubado');
  test.skip(!definirSituacao(incubado.email, 'ativo'), 'sem Docker para preencher a situação');

  await entrar(page, 'colaborador');
  await page.goto('/incubados');
  await page.getByPlaceholder('Buscar por empresa, proponente ou e-mail').fill(incubado.email);
  await page.getByRole('button', { name: 'Filtrar' }).click();

  const linha = page.locator('.tabela tbody tr', { hasText: incubado.email });
  await expect(linha.locator('.selo--ok')).toHaveText('Ativo');

  await linha.getByRole('button', { name: `Alterar a situação de ${incubado.email}` }).click();
  const modal = page.getByRole('dialog', { name: 'Alterar situação' });
  await expect(modal.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  await modal.getByLabel('Concluído').check();
  await modal.getByRole('button', { name: 'Salvar' }).click();

  await expect(modal).toBeHidden();
  await expect(linha.locator('.selo--neutro')).toHaveText('Concluído');

  // Gravou de verdade: o painel da API devolve a situação nova.
  const login = await request.post(`${API}/auth/jwt/login`, {
    form: { username: CONTAS.colaborador.email, password: CONTAS.colaborador.senha },
  });
  const { access_token } = (await login.json()) as { access_token: string };
  const painel = (await (
    await request.get(`${API}/usuarios`, { headers: { Authorization: `Bearer ${access_token}` } })
  ).json()) as { email: string; situacao: string }[];
  expect(painel.find((i) => i.email === incubado.email)?.situacao).toBe('concluido');

  // O plano abre em leitura, sem nota a dar, e o Voltar leva de volta a Incubados.
  await linha.getByRole('link', { name: `Ver o plano de ${incubado.email}` }).click();
  await expect(page).toHaveURL(new RegExp(`/incubados/${incubado.email.replace(/\./g, '\\.')}$`));
  await expect(page.getByRole('heading', { name: 'Plano de negócios' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Salvar avaliação/ })).toHaveCount(0);
  await page.getByRole('link', { name: '← Incubados' }).click();
  await expect(page).toHaveURL(/\/incubados$/);
});
