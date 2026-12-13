import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { ComAlteracoes, saidaGuard } from './saida-guard';

describe('saidaGuard', () => {
  let confirmar: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('bearerToken', 'token-jwt');
    confirmar = vi.spyOn(window, 'confirm');
  });

  afterEach(() => {
    localStorage.clear();
    confirmar.mockRestore();
  });

  const executar = (alterada: boolean) =>
    TestBed.runInInjectionContext(() =>
      saidaGuard(
        { temAlteracoes: () => alterada } as ComAlteracoes,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  it('sem alteração sai direto, sem perguntar', () => {
    expect(executar(false)).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('com alteração pergunta e respeita a resposta', () => {
    confirmar.mockReturnValueOnce(false);
    expect(executar(true)).toBe(false);
    confirmar.mockReturnValueOnce(true);
    expect(executar(true)).toBe(true);
  });

  it('sem sessão (saiu ou caiu) não pergunta', () => {
    localStorage.removeItem('bearerToken');
    expect(executar(true)).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
  });
});
