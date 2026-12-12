import { Page, expect, test } from '@playwright/test';

import { entrar } from './contas';

/**
 * Prints do formulário de monitoramento para conferência visual (computador e
 * celular). Não envia nada. Só roda com PRINTS=1:
 * `PRINTS=1 npx playwright test e2e/prints-monitoramento.spec.ts`
 */
test.skip(!process.env['PRINTS'], 'só com PRINTS=1');

const PASTA = 'docs/prints-monitoramento';

async function marcarSim(page: Page): Promise<void> {
  const cartao = page.locator('.mon-cartao');
  const nomes = new Set(
    await cartao
      .locator('input[type=radio]')
      .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).name)),
  );
  for (const nome of nomes) {
    const grupo = cartao.locator(`input[type=radio][name="${nome}"]`);
    const sim = grupo.and(page.locator('[value="Sim"]'));
    await ((await sim.count()) ? sim : grupo.first()).check();
  }
  for (const grupo of await cartao.locator('.mon-valores').all()) {
    await grupo.getByRole('button', { name: '4', exact: true }).click();
  }
  for (const campo of await cartao.locator('input[type=text]:visible, textarea:visible').all()) {
    const id = await campo.getAttribute('id');
    if (id === 'mon-cep' || (await campo.inputValue())) continue;
    await campo.fill(id === 'mon-avaliador' ? 'Avaliador' : '1500');
  }
}

for (const [nome, tamanho] of [
  ['computador', { width: 1366, height: 900 }],
  ['celular', { width: 390, height: 844 }],
] as const) {
  test(`prints no ${nome}`, async ({ page }) => {
    await page.setViewportSize(tamanho);
    await entrar(page, 'admin');
    await page.goto('/monitoramento');
    await expect(page.locator('.tabela')).toBeVisible();
    await page.screenshot({ path: `${PASTA}/${nome}-00-tabela.png`, fullPage: true });
    await page
      .getByRole('link', { name: /^Registrar/ })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();
    await page.getByLabel('Estado').selectOption('RJ');
    await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
    for (let etapa = 1; etapa <= 7; etapa++) {
      await marcarSim(page);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: `${PASTA}/${nome}-0${etapa}-etapa.png`, fullPage: true });
      if (etapa < 7) {
        await page.getByRole('button', { name: 'Próximo' }).click();
        await expect(page.locator('#mon-titulo')).toBeFocused();
      }
    }
    await page.getByRole('button', { name: 'Enviar monitoramento' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.screenshot({ path: `${PASTA}/${nome}-08-confirmacao.png` });
  });
}
