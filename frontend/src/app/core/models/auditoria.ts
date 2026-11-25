/** `EventoAcesso` do backend. */
export type EventoAcesso = 'login_sucesso' | 'login_falha' | 'senha_alterada';

/** `MotivoAcesso`: por que o login falhou, ou por qual caminho a senha mudou. */
export type MotivoAcesso =
  'credenciais_invalidas' | 'conta_inativa' | 'propria' | 'recuperacao' | 'administrador';

/** Uma linha de `GET /auditoria/acessos` (`RegistroAcessoRead`). */
export interface RegistroAcesso {
  id: number;
  evento: EventoAcesso;
  motivo: MotivoAcesso | null;
  email: string;
  usuario_id: string | null;
  autor_email: string | null;
  ip: string | null;
  user_agent: string | null;
  criado_em: string;
}

/** Filtros de `GET /auditoria/acessos`; `ate` é exclusivo. */
export interface FiltroAcessos {
  email?: string;
  evento?: EventoAcesso;
  desde?: string;
  ate?: string;
  limite: number;
  deslocamento: number;
}

/** Relatórios em PDF de `/relatorios/acessos-*`. */
export type RelatorioAcessos = 'acessos-sucesso' | 'acessos-falha';

export const ROTULO_EVENTO: Record<EventoAcesso, string> = {
  login_sucesso: 'Login',
  login_falha: 'Login recusado',
  senha_alterada: 'Senha alterada',
};

export const ROTULO_MOTIVO: Record<MotivoAcesso, string> = {
  credenciais_invalidas: 'e-mail ou senha errados',
  conta_inativa: 'conta inativa',
  propria: 'pelo próprio usuário',
  recuperacao: 'pelo link de esqueci a senha',
  administrador: 'pela administração',
};
