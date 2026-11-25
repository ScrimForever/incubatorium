import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { IncubadosService } from './incubados';

describe('IncubadosService', () => {
  let service: IncubadosService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(IncubadosService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lista pelo GET /usuarios, sem filtro na URL', () => {
    let total = -1;
    service.listar().subscribe((lista) => (total = lista.length));
    const req = backend.expectOne('/api/usuarios');
    expect(req.request.method).toBe('GET');
    req.flush([{ email: 'a@x.com', situacao: 'ativo', status_questionario: 'aprovado' }]);
    expect(total).toBe(1);
  });

  it('e-mail repetido (questionário órfão no backend) vira uma linha só', () => {
    let emails: string[] = [];
    service.listar().subscribe((lista) => (emails = lista.map((i) => i.email)));
    const linha = { situacao: 'ativo', status_questionario: 'iniciado' };
    backend.expectOne('/api/usuarios').flush([
      { email: 'a@x.com', ...linha },
      { email: 'a@x.com', ...linha },
      { email: 'b@x.com', ...linha },
    ]);
    expect(emails).toEqual(['a@x.com', 'b@x.com']);
  });

  it('troca a situação pelo PATCH com o e-mail escapado', () => {
    service.alterarSituacao('ana@x.com', 'concluido').subscribe();
    const req = backend.expectOne('/api/usuarios/ana%40x.com/situacao');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ situacao: 'concluido' });
    req.flush({ email: 'ana@x.com', situacao: 'concluido', alterada_em: null, alterada_por: null });
  });
});
