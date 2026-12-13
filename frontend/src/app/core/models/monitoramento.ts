import { StatusQuestionario } from './questionario';

/** Resposta de um campo do formulário: texto, ou as caixas marcadas. */
export type RespostaMonitoramento = string | readonly string[];

/** Um monitoramento enviado. Fica dentro do documento único, por empresa. */
export interface RegistroMonitoramento {
  readonly numero: number;
  readonly respostas: Readonly<Record<string, RespostaMonitoramento>>;
  readonly enviado_em: string;
  readonly enviado_por: string;
}

/**
 * O `json_monitoramento` como o frontend o escreve: os registros de cada empresa,
 * pela chave do e-mail do dono do plano. O backend não olha dentro.
 */
export interface DocumentoMonitoramento {
  empresas?: Record<string, readonly RegistroMonitoramento[]>;
}

/** `MonitoramentoOutputSchema` — espelho exato da API. */
export interface MonitoramentoApi {
  readonly id: number;
  readonly status_monitoramento: StatusQuestionario;
  readonly json_monitoramento: DocumentoMonitoramento | null;
  readonly criado_por?: string | null;
  readonly criado_em?: string | null;
}
