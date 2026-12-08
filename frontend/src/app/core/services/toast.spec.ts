import { TestBed } from '@angular/core/testing';

import { ToastService } from './toast';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });

  it('mostra o aviso e o tira sozinho depois de 4 s', () => {
    service.sucesso('Usuário salvo.');
    expect(service.itens().map((t) => t.mensagem)).toEqual(['Usuário salvo.']);
    vi.advanceTimersByTime(4000);
    expect(service.itens()).toEqual([]);
  });

  it('fecha um aviso pelo id, sem mexer nos outros', () => {
    service.sucesso('Um');
    service.sucesso('Dois');
    service.fechar(service.itens()[0].id);
    expect(service.itens().map((t) => t.mensagem)).toEqual(['Dois']);
    vi.advanceTimersByTime(4000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });
});
