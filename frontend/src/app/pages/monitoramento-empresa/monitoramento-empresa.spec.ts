import { ETAPAS_MONITORAMENTO } from './etapas';
import type { MockInstance } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MonitoramentoEmpresa } from './monitoramento-empresa';

const ADMIN = {
  id: 'adm',
  email: 'admin@teccampos.com',
  nome_completo: 'Ana Souza',
  is_active: true,
  is_superuser: false,
  is_verified: true,
  is_incubado: false,
  is_admin: true,
  is_consultor: false,
  is_colaborador: false,
};

const PLANO = {
  id: 7,
  usuario_email: 'dona@acme.com',
  status_questionario: 'aprovado',
  json_questionario: { '1': { nome_negocio: 'Acme', nome_proponente: 'Dona Acme' } },
};

describe('MonitoramentoEmpresa', () => {
  let fixture: ComponentFixture<MonitoramentoEmpresa>;
  let backend: HttpTestingController;
  let navegou: MockInstance;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('bearerToken', 'token-jwt');
    await TestBed.configureTestingModule({
      imports: [MonitoramentoEmpresa],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MonitoramentoEmpresa);
    fixture.componentRef.setInput('email', 'dona@acme.com');
    backend = TestBed.inject(HttpTestingController);
    navegou = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function carregar(
    planos: unknown[] = [PLANO],
    equipe: unknown[] = [],
    documentos: unknown[] = [],
  ): void {
    backend.match('/api/users/me').forEach((r) => r.flush(ADMIN));
    backend.match('/api/users/me').forEach((r) => r.flush(ADMIN));
    // Só o plano da empresa: a lista de planos não é pedida.
    backend.expectNone('/api/questionario/todos');
    const plano = planos[0] as typeof PLANO | undefined;
    backend
      .expectOne('/api/usuarios/dona%40acme.com/plano')
      .flush(
        plano
          ? { ...plano, json_questionario: { ...plano.json_questionario, '4': { equipe } } }
          : { ...PLANO, status_questionario: 'pendente' },
      );
    backend.expectOne('/api/monitoramento/todos').flush(documentos);
    fixture.detectChanges();
  }

  const registros = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      numero: i + 1,
      respostas: {},
      enviado_em: '2026-06-01T00:00:00Z',
      enviado_por: 'x@x.com',
    }));

  function titulo(): string {
    return el().querySelector('#mon-titulo')?.textContent?.trim() ?? '';
  }

  function digitar(id: string, valor: string): void {
    const campo = el().querySelector<HTMLInputElement | HTMLSelectElement>(`#mon-${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input'));
  }

  function marcar(nome: string, opcao: string): void {
    el().querySelector<HTMLInputElement>(`input[name=mon-${nome}][value="${opcao}"]`)!.click();
  }

  function proximo(): void {
    const botao = Array.from(el().querySelectorAll<HTMLButtonElement>('.quest-acoes button')).find(
      (b) => b.textContent?.includes('Próximo'),
    )!;
    botao.click();
    fixture.detectChanges();
  }

  it('abre na identificação com os dados da empresa travados e o avaliador preenchido', () => {
    carregar();

    expect(titulo()).toBe('Identificação');
    expect(el().querySelectorAll('.quest-passo').length).toBe(7);
    const conhecidos = el().querySelector('.mon-conhecidos')?.textContent ?? '';
    expect(conhecidos).toContain('Acme');
    expect(conhecidos).toContain('Dona Acme');
    expect(conhecidos).toContain('1º de 6');
    expect(el().querySelector('#mon-startup')).toBeNull();
    expect(el().querySelector('#mon-numero_monitoramento')).toBeNull();
    expect(el().querySelector<HTMLInputElement>('#mon-avaliador')?.value).toBe('Ana Souza');
  });

  it('empresa sem plano aprovado não abre o formulário', () => {
    carregar([]);

    expect(el().querySelector('[role=alert]')?.textContent).toContain('não tem plano aprovado');
    expect(el().querySelector('.quest-trilha')).toBeNull();
  });

  it('o estado carrega os municípios do IBGE, e só então avança', () => {
    carregar();
    proximo();
    expect(titulo()).toBe('Identificação');

    digitar('municipio_uf', 'RJ');
    backend
      .expectOne((r) => r.url.includes('/estados/RJ/municipios'))
      .flush([{ id: 1, nome: 'Macaé' }]);
    fixture.detectChanges();
    digitar('municipio', 'Macaé');
    digitar('forma_ingresso', 'Startup Campos');
    fixture.detectChanges();
    proximo();

    expect(titulo()).toBe('Eixo Empreendedor');
  });

  it('o CEP preenche estado e município pela ViaCEP', () => {
    carregar();
    const cep = el().querySelector<HTMLInputElement>('#mon-cep')!;
    cep.value = '28013-602';
    cep.dispatchEvent(new Event('input'));
    cep.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    backend
      .expectOne('https://viacep.com.br/ws/28013602/json/')
      .flush({ localidade: 'Campos dos Goytacazes', uf: 'RJ' });
    backend
      .expectOne((r) => r.url.includes('/estados/RJ/municipios'))
      .flush([{ id: 1, nome: 'Campos dos Goytacazes' }]);
    fixture.detectChanges();

    expect(el().querySelector<HTMLSelectElement>('#mon-municipio_uf')?.value).toBe('RJ');
    expect(el().querySelector<HTMLSelectElement>('#mon-municipio')?.value).toBe(
      'Campos dos Goytacazes',
    );
  });

  it('a forma de ingresso aceita texto fora da lista', () => {
    carregar();
    digitar('forma_ingresso', 'Indicação de parceiro');
    fixture.detectChanges();

    expect(el().querySelector<HTMLInputElement>('#mon-forma_ingresso')!.value).toBe(
      'Indicação de parceiro',
    );
  });

  it('o valor em R$ só abre no Sim, ao lado das opções', () => {
    carregar();
    (fixture.componentInstance as unknown as { irPara(n: number): void }).irPara(4);
    fixture.detectChanges();
    expect(el().querySelector('#mon-lucro_valor')).toBeNull();

    marcar('lucro', 'Sim');
    fixture.detectChanges();
    expect(el().querySelector('.mon-inline #mon-lucro_valor')).not.toBeNull();

    marcar('lucro', 'Não');
    fixture.detectChanges();
    expect(el().querySelector('#mon-lucro_valor')).toBeNull();
  });

  it('o que a tela preenche sozinha não conta como alteração; a resposta da pessoa conta', () => {
    carregar();
    const c = fixture.componentInstance;
    expect(c.temAlteracoes()).toBe(false);
    expect(localStorage.getItem('monitoramento-rascunho:dona@acme.com')).toBeNull();
    digitar('avaliador', 'Bia');
    expect(c.temAlteracoes()).toBe(true);
  });

  it('guarda o rascunho no navegador e oferece continuar ao reabrir', () => {
    localStorage.setItem(
      'monitoramento-rascunho:dona@acme.com',
      JSON.stringify({
        numero: 1,
        etapa: 3,
        respostas: { avaliador: 'Bia', processos: 'Integral' },
        salvo_em: '2026-12-12T10:00:00Z',
      }),
    );
    carregar();
    expect(el().querySelector('.mon-rascunho')?.textContent).toContain('etapa 3');
    const continuar = [...el().querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Continuar de onde parei'),
    )!;
    continuar.click();
    fixture.detectChanges();
    expect(titulo()).toBe('Eixo Gestão');
    expect(el().querySelector('.mon-rascunho')).toBeNull();
    const c = fixture.componentInstance as unknown as { respostas: () => Record<string, string> };
    expect(c.respostas()['avaliador']).toBe('Bia');
    expect(c.respostas()['processos']).toBe('Integral');
  });

  it('rascunho de um número que já foi enviado é apagado, sem oferta', () => {
    localStorage.setItem(
      'monitoramento-rascunho:dona@acme.com',
      JSON.stringify({ numero: 1, etapa: 2, respostas: {}, salvo_em: '2026-12-12T10:00:00Z' }),
    );
    carregar(
      [PLANO],
      [],
      [
        {
          id: 1,
          status_monitoramento: 'iniciado',
          json_monitoramento: { empresas: { 'dona@acme.com': registros(1) } },
        },
      ],
    );
    expect(el().querySelector('.mon-rascunho')).toBeNull();
    expect(localStorage.getItem('monitoramento-rascunho:dona@acme.com')).toBeNull();
  });

  it('a etapa vem em blocos com subtítulo e não pergunta mais equipe nem titulação', () => {
    carregar([PLANO], [{ formacao_academica: 'Administração' }]);
    const c = fixture.componentInstance as unknown as {
      respostas: () => Record<string, string>;
      numero: { set: (n: number) => void };
    };
    c.numero.set(2);
    fixture.detectChanges();
    const blocos = [...el().querySelectorAll('.mon-secao')].map((h) => h.textContent?.trim());
    expect(blocos).toEqual(['Equipe', 'P&D e treinamento', 'Avaliação do eixo']);
    expect(el().querySelector('#mon-equipe_total')).toBeNull();
    // Toda resposta pré-preenchida tem de cair num campo que existe.
    const nomes = ETAPAS_MONITORAMENTO.flatMap((e) => e.campos.map((x) => x.nome));
    for (const chave of Object.keys(c.respostas())) {
      expect(nomes).toContain(chave);
    }
  });

  it('o avaliador vem do nome completo da conta, e o número segue os já enviados', () => {
    carregar(
      [PLANO],
      [],
      [
        {
          id: 1,
          status_monitoramento: 'iniciado',
          json_monitoramento: { empresas: { 'dona@acme.com': registros(2) } },
        },
      ],
    );
    const c = fixture.componentInstance as unknown as {
      respostas: () => Record<string, string>;
    };
    expect(c.respostas()['avaliador']).toBe('Ana Souza');
    expect(el().textContent).toContain('3º de 6');
  });

  it('empresa com os seis monitoramentos não abre o formulário', () => {
    carregar(
      [PLANO],
      [],
      [
        {
          id: 1,
          status_monitoramento: 'iniciado',
          json_monitoramento: { empresas: { 'dona@acme.com': registros(6) } },
        },
      ],
    );
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('seis monitoramentos');
  });

  it('enviar com etapa incompleta não grava', () => {
    carregar();
    (fixture.componentInstance as unknown as { enviar(): void }).enviar();
    backend.expectNone('/api/monitoramento');
  });

  it('sem sessão válida, limpa o token e vai para o login', () => {
    backend.expectOne('/api/users/me').flush(null, { status: 500, statusText: 'Erro' });
    backend.match(() => true);

    expect(localStorage.getItem('bearerToken')).toBeNull();
    expect(navegou).toHaveBeenCalledWith(['/login']);
  });
});
