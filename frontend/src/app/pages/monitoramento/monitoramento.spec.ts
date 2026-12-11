import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Monitoramento } from './monitoramento';

const ADMIN = {
  id: 'adm',
  email: 'admin@teccampos.com',
  is_active: true,
  is_superuser: false,
  is_verified: true,
  is_incubado: false,
  is_admin: true,
  is_consultor: false,
  is_colaborador: false,
};

const plano = (email: string, negocio: string, status = 'aprovado') => ({
  id: 1,
  usuario_email: email,
  status_questionario: status,
  json_questionario: { '1': { nome_negocio: negocio, nome_proponente: 'Fulano' } },
});

describe('Monitoramento (tabela)', () => {
  let fixture: ComponentFixture<Monitoramento>;
  let backend: HttpTestingController;

  beforeEach(async () => {
    localStorage.setItem('bearerToken', 'token-jwt');
    await TestBed.configureTestingModule({
      imports: [Monitoramento],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(Monitoramento);
    backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  function carregar(): void {
    backend.expectOne('/api/users/me').flush(ADMIN);
    backend
      .expectOne('/api/questionario/todos')
      .flush([
        plano('b@x.com', 'Beta'),
        plano('a@x.com', 'Alfa'),
        plano('p@x.com', 'Pendente', 'pendente'),
        plano('orfao@x.com', 'Órfão'),
      ]);
    backend.expectOne('/api/usuarios/todos').flush([
      { ...ADMIN, email: 'a@x.com', is_incubado: true, is_admin: false },
      { ...ADMIN, email: 'b@x.com', is_incubado: true, is_admin: false },
      { ...ADMIN, email: 'p@x.com', is_incubado: true, is_admin: false },
    ]);
    fixture.detectChanges();
  }

  function linhas(): HTMLTableRowElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
  }

  it('lista só empresas incubadas com plano aprovado, em ordem, com link para o formulário', () => {
    carregar();

    expect(linhas().map((tr) => tr.querySelector('.tabela-titulo')?.textContent?.trim())).toEqual([
      'Alfa',
      'Beta',
    ]);
    expect(linhas()[0].querySelector('a.btn')?.getAttribute('href')).toBe('/monitoramento/a@x.com');
    expect(linhas()[0].querySelectorAll('.mon-marca').length).toBe(6);
  });

  it('a busca filtra por empresa', () => {
    carregar();
    const busca = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '#mon-busca',
    )!;
    busca.value = 'bet';
    busca.dispatchEvent(new Event('input'));
    busca.form!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(linhas().length).toBe(1);
  });
});
