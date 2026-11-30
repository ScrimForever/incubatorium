import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ROUTES } from '../constants/api-routes';
import { Api } from '../http/api';
import { FiltroAcessos, RegistroAcesso, RelatorioAcessos } from '../models/auditoria';

/** Auditoria de acessos. Tudo restrito a admin no backend. */
@Injectable({ providedIn: 'root' })
export class AuditoriaService {
  private readonly api = inject(Api);

  /** Uma página do histórico; o backend não devolve total, só a fatia pedida. */
  acessos(filtro: FiltroAcessos): Observable<RegistroAcesso[]> {
    return this.api.get<RegistroAcesso[]>(API_ROUTES.auditoria.acessos(filtro));
  }

  /** O PDF inteiro do tipo (sem filtro: o backend não aceita). */
  relatorio(tipo: RelatorioAcessos): Observable<Blob> {
    return this.api.getBlob(API_ROUTES.auditoria.relatorio(tipo));
  }
}
