import type { MockInstance } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SessionUser } from '../../../core/models/auth';
import { Painel, menuPara } from './painel';

const INCUBADO: SessionUser = {
  id: 'abc',
  email: 'usuario@teccampos.com',
  is_active: true,
  is_superuser: false,
  is_verified: true,
  is_incubado: true,
  is_admin: false,
  is_consultor: false,
  is_colaborador: false,
  role: 'incubado',
};

describe('Painel', () => {
  let fixture: ComponentFixture<Painel>;
  let backend: HttpTestingController;
  let navegou: MockInstance;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('bearerToken', 'token-jwt');
    await TestBed.configureTestingModule({
      imports: [Painel],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Painel);
    backend = TestBed.inject(HttpTestingController);
    navegou = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  function montar(user: SessionUser, ativo = 'Visão geral'): void {
    fixture.componentRef.setInput('user', user);
    fixture.componentRef.setInput('ativo', ativo);
    fixture.detectChanges();
  }

  function itens(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.painel-menu-item'));
  }

  it('monta o menu do papel, com os módulos prontos navegáveis', () => {
    montar(INCUBADO);
    const rotulos = itens().map((item) => item.textContent?.trim());

    expect(rotulos).toEqual(['Visão geral', 'Meu plano', 'Equipe', 'Consultorias', 'Minha conta']);
    // Visão geral, Meu plano, Consultorias e Minha conta têm endpoint; Equipe, não.
    expect(itens().filter((item) => item.tagName === 'A').length).toBe(4);
  });

  it('mostra os módulos sem endpoint como botão desabilitado com o motivo', () => {
    montar(INCUBADO);
    const equipe = itens().find((item) => item.textContent?.includes('Equipe'));

    expect(equipe?.tagName).toBe('BUTTON');
    expect((equipe as HTMLButtonElement).disabled).toBe(true);
    expect(equipe?.getAttribute('title')).toContain('membros');
  });

  it('marca como atual só o item da página', () => {
    montar(INCUBADO, 'Minha conta');
    const atuais = itens().filter((item) => item.getAttribute('aria-current') === 'page');

    expect(atuais.length).toBe(1);
    expect(atuais[0].textContent?.trim()).toBe('Minha conta');
  });

  it('troca o menu conforme o papel', () => {
    montar({ ...INCUBADO, is_superuser: true, role: 'admin' });
    const rotulos = itens().map((item) => item.textContent?.trim());

    expect(rotulos).toContain('Práticas chaves');
    expect(rotulos).not.toContain('Meu plano');
  });

  it('só o admin tem Monitoramento no menu, e navegável', () => {
    montar({ ...INCUBADO, role: 'admin' });
    const item = itens().find((i) => i.textContent?.trim() === 'Monitoramento');
    expect(item?.tagName).toBe('A');
    expect(item?.getAttribute('href')).toBe('/monitoramento');

    for (const role of ['incubado', 'avaliador', 'colaborador'] as const) {
      expect(menuPara(role).map((i) => i.rotulo)).not.toContain('Monitoramento');
    }
  });

  it('sair, depois de confirmar, encerra a sessão na API e volta ao login', () => {
    montar(INCUBADO);
    fixture.nativeElement.querySelector('.topbar-sair').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.sair-confirmar').click();

    backend
      .expectOne('/api/auth/jwt/logout')
      .flush(null, { status: 204, statusText: 'No Content' });

    expect(localStorage.getItem('bearerToken')).toBeNull();
    expect(navegou).toHaveBeenCalledWith(['/login']);
  });
});
