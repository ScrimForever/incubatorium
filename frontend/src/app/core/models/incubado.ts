import { StatusQuestionario } from './questionario';

/** Situação do incubado no programa (`SituacaoIncubacao` do backend). */
export type SituacaoIncubacao = 'ativo' | 'concluido' | 'desistente';

/** Linha de `GET /usuarios` (`IncubadoResumo`): o painel do colaborador. */
export interface IncubadoResumo {
  email: string;
  situacao: SituacaoIncubacao;
  status_questionario: StatusQuestionario;
}

/** Resposta de `PATCH /usuarios/{email}/situacao` (`SituacaoAlteradaOutput`). */
export interface SituacaoAlterada {
  email: string;
  situacao: SituacaoIncubacao;
  alterada_em: string | null;
  alterada_por: string | null;
}

/** Rótulos de interface, na ordem em que aparecem nos filtros e na modal. */
export const ROTULO_SITUACAO: Record<SituacaoIncubacao, string> = {
  ativo: 'Ativo',
  concluido: 'Concluído',
  desistente: 'Desistente',
};
