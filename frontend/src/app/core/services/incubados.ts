import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_ROUTES } from '../constants/api-routes';
import { Api } from '../http/api';
import { IncubadoResumo, SituacaoAlterada, SituacaoIncubacao } from '../models/incubado';

/**
 * Painel do colaborador: todos os incubados, com a situação no programa e o
 * estado do plano. O backend só lista quem já tem situação definida — hoje nada
 * a define (T079 do Scrim), então a lista pode vir vazia.
 */
@Injectable({ providedIn: 'root' })
export class IncubadosService {
  private readonly api = inject(Api);

  /**
   * `GET /usuarios` — a lista inteira; o filtro por situação é da tela.
   * O backend junta o usuário com todo questionário do e-mail, e conta apagada
   * deixa o questionário para trás: e-mail recriado vinha em dobro. Sem id nem
   * data na resposta, fica uma linha por e-mail.
   */
  listar(): Observable<IncubadoResumo[]> {
    return this.api
      .get<IncubadoResumo[]>(API_ROUTES.incubados.painel)
      .pipe(map((lista) => [...new Map(lista.map((i) => [i.email, i])).values()]));
  }

  /** `PATCH /usuarios/{email}/situacao` — `409` enquanto a situação for nula. */
  alterarSituacao(email: string, situacao: SituacaoIncubacao): Observable<SituacaoAlterada> {
    return this.api.patch<SituacaoAlterada>(API_ROUTES.incubados.situacao(email), { situacao });
  }
}
