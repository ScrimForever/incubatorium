import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { TokenStore } from '../auth/token-store';

/** Tela que pode ter respostas ainda não gravadas. */
export interface ComAlteracoes {
  temAlteracoes(): boolean;
}

export const MENSAGEM_SAIDA = 'Você tem respostas que ainda não foram salvas. Sair mesmo assim?';

/**
 * Pergunta antes de sair de uma tela com respostas não salvas. Sem token (saiu da
 * conta ou a sessão caiu) não pergunta: a saída já é inevitável.
 */
export const saidaGuard: CanDeactivateFn<ComAlteracoes> = (tela) => {
  if (!inject(TokenStore).get() || !tela.temAlteracoes()) {
    return true;
  }
  return window.confirm(MENSAGEM_SAIDA);
};
