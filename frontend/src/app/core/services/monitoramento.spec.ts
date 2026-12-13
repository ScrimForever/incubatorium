import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MonitoramentoService } from './monitoramento';
import { errorInterceptor } from '../interceptors/error-interceptor';
import { ApiError } from '../models/auth';
import { RegistroMonitoramento } from '../models/monitoramento';

const reg = (numero: number, dia = '10'): RegistroMonitoramento => ({
  numero,
  respostas: {},
  enviado_em: `2026-12-${dia}T00:00:00Z`,
  enviado_por: 'adm@x.com',
});
const doc = (id: number, empresas: Record<string, RegistroMonitoramento[]>) => ({
  id,
  status_monitoramento: 'iniciado',
  json_monitoramento: { empresas },
});

describe('MonitoramentoService', () => {
  let service: MonitoramentoService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(MonitoramentoService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('junta os documentos de todos os admins, do mais antigo ao mais novo', () => {
    let dias: string[] = [];
    service.registros().subscribe((r) => (dias = r['a@x.com'].map((x) => x.enviado_em)));
    backend
      .expectOne('/api/monitoramento/todos')
      .flush([doc(1, { 'a@x.com': [reg(2, '20')] }), doc(2, { 'a@x.com': [reg(1, '05')] })]);
    expect(dias).toEqual(['2026-12-05T00:00:00Z', '2026-12-20T00:00:00Z']);
  });

  it('admin sem documento (404) cria pelo POST, numerando pelo total de todos', () => {
    let numero = 0;
    service.registrar('a@x.com', { nota: '5' }, 'adm@x.com').subscribe((r) => (numero = r.numero));
    backend.expectOne('/api/monitoramento/todos').flush([doc(1, { 'a@x.com': [reg(1)] })]);
    backend
      .expectOne((r) => r.url === '/api/monitoramento' && r.method === 'GET')
      .flush({ mensagem: 'Monitoramento não encontrado.' }, { status: 404, statusText: 'NF' });
    const req = backend.expectOne((r) => r.url === '/api/monitoramento' && r.method === 'POST');
    expect(req.request.body.status_monitoramento).toBe('aprovado');
    expect(req.request.body.json_monitoramento.empresas['a@x.com'][0]).toEqual(
      expect.objectContaining({ numero: 2, respostas: { nota: '5' } }),
    );
    req.flush(doc(2, {}));
    expect(numero).toBe(2);
  });

  it('admin com documento acrescenta pelo PUT sem perder as outras empresas', () => {
    service.registrar('a@x.com', {}, 'adm@x.com').subscribe();
    const meu = doc(3, { 'a@x.com': [reg(1)], 'b@x.com': [reg(1)] });
    backend.expectOne('/api/monitoramento/todos').flush([meu]);
    backend.expectOne((r) => r.url === '/api/monitoramento' && r.method === 'GET').flush(meu);
    const req = backend.expectOne((r) => r.url === '/api/monitoramento' && r.method === 'PUT');
    expect(req.request.body.status_monitoramento).toBe('aprovado');
    const empresas = req.request.body.json_monitoramento.empresas;
    expect(empresas['a@x.com'].length).toBe(2);
    expect(empresas['b@x.com'].length).toBe(1);
    req.flush(meu);
  });

  it('recusa o 7º monitoramento sem gravar', () => {
    let erro: ApiError | null = null;
    service.registrar('a@x.com', {}, 'adm@x.com').subscribe({ error: (e) => (erro = e) });
    const seis = doc(1, { 'a@x.com': [1, 2, 3, 4, 5, 6].map((n) => reg(n)) });
    backend.expectOne('/api/monitoramento/todos').flush([seis]);
    backend.expectOne((r) => r.url === '/api/monitoramento' && r.method === 'GET').flush(seis);
    expect(erro!.code).toBe('MONITORAMENTOS_COMPLETOS');
  });
});
