import { ETAPAS_MONITORAMENTO, equipeDoPlano, somaDaEquipe } from './etapas';
import type { MockInstance } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MonitoramentoEmpresa } from './monitoramento-empresa';

const ADMIN = {
  id: 'adm',
  email: 'admin@teccampos.com',
  nome: 'Ana',
  sobrenome: 'Souza',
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

  function carregar(planos: unknown[] = [PLANO], equipe: unknown[] = []): void {
    backend.match('/api/users/me').forEach((r) => r.flush(ADMIN));
    backend.match('/api/users/me').forEach((r) => r.flush(ADMIN));
    backend.expectOne('/api/questionario/todos').flush(planos);
    backend
      .match((r) => r.url.endsWith('/plano'))
      .forEach((r) => r.flush({ ...PLANO, json_questionario: { '4': { equipe } } }));
    fixture.detectChanges();
  }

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

  it('equipe e titulação vêm preenchidas pela etapa 4 do plano, e podem ser trocadas', () => {
    carregar(
      [PLANO],
      [
        { formacao_academica: 'Administração' },
        { formacao_academica: 'Mestrado em Economia' },
        { formacao_academica: '' },
      ],
    );
    const c = fixture.componentInstance as unknown as {
      respostas: () => Record<string, string>;
    };
    expect(c.respostas()['equipe_total']).toBe('3');
    expect(c.respostas()['titulacao_graduados']).toBe('1');
    expect(c.respostas()['titulacao_mestres']).toBe('1');
    expect(c.respostas()['titulacao_ensino_medio']).toBe('1');
    expect(c.respostas()['titulacao_doutores']).toBe('0');
    // Toda resposta pré-preenchida tem de cair num campo que existe: foi o que
    // deixou a titulação em "Selecione" com o nome errado das chaves.
    const nomes = ETAPAS_MONITORAMENTO.flatMap((e) => e.campos.map((x) => x.nome));
    for (const chave of Object.keys(c.respostas())) {
      expect(nomes).toContain(chave);
    }
  });

  it('sem sessão válida, limpa o token e vai para o login', () => {
    backend.expectOne('/api/users/me').flush(null, { status: 500, statusText: 'Erro' });
    backend.match('/api/questionario/todos');

    expect(localStorage.getItem('bearerToken')).toBeNull();
    expect(navegou).toHaveBeenCalledWith(['/login']);
  });
});

describe('equipe do plano pela titulação', () => {
  it('conta pela titulação escolhida e deduz só o membro antigo', () => {
    const r = equipeDoPlano([
      { titulacao: 'doutorado', formacao_academica: 'Agronomia' },
      { titulacao: 'tecnico', formacao_academica: 'Mestrado em Economia' },
      { formacao_academica: 'Mestrado em Física' },
    ]);
    expect(r['titulacao_doutores']).toBe('1');
    expect(r['titulacao_tecnico']).toBe('1');
    expect(r['titulacao_mestres']).toBe('1');
    expect(somaDaEquipe(r)).toBe('');
  });

  it('avisa quando a soma não bate com o total', () => {
    const r = { ...equipeDoPlano([{ titulacao: 'graduacao', formacao_academica: 'x' }]) };
    r['titulacao_tecnico'] = '5';
    expect(somaDaEquipe(r)).toContain('(6)');
  });
});
