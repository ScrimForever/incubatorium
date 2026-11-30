import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { navegadorDe } from '../../pages/auditoria/auditoria';
import { AuditoriaService } from './auditoria';

describe('AuditoriaService', () => {
  let service: AuditoriaService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuditoriaService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('manda só os filtros preenchidos, com o e-mail escapado', () => {
    service
      .acessos({ email: 'a+b@x.com', evento: 'login_falha', limite: 20, deslocamento: 40 })
      .subscribe();
    const req = backend.expectOne(
      '/api/auditoria/acessos?email=a%2Bb%40x.com&evento=login_falha&limite=20&deslocamento=40',
    );
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('sem filtro, só a página', () => {
    service.acessos({ limite: 20, deslocamento: 0 }).subscribe();
    backend.expectOne('/api/auditoria/acessos?limite=20&deslocamento=0').flush([]);
  });

  it('baixa o relatório como blob', () => {
    let tipo = '';
    service.relatorio('acessos-falha').subscribe((pdf) => (tipo = pdf.type));
    const req = backend.expectOne('/api/relatorios/acessos-falha');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF'], { type: 'application/pdf' }));
    expect(tipo).toBe('application/pdf');
  });
});

describe('navegadorDe', () => {
  it('reconhece Edge antes do Chrome, que ele também anuncia', () => {
    expect(navegadorDe('Mozilla/5.0 Chrome/120 Safari/537 Edg/120')).toBe('Edge');
    expect(navegadorDe('Mozilla/5.0 Chrome/159.0 Safari/537.36')).toBe('Chrome');
    expect(navegadorDe('curl/8.6.0')).toBe('curl');
    expect(navegadorDe(null)).toBe('');
  });
});
