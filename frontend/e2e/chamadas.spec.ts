import { Browser, expect, test } from '@playwright/test';

import { API, SENHA } from './massa';

/**
 * Orçamento de requisições: cada tela, aberta do zero no papel certo, faz
 * EXATAMENTE estas chamadas à API — nem uma a mais, nem repetida (CLAUDE.md,
 * "Nenhuma requisição sobrando"). Chamada nova só entra mudando esta lista,
 * e o motivo dela vai no comentário da linha. Usa a massa `demo.*`
 * (`node docs/massa-demo.mjs`); sem ela, pula.
 */
const D = (c: string): string => `${c}@teccampos.com`;
const EMPRESA = D('demo.agrosense');
const ME = 'GET /users/me'; // sessão e painel — o Auth.me() guarda, sai uma vez só

const ORCAMENTO: Record<string, Record<string, string[]>> = {
  'admin.status@teccampos.com': {
    '/dashboard/admin': [ME],
    '/usuarios': [ME, 'GET /usuarios/todos'],
    '/planos-de-negocio': [
      ME,
      'GET /questionario/todos', // a lista de planos
      'GET /usuarios/todos', // esconde plano de conta apagada
    ],
    [`/planos-de-negocio/${EMPRESA}`]: [
      ME,
      `GET /usuarios/${EMPRESA}/plano`,
      'GET /usuarios/todos', // nome e telefone do dono: GET /usuarios/{email} dá 405
    ],
    '/monitoramento': [
      ME,
      'GET /questionario/todos', // empresas com plano aprovado
      'GET /usuarios/todos', // esconde plano de conta apagada
      'GET /monitoramento/todos', // contagem por empresa
    ],
    [`/monitoramento/${EMPRESA}`]: [
      ME,
      `GET /usuarios/${EMPRESA}/plano`, // aprovado? nome, CNPJ, forma de ingresso
      'GET /monitoramento/todos', // número deste monitoramento
    ],
    [`/monitoramento/${EMPRESA}/1`]: [
      ME,
      // o registro enviado traz startup, proponente e CNPJ: o plano não é pedido
      'GET /monitoramento/todos',
    ],
    '/auditoria': [ME, 'GET /auditoria/acessos?limite=20&deslocamento=0'],
    '/minha-conta': [ME],
  },
  [D('demo.consultor.ana')]: {
    '/planos-de-negocio': [ME, 'GET /questionario/todos'],
    [`/planos-de-negocio/${EMPRESA}`]: [
      ME,
      'GET /questionario/todos', // designação: só o /todos filtra
      `GET /usuarios/${EMPRESA}/plano`,
    ],
    '/consultorias': [
      ME,
      'GET /questionario/todos', // nome do negócio de cada reserva, numa chamada só
      'GET /consultorias/agenda/minha',
    ],
    '/meus-horarios': [ME, 'GET /consultorias/agenda/minha'],
    '/meus-horarios/abrir': [ME, 'GET /consultorias/agenda/minha'],
  },
  [D('demo.colaborador')]: {
    '/dashboard/colaborador': [ME],
    '/incubados': [ME, 'GET /usuarios'],
    [`/incubados/${EMPRESA}`]: [ME, `GET /usuarios/${EMPRESA}/plano`],
  },
  [EMPRESA]: {
    '/dashboard/incubado': [ME, 'GET /questionario'],
    '/meu-plano': [ME, 'GET /questionario'],
    '/agendar-consultoria': [
      ME,
      'GET /questionario', // só entra com plano aprovado
      'GET /consultorias/horarios',
      'GET /consultorias/minhas',
    ],
  },
  [D('demo.logitrack')]: { '/aguardando-aprovacao': [ME, 'GET /questionario'] },
  [D('demo.recicla')]: { '/plano-rejeitado': [ME, 'GET /questionario'] },
};

async function token(email: string): Promise<string | null> {
  const r = await fetch(`${API}/auth/jwt/login`, {
    method: 'POST',
    body: new URLSearchParams({ username: email, password: SENHA }),
  });
  return r.ok ? ((await r.json()) as { access_token: string }).access_token : null;
}

/** Abre a tela num contexto limpo e devolve as chamadas à API, em ordem alfabética. */
async function chamadasDe(browser: Browser, jwt: string, rota: string): Promise<string[]> {
  const contexto = await browser.newContext({ baseURL: 'http://localhost:3000' });
  await contexto.addInitScript((t) => localStorage.setItem('bearerToken', t), jwt);
  const page = await contexto.newPage();
  const chamadas: string[] = [];
  page.on('request', (q) => {
    const u = new URL(q.url());
    if (u.pathname.startsWith('/api/')) {
      chamadas.push(`${q.method()} ${decodeURIComponent(u.pathname.slice(4))}${u.search}`);
    }
  });
  await page.goto(rota, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await contexto.close();
  return chamadas.sort();
}

for (const [email, telas] of Object.entries(ORCAMENTO)) {
  test(`chamadas à API das telas de ${email.split('@')[0]}`, async ({ browser }) => {
    const jwt = await token(email);
    test.skip(!jwt, `${email} não existe: rode node docs/massa-demo.mjs`);
    for (const [rota, esperadas] of Object.entries(telas)) {
      expect(await chamadasDe(browser, jwt!, rota), rota).toEqual([...esperadas].sort());
    }
  });
}
