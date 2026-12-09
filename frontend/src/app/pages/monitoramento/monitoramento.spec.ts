import type { MockInstance } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { MONITORAMENTO_POWERBI_URL } from '../../core/constants/app-constants';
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

describe('Monitoramento', () => {
  let fixture: ComponentFixture<Monitoramento>;
  let backend: HttpTestingController;
  let navegou: MockInstance;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('bearerToken', 'token-jwt');
    await TestBed.configureTestingModule({
      imports: [Monitoramento],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Monitoramento);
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

  it('com a sessão lida, mostra o painel embutido e o link para nova aba', () => {
    backend.expectOne('/api/users/me').flush(ADMIN);
    fixture.detectChanges();

    const iframe = el().querySelector('iframe');
    expect(iframe?.getAttribute('src')).toBe(MONITORAMENTO_POWERBI_URL);
    const link = el().querySelector<HTMLAnchorElement>('a.btn');
    expect(link?.href).toBe(MONITORAMENTO_POWERBI_URL);
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toContain('noopener');
  });

  it('o interruptor tira e devolve o painel da tela', () => {
    backend.expectOne('/api/users/me').flush(ADMIN);
    fixture.detectChanges();
    const chave = el().querySelector<HTMLInputElement>('input[role=switch]')!;

    chave.click();
    fixture.detectChanges();
    expect(el().querySelector('iframe')).toBeNull();

    chave.click();
    fixture.detectChanges();
    expect(el().querySelector('iframe')).not.toBeNull();
  });

  it('sem sessão válida, limpa o token e vai para o login', () => {
    backend.expectOne('/api/users/me').flush(null, { status: 500, statusText: 'Erro' });

    expect(localStorage.getItem('bearerToken')).toBeNull();
    expect(navegou).toHaveBeenCalledWith(['/login']);
  });
});
