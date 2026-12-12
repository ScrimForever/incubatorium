import { Page, expect, test } from '@playwright/test';

import { entrar } from './contas';
import { API, tokenAdmin } from './massa';

interface Registro {
  numero: number;
  enviado_por: string;
  respostas: Record<string, unknown>;
}
interface Documento {
  id: number;
  json_monitoramento: { empresas?: Record<string, Registro[]> } | null;
}

test('admin abre o Monitoramento: tabela por empresa e formulário em etapas', async ({ page }) => {
  await entrar(page, 'admin');
  await page.getByRole('link', { name: 'Monitoramento' }).click();

  await expect(page).toHaveURL(/\/monitoramento$/);
  await expect(page.getByRole('heading', { name: 'Monitoramento' })).toBeVisible();
  // A tabela ou o aviso de vazio: o "Carregando" ainda nem apareceu no 1º instante.
  await expect(
    page.locator('.tabela').or(page.getByText('Nenhuma empresa com plano aprovado.')),
  ).toBeVisible();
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
  // Etapa em blocos; equipe e titulação saíram a pedido do Scrim (12/12/2026).
  await expect(page.getByRole('heading', { name: 'Avaliação do eixo' })).toBeVisible();
  await expect(page.getByText('Qual o número total de pessoas na equipe?')).toHaveCount(0);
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

/**
 * Responde o que a etapa aberta cobra: "Não" (ou a 1ª opção) nas escolhas, nota 3
 * nos eixos, a 1ª opção nas listas e "1" no que ficou em branco e obrigatório.
 */
async function responderEtapa(page: Page): Promise<void> {
  const radios = page.locator('.mon-escolha input[type=radio]');
  const nomes = new Set(
    await radios.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).name)),
  );
  for (const nome of nomes) {
    const grupo = page.locator(`.mon-escolha input[type=radio][name="${nome}"]`);
    if (await grupo.evaluateAll((els) => els.some((e) => (e as HTMLInputElement).checked)))
      continue;
    const nao = grupo.and(page.locator('[value="Não"]'));
    await ((await nao.count()) ? nao : grupo.first()).check();
  }
  for (const grupo of await page.locator('.mon-valores').all()) {
    if (!(await grupo.locator('[aria-pressed=true]').count())) {
      await grupo.getByRole('button', { name: '3', exact: true }).click();
    }
  }
  for (const lista of await page.locator('#conteudo select').all()) {
    if (!(await lista.inputValue())) await lista.selectOption({ index: 1 });
  }
}

/** Avança; se a etapa recusar, preenche o que ficou marcado como inválido e tenta de novo. */
async function avancar(page: Page, botao: string): Promise<void> {
  await responderEtapa(page);
  await page.getByRole('button', { name: botao }).click();
  const invalidos = page.locator('.mon-invalido');
  if (!(await invalidos.count())) return;
  for (const campo of await page
    .locator(
      '.mon-invalido input[type=text], .mon-invalido input:not([type]), .mon-invalido textarea',
    )
    .all()) {
    if (!(await campo.inputValue())) await campo.fill('1');
  }
  for (const caixas of await page.locator('.mon-invalido:has(input[type=checkbox])').all()) {
    await caixas.locator('input[type=checkbox]').first().check();
  }
  await page.getByRole('button', { name: botao }).click();
}

test('admin preenche as 7 etapas, envia e o registro chega à API com o próximo número', async ({
  page,
  request,
}) => {
  const headers = await tokenAdmin(request);
  // Guarda o documento do admin para devolvê-lo como estava no fim.
  const antes = await request.get(`${API}/monitoramento`, { headers });
  const original = antes.ok() ? ((await antes.json()) as Documento).json_monitoramento : null;

  await entrar(page, 'admin');
  await page.goto('/monitoramento');
  // A tabela ou o aviso de vazio: o "Carregando" ainda nem apareceu no 1º instante.
  await expect(
    page.locator('.tabela').or(page.getByText('Nenhuma empresa com plano aprovado.')),
  ).toBeVisible();
  const registrar = page.getByRole('link', { name: /^Registrar/ }).first();
  test.skip((await registrar.count()) === 0, 'nenhuma empresa com plano aprovado no banco');
  const proximo = Number((await registrar.textContent())!.match(/(\d+)º/)![1]);
  await registrar.click();
  await expect(page).toHaveURL(/\/monitoramento\/.+/);
  const email = decodeURIComponent(page.url().split('/monitoramento/')[1]);

  try {
    await expect(page.getByText(`${proximo}º de 6`)).toBeVisible();
    await page.getByLabel('Estado').selectOption('RJ');
    await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
    if (!(await page.locator('#mon-forma_ingresso').inputValue())) {
      await page.locator('#mon-forma_ingresso').fill('Startup Campos');
    }
    for (let etapa = 1; etapa < 7; etapa++) {
      const titulo = await page.locator('#mon-titulo').textContent();
      await avancar(page, 'Próximo');
      await expect(page.locator('#mon-titulo')).not.toHaveText(titulo!);
    }

    const gravou = page.waitForResponse(
      (r) =>
        /\/api\/monitoramento$/.test(r.url()) && ['PUT', 'POST'].includes(r.request().method()),
    );
    await avancar(page, 'Enviar monitoramento');
    // Confirmação antes de gravar: nada sai até o "Enviar" da modal.
    const confirmacao = page.getByRole('alertdialog', { name: 'Enviar monitoramento' });
    await expect(confirmacao).toContainText(`${proximo}º monitoramento`);
    await confirmacao.getByRole('button', { name: 'Enviar monitoramento' }).click();
    expect((await gravou).status()).toBe(200);
    await expect(page).toHaveURL(/\/monitoramento$/);
    await expect(page.getByText(`${proximo}º monitoramento registrado.`)).toBeVisible();

    // Confere na API: o registro está no documento do admin, com o número certo.
    const todos = (await (
      await request.get(`${API}/monitoramento/todos`, { headers })
    ).json()) as Documento[];
    const registros = todos.flatMap((d) => d.json_monitoramento?.empresas?.[email] ?? []);
    const ultimo = registros.at(-1)!;
    expect(ultimo.numero).toBe(proximo);
    expect(ultimo.enviado_por).toBe('admin.status@teccampos.com');
    expect(ultimo.respostas['municipio']).toBe('Macaé');

    const linha = page.locator('.tabela tbody tr', { hasText: email });
    await expect(linha.locator('.mon-marca--feita')).toHaveCount(proximo);
  } finally {
    // Devolve o documento do admin como estava (o backend não apaga monitoramento).
    const agora = await request.get(`${API}/monitoramento`, { headers });
    if (agora.ok()) {
      await request.put(`${API}/monitoramento`, {
        headers,
        data: { status_monitoramento: 'iniciado', json_monitoramento: original ?? {} },
      });
    }
  }
});

test('rascunho fica no navegador, volta ao reabrir, e sair pergunta antes', async ({ page }) => {
  await entrar(page, 'admin');
  await page.goto('/monitoramento');
  await expect(
    page.locator('.tabela').or(page.getByText('Nenhuma empresa com plano aprovado.')),
  ).toBeVisible();
  const registrar = page.getByRole('link', { name: /^Registrar/ }).first();
  test.skip((await registrar.count()) === 0, 'nenhuma empresa com plano aprovado no banco');
  await registrar.click();
  await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();

  // Etapa incompleta: a tela leva até a primeira pergunta que falta.
  await page.locator('#mon-avaliador').fill('');
  await page.getByRole('button', { name: 'Próximo' }).click();
  await expect(page.locator('#mon-avaliador')).toBeFocused();

  await page.locator('#mon-avaliador').fill('Avaliadora Rascunho');
  await page.getByLabel('Estado').selectOption('RJ');
  await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
  if (!(await page.locator('#mon-forma_ingresso').inputValue())) {
    await page.locator('#mon-forma_ingresso').fill('Startup Campos');
  }
  await page.getByRole('button', { name: 'Próximo' }).click();
  // Etapa nova: o título recebe o foco (e a tela sobe até ele).
  await expect(page.locator('#mon-titulo')).toHaveText('Eixo Empreendedor');
  await expect(page.locator('#mon-titulo')).toBeFocused();

  await page.reload();
  await expect(page.locator('.mon-rascunho')).toContainText('etapa 2');
  await page.getByRole('button', { name: 'Continuar de onde parei' }).click();
  await expect(page.locator('#mon-titulo')).toHaveText('Eixo Empreendedor');
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.locator('#mon-avaliador')).toHaveValue('Avaliadora Rascunho');
  await expect(page.getByLabel('Município', { exact: true })).toHaveValue('Macaé');

  // Sair com respostas não enviadas: "Cancelar" fica, "OK" sai.
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('link', { name: '← Monitoramentos' }).click();
  await expect(page).toHaveURL(/\/monitoramento\/.+/);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('link', { name: '← Monitoramentos' }).click();
  await expect(page).toHaveURL(/\/monitoramento$/);
});
