import { expect, Page, test } from '@playwright/test';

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
 * Nome completo e telefone, do cadastro público até a etapa 1 do plano e as
 * visões em leitura. Prints em docs/e2e-prints/cadastro/ (fora do git).
 */
const DIR = 'docs/e2e-prints/cadastro';
const print = (page: Page, nome: string) =>
  page.screenshot({ path: `${DIR}/${nome}.png`, fullPage: true });

test('cadastro público: nome completo e telefone chegam à API e travam na etapa 1', async ({
  page,
  request,
}) => {
  const email = `pw.cadastro.${Date.now()}@teccampos.com`;
  let corpo: Record<string, string> = {};
  let id = '';

  // O `/auth/register` real dispara o e-mail de ativação. A tela é exercida de
  // verdade e o corpo que ela manda cria a conta pelo `POST /usuarios`, que já
  // nasce ativa e não envia nada.
  await page.route('**/api/auth/register', async (rota) => {
    corpo = rota.request().postDataJSON() as Record<string, string>;
    const criada = await request.post(`${API}/usuarios`, {
      headers: await tokenAdmin(request),
      data: { ...corpo, is_incubado: true },
    });
    const conta = (await criada.json()) as { id: string };
    id = conta.id;
    await rota.fulfill({ status: 201, json: { ...conta, is_active: false } });
  });

  try {
    await page.goto('/registro');
    await page.getByLabel('Nome completo').fill('Paula Cadastro PW');
    await page.getByLabel('Telefone').fill('22988887777');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByLabel('Repetir senha').fill(SENHA);
    await print(page, '1-cadastro-preenchido');
    await page.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(page.getByRole('heading', { name: 'Ative sua conta' })).toBeVisible();
    expect(corpo).toEqual({
      email,
      password: SENHA,
      nome: 'Paula',
      sobrenome: 'Cadastro PW',
      telefone: '(22) 98888-7777',
    });

    await entrarComo(page, email, SENHA);
    await expect(page).toHaveURL(/\/questionario$/);
    await expect(page.locator('#conta-nome')).toBeDisabled();
    await expect(page.locator('#conta-nome')).toHaveValue('Paula Cadastro PW');
    await expect(page.locator('#conta-telefone')).toBeDisabled();
    await expect(page.locator('#conta-telefone')).toHaveValue('(22) 98888-7777');
    await expect(page.getByPlaceholder('Insira o nome do proponente')).toBeHidden();

    await page.getByPlaceholder('Insira o nome do negócio').fill('Negócio do Cadastro');
    await page.locator('#setor_atuacao').fill('Serviços');
    await page.locator('#forma_ingresso').fill('Startup');
    await page.getByRole('option', { name: 'Startup Campos' }).click();
    const salvou = page.waitForResponse(
      (r) => r.url().endsWith('/api/questionario') && r.request().method() === 'PUT',
    );
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    expect((await salvou).status()).toBe(200);
    await print(page, '2-etapa-1-travada');

    // O plano guarda a cópia: é o que quem avalia consegue ler.
    const etapa1 = (await plano(request, email)).json_questionario['1'] as Record<string, string>;
    expect(etapa1['nome_proponente']).toBe('Paula Cadastro PW');
    expect(etapa1['telefone']).toBe('(22) 98888-7777');
  } finally {
    await apagarConta(request, id);
  }
});

test('plano aprovado: dono, impressão e colaborador mostram o telefone', async ({
  page,
  request,
}) => {
  const conta = await criarConta(request, 'incubado');
  try {
    const json = planoCompleto('Aprovado com Telefone PW');
    json['1'] = { ...(json['1'] as Record<string, unknown>), telefone: '(22) 99999-0000' };
    await gravarPlano(request, (await plano(request, conta.email)).id, 'aprovado', json);

    // Dono, em leitura: os dados travados vêm da conta.
    await entrarComo(page, conta.email, SENHA);
    await page.goto('/meu-plano');
    await expect(page.locator('#conta-nome')).toHaveValue('Incubado PW');
    await expect(page.locator('#conta-telefone')).toHaveValue('(22) 99999-0000');
    await print(page, '3-meu-plano-aprovado');

    // Impressão do navegador: a folha é lida no instante em que o diálogo abriria.
    await page.evaluate(() => {
      window.print = () => {
        document.body.dataset['folha'] = document.querySelector('.impressao')?.textContent ?? '';
      };
    });
    await page.getByRole('button', { name: 'Imprimir' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-folha', /Telefone/);
    await expect(page.locator('body')).toHaveAttribute('data-folha', /\(22\) 99999-0000/);

    // Minha conta mostra os mesmos dados, só para leitura. (Com o plano ainda em
    // preenchimento o incubado não chega aqui: a tela dele é o questionário.)
    await page.goto('/minha-conta');
    await expect(page.locator('#conta-nome-completo')).toHaveValue('Incubado PW');
    await expect(page.locator('#conta-nome-completo')).toBeDisabled();
    await expect(page.locator('#conta-telefone')).toHaveValue('(22) 99999-0000');
    await print(page, '5-minha-conta');

    // Colaborador lê o plano alheio: o telefone vem da cópia gravada na etapa 1.
    await entrar(page, 'colaborador');
    await page.goto(`/incubados/${conta.email}`);
    await expect(page.locator('#telefone')).toHaveValue('(22) 99999-0000');
    await expect(page.locator('#nome_proponente')).toHaveValue('Proponente PW');
    await print(page, '6-colaborador-le-o-plano');
  } finally {
    await apagarConta(request, conta.id);
  }
});
