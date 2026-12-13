import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { API_ROUTES } from '../constants/api-routes';
import { Api } from '../http/api';
import { ApiError } from '../models/auth';
import {
  DocumentoMonitoramento,
  MonitoramentoApi,
  RegistroMonitoramento,
  RespostaMonitoramento,
} from '../models/monitoramento';

/** O programa prevê seis monitoramentos semestrais por empresa. */
export const TOTAL_MONITORAMENTOS = 6;

/** Registros de cada empresa (todos os admins juntos), do mais antigo ao mais novo. */
export type RegistrosPorEmpresa = Readonly<Record<string, readonly RegistroMonitoramento[]>>;

/**
 * Monitoramento semestral, como o backend o desenhou: cada admin tem um documento
 * (`json_monitoramento`) e grava só no dele, pelo `PUT /monitoramento`, ou cria
 * pelo `POST` no primeiro envio. A leitura junta os documentos de todos os admins
 * pelo `/todos`: a empresa e o número do monitoramento vão dentro do JSON.
 */
@Injectable({ providedIn: 'root' })
export class MonitoramentoService {
  private readonly api = inject(Api);

  /** Os registros de cada empresa, somando os documentos de todos os admins. */
  registros(): Observable<RegistrosPorEmpresa> {
    return this.api.get<MonitoramentoApi[]>(API_ROUTES.monitoramento.todos).pipe(map(juntar));
  }

  /** Grava o próximo monitoramento da empresa no documento do admin logado. */
  registrar(
    email: string,
    respostas: Readonly<Record<string, RespostaMonitoramento>>,
    autor: string,
  ): Observable<RegistroMonitoramento> {
    // Relê tudo antes: o número conta o que os outros admins já enviaram.
    return forkJoin([this.registros(), this.meu()]).pipe(
      switchMap(([todos, meu]) => {
        const feitos = todos[email]?.length ?? 0;
        if (feitos >= TOTAL_MONITORAMENTOS) {
          const erro: ApiError = {
            code: 'MONITORAMENTOS_COMPLETOS',
            message: 'Esta empresa já tem os seis monitoramentos do programa.',
          };
          return throwError(() => erro);
        }
        const registro: RegistroMonitoramento = {
          numero: feitos + 1,
          respostas,
          enviado_em: new Date().toISOString(),
          enviado_por: autor,
        };
        const json: DocumentoMonitoramento = meu?.json_monitoramento ?? {};
        const corpo = {
          // Decisão do usuário (12/12/2026): enviar marca o documento como `aprovado`.
          // O campo é um só por admin, então vale para todas as empresas dele.
          status_monitoramento: 'aprovado',
          json_monitoramento: {
            ...json,
            empresas: { ...json.empresas, [email]: [...(json.empresas?.[email] ?? []), registro] },
          },
        };
        const rota = API_ROUTES.monitoramento.meu;
        const gravar = meu
          ? this.api.put<MonitoramentoApi>(rota, corpo)
          : this.api.post<MonitoramentoApi>(rota, corpo);
        return gravar.pipe(map(() => registro));
      }),
    );
  }

  /** O documento do admin logado; `null` no `404` de quem ainda não enviou nenhum. */
  private meu(): Observable<MonitoramentoApi | null> {
    return this.api
      .get<MonitoramentoApi>(API_ROUTES.monitoramento.meu)
      .pipe(catchError((e: ApiError) => (e.code === 'NOT_FOUND' ? of(null) : throwError(() => e))));
  }
}

function juntar(documentos: readonly MonitoramentoApi[]): RegistrosPorEmpresa {
  const saida: Record<string, RegistroMonitoramento[]> = {};
  for (const d of documentos) {
    for (const [email, lista] of Object.entries(d.json_monitoramento?.empresas ?? {})) {
      (saida[email] ??= []).push(...lista);
    }
  }
  for (const lista of Object.values(saida)) {
    lista.sort((a, b) => a.enviado_em.localeCompare(b.enviado_em));
  }
  return saida;
}
