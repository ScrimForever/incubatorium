import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, throwError } from 'rxjs';

import { API_EXTERNAS } from '../constants/api-routes';
import { Api } from '../http/api';
import { CidadeDoCep, EnderecoViaCep, MunicipioIbge } from '../models/localidade';

/**
 * Municípios por UF (IBGE) e cidade por CEP (ViaCEP). APIs públicas, sem token.
 * A lista de cada UF é pedida uma vez por sessão: não muda.
 */
@Injectable({ providedIn: 'root' })
export class LocalidadesService {
  private readonly api = inject(Api);
  private readonly cache = new Map<string, Observable<string[]>>();

  municipios(uf: string): Observable<string[]> {
    let lista = this.cache.get(uf);
    if (!lista) {
      lista = this.api.getExterno<MunicipioIbge[]>(API_EXTERNAS.municipiosDaUf(uf)).pipe(
        map((municipios) => municipios.map((m) => m.nome)),
        shareReplay(1),
      );
      this.cache.set(uf, lista);
      // Falhou? Some do cache, para a próxima escolha tentar de novo.
      lista.subscribe({ error: () => this.cache.delete(uf) });
    }
    return lista;
  }

  /** Cidade e UF de um CEP. Aceita com ou sem máscara; inexistente vira erro. */
  cidadeDoCep(cep: string): Observable<CidadeDoCep> {
    const digitos = cep.replace(/\D/g, '');
    if (digitos.length !== 8) {
      return throwError(() => ({ code: 'CEP_INVALIDO', message: 'O CEP tem 8 dígitos.' }));
    }
    return this.api.getExterno<EnderecoViaCep>(API_EXTERNAS.cep(digitos)).pipe(
      map((e) => {
        if (e.erro || !e.uf || !e.localidade) {
          throw { code: 'CEP_NAO_ENCONTRADO', message: 'CEP não encontrado.' };
        }
        return { uf: e.uf, municipio: e.localidade };
      }),
    );
  }
}
