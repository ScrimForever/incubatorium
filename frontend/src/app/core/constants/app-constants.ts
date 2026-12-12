import { Role } from '../models/auth';

/** Rotas internas do app. Nenhuma string de rota é escrita fora daqui. */
export const APP_ROUTES = {
  login: '/login',
  registro: '/registro',
  contaAtivada: '/conta-ativada',
  esqueciSenha: '/esqueci-senha',
  redefinirSenha: '/redefinir-senha',
  minhaConta: '/minha-conta',
  questionario: '/questionario',
  /** Telas de estado do plano: tela cheia, sem menu, como o questionário. */
  aguardandoAprovacao: '/aguardando-aprovacao',
  planoRejeitado: '/plano-rejeitado',
  /** Dentro do painel — só existe para o incubado com o plano aprovado. */
  meuPlano: '/meu-plano',
  /** Lista de planos para quem avalia, e a avaliação de um deles. */
  planosDeNegocio: '/planos-de-negocio',
  /** Sem `encodeURIComponent`: o Router já escapa o segmento, e escapar duas
   *  vezes quebra o e-mail (`@` vira `%2540`). */
  planoDe: (email: string): string => `/planos-de-negocio/${email}`,
  usuarios: '/usuarios',
  /** Painel do colaborador: os incubados e a situação de cada um no programa. */
  incubados: '/incubados',
  /** O plano de um incubado, em leitura, para o colaborador (sem escapar: ver `planoDe`). */
  planoDoIncubado: (email: string): string => `/incubados/${email}`,
  /** Histórico de acessos e relatórios em PDF, só para a coordenação. */
  auditoria: '/auditoria',
  /** Monitoramentos semestrais: a tabela por empresa e o formulário de uma delas. */
  monitoramento: '/monitoramento',
  /** Sem escapar o e-mail: ver `planoDe`. */
  monitoramentoDe: (email: string): string => `/monitoramento/${email}`,
  /** Agenda de consultoria do consultor: abrir, editar e cancelar horários. */
  meusHorarios: '/meus-horarios',
  /** O formulário de abrir agenda; publicar volta para Meus horários. */
  abrirAgenda: '/meus-horarios/abrir',
  /** As consultorias marcadas do consultor (horários que um incubado reservou). */
  consultorias: '/consultorias',
  /** Lado do incubado: horários livres para reservar e as reservas dele. */
  agendarConsultoria: '/agendar-consultoria',
  dashboard: (role: Role): string => `/dashboard/${role}`,
} as const;

/**
 * Por onde cada papel entra depois do login e para onde os guards devolvem
 * alguém. O avaliador não tem painel: cai na lista de planos.
 */
export function entradaDe(role: Role): string {
  return role === 'avaliador' ? APP_ROUTES.planosDeNegocio : APP_ROUTES.dashboard(role);
}

/** Rótulos de interface dos papéis. */
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  avaliador: 'Avaliador',
  colaborador: 'Colaborador',
  incubado: 'Incubado',
};

/** Regra de senha usada no cadastro, na redefinição e na troca. */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * Servidor da videochamada. O meet.jit.si público serve para desenvolver; para
 * produção a escolha (JaaS ou Jitsi próprio) é do backend — trocar só aqui.
 */
export const JITSI_DOMINIO = 'meet.jit.si';

/** Chave do bearer token no localStorage. */
export const STORAGE_TOKEN_KEY = 'bearerToken';
/** Prefixo do rascunho do monitoramento no navegador; a chave leva o e-mail da empresa. */
export const STORAGE_RASCUNHO_MONITORAMENTO = 'monitoramento-rascunho:';

/**
 * Painel Power BI público do sistema antigo, com o monitoramento dos incubados.
 * Fica até o módulo Monitoramento ter dados próprios na API.
 */
export const MONITORAMENTO_POWERBI_URL =
  'https://app.powerbi.com/view?r=eyJrIjoiNGViN2IwYjMtYjU1Yi00MzMzLTg2MmUtYWRjZjhjOWVlYTAyIiwidCI6IjkwOTc0ZDJiLWJlNGEtNDZmNS1iYzNkLWFlYzIzNjQ1MDk2OCJ9&pageName=2894d430047b0f7d84fc';

/** As 27 UFs, fixas: a lista não muda e não vale uma chamada ao IBGE. */
export const UFS: readonly { sigla: string; nome: string }[] = [
  ['AC', 'Acre'],
  ['AL', 'Alagoas'],
  ['AP', 'Amapá'],
  ['AM', 'Amazonas'],
  ['BA', 'Bahia'],
  ['CE', 'Ceará'],
  ['DF', 'Distrito Federal'],
  ['ES', 'Espírito Santo'],
  ['GO', 'Goiás'],
  ['MA', 'Maranhão'],
  ['MT', 'Mato Grosso'],
  ['MS', 'Mato Grosso do Sul'],
  ['MG', 'Minas Gerais'],
  ['PA', 'Pará'],
  ['PB', 'Paraíba'],
  ['PR', 'Paraná'],
  ['PE', 'Pernambuco'],
  ['PI', 'Piauí'],
  ['RJ', 'Rio de Janeiro'],
  ['RN', 'Rio Grande do Norte'],
  ['RS', 'Rio Grande do Sul'],
  ['RO', 'Rondônia'],
  ['RR', 'Roraima'],
  ['SC', 'Santa Catarina'],
  ['SP', 'São Paulo'],
  ['SE', 'Sergipe'],
  ['TO', 'Tocantins'],
].map(([sigla, nome]) => ({ sigla, nome }));
