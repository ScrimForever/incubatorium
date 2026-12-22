import { APIRequestContext, Page, expect, test } from '@playwright/test';

import { entrar, entrarComo } from './contas';
import {
  API,
  SENHA,
  apagarConta,
  criarConta,
  gravarPlano,
  plano,
  planoCompleto,
  tokenAdmin,
} from './massa';

/**
 * O monitoramento de ponta a ponta, com empresa própria (incubado `pw.*` com plano
 * aprovado) para não depender da massa demo: respostas "Sim" com valores, CEP pela
 * ViaCEP, papéis barrados, erro no envio, dois admins e o limite de seis.
 * Os documentos de monitoramento tocados voltam ao que eram no fim.
 */

interface Registro {
  numero: number;
  enviado_por: string;
  respostas: Record<string, unknown>;
}
interface Documento {
  id: number;
  status_monitoramento: string;
  json_monitoramento: { empresas?: Record<string, Registro[]> } | null;
}

test.describe.configure({ mode: 'serial' });

let empresa: { email: string; id: string };
let admin2: { email: string; id: string };
let original: Documento['json_monitoramento'] = null;
let statusOriginal = 'iniciado';
let tinhaDocumento = false;

async function cabecalho(request: APIRequestContext, email: string) {
  const login = await request.post(`${API}/auth/jwt/login`, {
    form: { username: email, password: SENHA },
  });
  const { access_token } = (await login.json()) as { access_token: string };
  return { Authorization: `Bearer ${access_token}` };
}

async function registrosDa(request: APIRequestContext): Promise<Registro[]> {
  const headers = await tokenAdmin(request);
  const todos = (await (
    await request.get(`${API}/monitoramento/todos`, { headers })
  ).json()) as Documento[];
  return todos
    .flatMap((d) => d.json_monitoramento?.empresas?.[empresa.email] ?? [])
    .sort((a, b) => a.numero - b.numero);
}

test.beforeAll(async ({ request }) => {
  empresa = await criarConta(request, 'incubado');
  const { id } = await plano(request, empresa.email);
  const json = planoCompleto('Empresa Monitorada PW');
  (json['1'] as Record<string, unknown>)['forma_ingresso'] = 'Startup Campos';
  await gravarPlano(request, id, 'aprovado', json);
  const headers = await tokenAdmin(request);
  const meu = await request.get(`${API}/monitoramento`, { headers });
  tinhaDocumento = meu.ok();
  const doc = tinhaDocumento ? ((await meu.json()) as Documento) : null;
  original = doc?.json_monitoramento ?? null;
  statusOriginal = doc?.status_monitoramento ?? 'iniciado';
});

test.afterAll(async ({ request }) => {
  const headers = await tokenAdmin(request);
  if (tinhaDocumento) {
    await request.put(`${API}/monitoramento`, {
      headers,
      data: { status_monitoramento: statusOriginal, json_monitoramento: original ?? {} },
    });
  } else {
    // O documento nasceu no teste: o backend não apaga, então fica vazio.
    await request.put(`${API}/monitoramento`, {
      headers,
      data: { status_monitoramento: 'iniciado', json_monitoramento: {} },
    });
  }
  if (admin2) {
    const h2 = await cabecalho(request, admin2.email);
    await request.put(`${API}/monitoramento`, {
      headers: h2,
      data: { status_monitoramento: 'iniciado', json_monitoramento: {} },
    });
    await apagarConta(request, admin2.id);
  }
  await apagarConta(request, empresa?.id);
});

/**
 * Responde a etapa aberta. `sim`: "Sim" (ou a 1ª opção) em toda escolha, abre o que
 * depende dele e preenche com valor; senão "Não". Nota 4 nos eixos.
 */
async function responderEtapa(page: Page, sim: boolean): Promise<void> {
  const cartao = page.locator('.mon-cartao');
  const nomes = new Set(
    await cartao
      .locator('input[type=radio]')
      .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).name)),
  );
  for (const nome of nomes) {
    const grupo = cartao.locator(`input[type=radio][name="${nome}"]`);
    const preferida = grupo.and(page.locator(`[value="${sim ? 'Sim' : 'Não'}"]`));
    await ((await preferida.count()) ? preferida : grupo.first()).check();
  }
  for (const caixa of await cartao.locator('input[type=checkbox]').all()) {
    if ((await caixa.locator('xpath=..').textContent())?.includes('Patente')) await caixa.check();
  }
  for (const grupo of await cartao.locator('.mon-valores').all()) {
    await grupo.getByRole('button', { name: '4', exact: true }).click();
  }
  for (const campo of await cartao.locator('input[type=text]:visible, textarea:visible').all()) {
    const id = await campo.getAttribute('id');
    if (id === 'mon-cep' || id === 'mon-forma_ingresso' || (await campo.inputValue())) continue;
    await campo.fill(id === 'mon-avaliador' ? 'Avaliador PW' : '1500');
  }
  for (const lista of await cartao.locator('select').all()) {
    if (!(await lista.inputValue())) await lista.selectOption({ index: 1 });
  }
}

/** Da etapa 1 já preenchida até a confirmação aberta. */
async function preencherTudo(page: Page, sim: boolean): Promise<void> {
  for (let etapa = 1; etapa <= 7; etapa++) {
    await responderEtapa(page, sim);
    const botao = etapa === 7 ? 'Enviar monitoramento' : 'Próximo';
    await page.getByRole('button', { name: botao }).click();
    if (etapa < 7) await expect(page.locator('#mon-titulo')).not.toHaveText(/Identificação/);
  }
  await expect(page.getByRole('alertdialog', { name: 'Enviar monitoramento' })).toBeVisible();
}

async function abrirFormulario(page: Page, numero: number): Promise<void> {
  await page.goto(`/monitoramento/${encodeURIComponent(empresa.email)}`);
  await expect(page.getByText(`${numero}º de 6`)).toBeVisible();
}

async function confirmar(page: Page): Promise<{ status: number; metodo: string }> {
  const gravou = page.waitForResponse(
    (r) => /\/api\/monitoramento$/.test(r.url()) && ['PUT', 'POST'].includes(r.request().method()),
  );
  await page
    .getByRole('alertdialog', { name: 'Enviar monitoramento' })
    .getByRole('button', { name: 'Enviar monitoramento' })
    .click();
  const resposta = await gravou;
  await expect(page).toHaveURL(/\/monitoramento$/);
  return { status: resposta.status(), metodo: resposta.request().method() };
}

test('respostas "Sim" com valores e município pelo CEP chegam à API', async ({ page, request }) => {
  await entrar(page, 'admin');
  await abrirFormulario(page, 1);
  // CEP da Praça da Sé: a ViaCEP devolve SP / São Paulo e a lista do IBGE o escolhe.
  await page.locator('#mon-cep').fill('01001000');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByLabel('Estado')).toHaveValue('SP');
  await expect(page.getByLabel('Município', { exact: true })).toHaveValue('São Paulo');

  await preencherTudo(page, true);
  expect((await confirmar(page)).status).toBe(200);

  const [r] = await registrosDa(request);
  expect(r.numero).toBe(1);
  const resp = r.respostas;
  expect(resp['municipio_uf']).toBe('SP');
  expect(resp['municipio']).toBe('São Paulo');
  expect(resp['startup']).toBe('Empresa Monitorada PW');
  // O que só abre no "Sim" foi enviado. A máscara de R$ entra pelos centavos: 1500 → R$ 15,00.
  expect(resp['investiu_pd']).toBe('Sim');
  expect(resp['treinamentos']).toBe('1500');
  expect(resp['investiu_pd_valor']).toBe('R$ 15,00');
  expect(resp['lucro_valor']).toBe('R$ 15,00');
  expect(resp['notas_fiscais_quantidade']).toBe('1500');
  expect(resp['pi']).toBe('Sim');
  expect(resp['pi_tipos']).toEqual(['Patente']);
  expect(resp['vendas_numero']).toBe('1500');
  expect(resp['nota_capital']).toBe('4');
});

test('município do plano (14/12/2026) chega pré-preenchido, sem precisar do CEP', async ({
  page,
  request,
}) => {
  const outra = await criarConta(request, 'incubado');
  try {
    const { id } = await plano(request, outra.email);
    const json = planoCompleto('Empresa Com Município PW');
    (json['1'] as Record<string, unknown>)['municipio_uf'] = 'RJ';
    (json['1'] as Record<string, unknown>)['municipio'] = 'Macaé';
    await gravarPlano(request, id, 'aprovado', json);

    await entrar(page, 'admin');
    await page.goto(`/monitoramento/${encodeURIComponent(outra.email)}`);
    await expect(page.getByLabel('Estado')).toHaveValue('RJ');
    await expect(page.getByLabel('Município', { exact: true })).toHaveValue('Macaé');
    await expect(page.locator('#mon-cep')).toHaveValue('');
  } finally {
    await apagarConta(request, outra.id);
  }
});

test('cada selo enviado abre o registro como foi gravado, só para leitura', async ({ page }) => {
  await entrar(page, 'admin');
  await page.goto('/monitoramento');
  await page.getByPlaceholder(/Buscar/).fill('Empresa Monitorada PW');
  const linha = page.locator('.tabela tbody tr', { hasText: 'Empresa Monitorada PW' });
  // O nome da empresa não é mais link; só o "Registrar" abre o formulário novo.
  await expect(linha.locator('a.tabela-titulo')).toHaveCount(0);
  await linha.getByRole('link', { name: /^Ver o 1º monitoramento/ }).click();

  await expect(page).toHaveURL(/\/monitoramento\/.+\/1$/);
  await expect(page.getByText(/1º monitoramento, enviado em .* Somente leitura\./)).toBeVisible();
  await expect(page.getByLabel('Município', { exact: true })).toHaveValue('São Paulo');
  await expect(page.getByLabel('Município', { exact: true })).toBeDisabled();
  await expect(page.locator('#mon-avaliador')).toBeDisabled();
  await expect(page.locator('#mon-cep')).toHaveCount(0);
  if (process.env['PRINTS']) {
    await page.screenshot({
      path: 'docs/prints-monitoramento/computador-10-leitura.png',
      fullPage: true,
    });
    await page.goto('/monitoramento');
    await page.getByPlaceholder(/Buscar/).fill('Empresa Monitorada PW');
    await expect(
      page.locator('.tabela tbody tr', { hasText: 'Empresa Monitorada PW' }),
    ).toBeVisible();
    await page.screenshot({ path: 'docs/prints-monitoramento/computador-11-tabela-selos.png' });
    await page.goBack();
  }
  // Trilha toda aberta: vai direto à etapa 5 e vê o que foi marcado.
  await page.getByRole('button', { name: 'Etapa 5: Eixo Tecnologia' }).click();
  await expect(page.locator('input[name="mon-pi"][value="Sim"]')).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Patente' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Patente' })).toBeDisabled();
  await page.getByRole('button', { name: 'Etapa 7: Nível de maturidade da empresa' }).click();
  await expect(page.getByRole('button', { name: 'Enviar monitoramento' })).toHaveCount(0);
  // Nada a perder: sair não pergunta.
  page.once('dialog', () => {
    throw new Error('não devia perguntar ao sair da leitura');
  });
  await page.getByRole('link', { name: '← Monitoramentos' }).first().click();
  await expect(page).toHaveURL(/\/monitoramento$/);
});

test('erro da API no envio: a mensagem aparece e nada do preenchido se perde', async ({ page }) => {
  await entrar(page, 'admin');
  await abrirFormulario(page, 2);
  await page.getByLabel('Estado').selectOption('RJ');
  await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
  // Só a gravação falha; as leituras seguem para a API real.
  await page.route('**/api/monitoramento', (rota) =>
    ['PUT', 'POST'].includes(rota.request().method())
      ? rota.fulfill({ status: 500, json: { detail: 'Falha simulada' } })
      : rota.continue(),
  );
  await preencherTudo(page, false);
  await page
    .getByRole('alertdialog', { name: 'Enviar monitoramento' })
    .getByRole('button', { name: 'Enviar monitoramento' })
    .click();

  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.locator('.error-message[role=alert]')).toBeVisible();
  await expect(page).toHaveURL(/\/monitoramento\/.+/);
  await expect(page.locator('#mon-titulo')).toHaveText('Nível de maturidade da empresa');
  await expect(page.locator('.mon-cartao input[type=radio]:checked')).toHaveCount(1);
  await page.unroute('**/api/monitoramento');
});

test('consultor e colaborador não entram no monitoramento', async ({ page }) => {
  for (const papel of ['consultor', 'colaborador'] as const) {
    await entrar(page, papel);
    await expect(page.getByRole('link', { name: 'Monitoramento' })).toHaveCount(0);
    await page.goto('/monitoramento');
    await expect(page).not.toHaveURL(/\/monitoramento$/);
    await page.goto(`/monitoramento/${encodeURIComponent(empresa.email)}`);
    await expect(page).not.toHaveURL(/\/monitoramento\//);
  }
});

test('dois admins somam a contagem e o 6º fecha a empresa', async ({ page, request }) => {
  // Segundo admin real, com documento próprio criado pelo envio dele.
  admin2 = await criarConta(request, 'admin');
  await entrarComo(page, admin2.email, SENHA);
  await abrirFormulario(page, 2);
  await page.getByLabel('Estado').selectOption('RJ');
  await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
  await preencherTudo(page, false);
  // Admin 2 ainda não tem documento: o envio cria (POST).
  expect(await confirmar(page)).toEqual({ status: 200, metodo: 'POST' });

  let regs = await registrosDa(request);
  expect(regs.map((r) => r.numero)).toEqual([1, 2]);
  expect(regs[1].enviado_por).toBe(admin2.email);
  expect(regs[0].enviado_por).not.toBe(admin2.email);

  // 3º a 5º gravados direto no documento do admin 1, como se fossem visitas antigas.
  const headers = await tokenAdmin(request);
  const meu = (await (await request.get(`${API}/monitoramento`, { headers })).json()) as Documento;
  const empresas = { ...(meu.json_monitoramento?.empresas ?? {}) };
  empresas[empresa.email] = [
    ...(empresas[empresa.email] ?? []),
    ...[3, 4, 5].map((n) => ({
      numero: n,
      respostas: { municipio: 'Macaé' },
      enviado_em: `2026-0${n}-01T12:00:00Z`,
      enviado_por: 'admin.status@teccampos.com',
    })),
  ];
  const put = await request.put(`${API}/monitoramento`, {
    headers,
    data: {
      status_monitoramento: 'iniciado',
      json_monitoramento: { ...meu.json_monitoramento, empresas },
    },
  });
  expect(put.status()).toBe(200);

  // O 6º pela tela, com o admin 1.
  await entrar(page, 'admin');
  await abrirFormulario(page, 6);
  await page.getByLabel('Estado').selectOption('RJ');
  await page.getByLabel('Município', { exact: true }).selectOption('Macaé');
  await preencherTudo(page, false);
  // Admin 1 já tem documento: o envio atualiza (PUT).
  expect(await confirmar(page)).toEqual({ status: 200, metodo: 'PUT' });
  regs = await registrosDa(request);
  // Enviar pela tela marca o documento do admin como aprovado (antes estava iniciado).
  const depois = (await (
    await request.get(`${API}/monitoramento`, { headers })
  ).json()) as Documento;
  expect(depois.status_monitoramento).toBe('aprovado');
  expect(regs.map((r) => r.numero)).toEqual([1, 2, 3, 4, 5, 6]);

  // Completa: a tabela mostra "Concluídos" e o formulário recusa o 7º.
  await page
    .getByRole('searchbox')
    .or(page.getByPlaceholder(/Buscar/))
    .first()
    .fill('Empresa Monitorada PW');
  const linha = page.locator('.tabela tbody tr', { hasText: 'Empresa Monitorada PW' });
  await expect(linha.locator('.mon-marca--feita')).toHaveCount(6);
  await expect(linha.getByText('Concluídos')).toBeVisible();
  await page.goto(`/monitoramento/${encodeURIComponent(empresa.email)}`);
  await expect(
    page.getByText('Esta empresa já tem os seis monitoramentos do programa.'),
  ).toBeVisible();
});
