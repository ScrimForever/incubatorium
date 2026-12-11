import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { LocalidadesService } from './localidades';

const IBGE_RJ =
  'https://servicodados.ibge.gov.br/api/v1/localidades/estados/RJ/municipios?orderBy=nome';

describe('LocalidadesService', () => {
  let service: LocalidadesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LocalidadesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista os nomes dos municípios da UF e pede ao IBGE uma vez só', async () => {
    const primeira = firstValueFrom(service.municipios('RJ'));
    http.expectOne(IBGE_RJ).flush([
      { id: 1, nome: 'Campos dos Goytacazes' },
      { id: 2, nome: 'Macaé' },
    ]);
    expect(await primeira).toEqual(['Campos dos Goytacazes', 'Macaé']);

    expect(await firstValueFrom(service.municipios('RJ'))).toHaveLength(2);
    http.expectNone(IBGE_RJ);
  });

  it('acha cidade e UF pelo CEP, com ou sem máscara', async () => {
    const pedido = firstValueFrom(service.cidadeDoCep('28013-602'));
    http
      .expectOne('https://viacep.com.br/ws/28013602/json/')
      .flush({ localidade: 'Campos dos Goytacazes', uf: 'RJ' });
    expect(await pedido).toEqual({ uf: 'RJ', municipio: 'Campos dos Goytacazes' });
  });

  it('CEP inexistente vira erro legível', async () => {
    const pedido = firstValueFrom(service.cidadeDoCep('00000000'));
    http.expectOne('https://viacep.com.br/ws/00000000/json/').flush({ erro: 'true' });
    await expect(pedido).rejects.toMatchObject({ code: 'CEP_NAO_ENCONTRADO' });
  });

  it('CEP incompleto nem sai do navegador', async () => {
    await expect(firstValueFrom(service.cidadeDoCep('2801'))).rejects.toMatchObject({
      code: 'CEP_INVALIDO',
    });
  });
});
