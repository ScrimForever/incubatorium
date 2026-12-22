import { NumeroEtapa, ROTULO_TITULACAO, Titulacao } from '../../core/models/questionario';

export { ROTULO_TITULACAO };

/** Um campo de texto longo dentro de uma etapa. */
export interface CampoTexto {
  /** Nome do campo dentro da aba, no JSON do questionário. */
  readonly nome: string;
  /** Rótulo acima do campo. Vazio quando a etapa tem um campo só. */
  readonly rotulo: string;
  /** Instrução em tópicos, acima do campo. */
  readonly instrucao: readonly string[];
  readonly placeholder: string;
  readonly linhas: number;
  /** Campo que a etapa cobra para liberar a próxima. */
  readonly obrigatorio: boolean;
  /** A legenda vermelha sob o campo quando ele fica vazio. */
  readonly erro: string;
}

/** Uma das nove etapas do wizard. */
export interface Etapa {
  readonly numero: NumeroEtapa;
  readonly titulo: string;
  /** Texto introdutório antes dos tópicos, quando existe. */
  readonly introducao?: string;
  readonly campos: readonly CampoTexto[];
  /** Etapas com natureza própria: equipe (CRUD) e financeiro (anexos). */
  readonly especial?: 'equipe' | 'financeiro';
  /** Etapa 6 também aceita um anexo. */
  readonly anexoUnico?: boolean;
}

/**
 * As nove etapas, com títulos, instruções e nomes de campo. Mudar qualquer texto
 * daqui muda a tela — nenhum rótulo é escrito no template. Os títulos da etapa 6
 * descrevem as perguntas abaixo de cada um; "Observações" da etapa 9 é opcional.
 */
export const ETAPAS: readonly Etapa[] = [
  {
    numero: 1,
    titulo: 'Dados do negócio',
    campos: [],
  },
  {
    numero: 2,
    titulo: 'Desenvolva o Business Model Canvas para seu negócio',
    introducao: 'No texto, você deverá responder:',
    campos: [
      {
        nome: 'business_canvas',
        obrigatorio: true,
        erro: 'Descreva o Business Model Canvas.',
        rotulo: '',
        instrucao: [
          'Segmento de Clientes',
          'Proposta de Valor',
          'Relacionamento com o cliente',
          'Canais',
          'Fonte de receitas',
          'Atividades Chave',
          'Recursos Chave',
          'Estrutura de Custos',
          'Parcerias',
        ],
        placeholder: 'Descreva o Business Model Canvas do seu negócio',
        linhas: 15,
      },
    ],
  },
  {
    numero: 3,
    titulo: 'Sumário executivo',
    introducao:
      'Faça um texto resumido sobre o negócio no qual pretende desenvolver (máximo 1 página). ' +
      'Recomenda-se que o resumo seja elaborado após o preenchimento de todas as demais etapas. ' +
      'No texto, você deverá responder:',
    campos: [
      {
        nome: 'sumario_executivo',
        obrigatorio: true,
        erro: 'Escreva o sumário executivo.',
        rotulo: '',
        instrucao: [
          'O que é o negócio e o produto e/ou serviço a ser desenvolvido?',
          'Por que irá desenvolver? Descreva a demanda de mercado encontrada.',
          'Onde será desenvolvido? Descreva o local, público-alvo e a concorrência do negócio.',
          'Quem irá desenvolver? Descreva a equipe envolvida no negócio.',
          'Quando irá desenvolver? Descreva quando pretende iniciar o desenvolvimento do produto e/ou serviço.',
          'Como irá desenvolver? Descreva o método utilizado para o desenvolvimento do produto e/ou serviço.',
          'Quanto custa? Identifique o custo necessário para desenvolver o negócio.',
        ],
        placeholder: 'Escreva seu sumário executivo aqui',
        linhas: 15,
      },
    ],
  },
  {
    numero: 4,
    titulo: 'Equipe',
    especial: 'equipe',
    campos: [],
  },
  {
    numero: 5,
    titulo: 'Planejamento/Desenvolvimento do Produto e/ou Serviço',
    campos: [
      {
        nome: 'planejamento_produto',
        obrigatorio: true,
        erro: 'Descreva o produto e/ou serviço.',
        rotulo: '',
        instrucao: [
          'Qual é o Produto e/ou Serviço a ser oferecido?',
          'Quais as principais características do Produto e/ou Serviço?',
          'Em que estágio do Ciclo de Vida se encontra? Desenvolvimento, Introdução no Mercado, Crescimento no Mercado, Maturidade ou Declínio.',
          'Qual a demanda do mercado que o Produto e/ou Serviço irá resolver?',
          'O Produto e/ou Serviço proposto neste negócio caracteriza-se como uma "inovação de produto", "inovação de processo", "inovação de marketing", "inovação organizacional"? Explique.',
        ],
        placeholder: 'Descreva o planejamento/desenvolvimento do produto e/ou serviço',
        linhas: 15,
      },
    ],
  },
  {
    numero: 6,
    titulo: 'Planejamento das ações do Mercado',
    anexoUnico: true,
    campos: [
      {
        nome: 'fornecedores',
        obrigatorio: true,
        erro: 'Descreva a análise dos fornecedores.',
        rotulo: 'Análise dos fornecedores',
        instrucao: [
          'Quais serão os seus fornecedores do seu negócio no presente e/ou futuro?',
          'Onde estão localizados os principais fornecedores do seu negócio?',
        ],
        placeholder: 'Descreva a análise dos fornecedores',
        linhas: 8,
      },
      {
        nome: 'concorrentes',
        obrigatorio: true,
        erro: 'Descreva a análise dos concorrentes.',
        rotulo: 'Análise dos concorrentes',
        instrucao: [
          'Identifique os principais concorrentes do seu negócio. Indique aqueles que são concorrentes diretos (que têm produtos e/ou serviços iguais ou similares aos que você irá oferecer) e os concorrentes indiretos (que não fazem exatamente o mesmo que você, mas podem substituir o seu produto e/ou serviço no mercado).',
          'Indique o diferencial competitivo do seu negócio em comparação com os demais concorrentes.',
        ],
        placeholder: 'Descreva a análise dos concorrentes',
        linhas: 8,
      },
      {
        nome: 'analise_acao',
        obrigatorio: true,
        erro: 'Descreva o planejamento das ações.',
        rotulo: 'Planejamento das ações',
        instrucao: [
          'Qual o segmento de clientes que seu negócio irá atender? Pessoas físicas e/ou jurídicas? Por quê?',
          'Qual(is) variável(is) serão utilizadas para segmentar o mercado? Explique.',
          'Identifique o público-alvo que o negócio espera atingir.',
        ],
        placeholder: 'Descreva o planejamento das ações do mercado',
        linhas: 8,
      },
    ],
  },
  {
    numero: 7,
    titulo: 'Planejamento das ações de Marketing',
    introducao:
      'Descreva a estratégia de Marketing do seu negócio (4Ps + 3Ps). No texto, você deverá descrever:',
    campos: [
      {
        nome: 'planejamento_marketing',
        obrigatorio: true,
        erro: 'Descreva a estratégia de marketing.',
        rotulo: '',
        instrucao: [
          'Produto',
          'Preço',
          'Praça',
          'Promoção',
          'People (Pessoas)',
          'Process (Processos)',
          'Physical Evidence (Evidências Físicas)',
        ],
        placeholder: 'Descreva a estratégia de Marketing do seu negócio',
        linhas: 15,
      },
    ],
  },
  {
    numero: 8,
    titulo: 'Planejamento da Estrutura, Gerência e Operações',
    introducao:
      'Escreva como serão executadas as principais operações na sua empresa. No texto, você deverá responder:',
    campos: [
      {
        nome: 'planejamento_estrutura',
        obrigatorio: true,
        erro: 'Descreva a estrutura, gerência e operações.',
        rotulo: '',
        instrucao: [
          'Construa o organograma para a sua startup. Insira no organograma os cargos contidos na sua startup. Explique por meio de tópicos a função que será realizada por cada cargo.',
          'Construa o(s) fluxograma(s) para demonstrar como será(ão) a(s) principal(is) operação(ões) da startup.',
          'Descreva como será a venda dos Produtos e/ou Serviços (física ou online).',
          'Construa um cronograma de operações das próximas atividades da sua empresa ou startup.',
        ],
        placeholder: 'Descreva o planejamento da estrutura, gerência e operações',
        linhas: 15,
      },
    ],
  },
  {
    numero: 9,
    titulo: 'Planejamento Financeiro',
    introducao: 'Construa o planejamento financeiro.',
    especial: 'financeiro',
    campos: [
      {
        nome: 'observacoes',
        obrigatorio: false,
        erro: '',
        rotulo: 'Observações',
        instrucao: [
          'Utilize a planilha Excel para desenvolver o planejamento financeiro para o seu negócio.',
        ],
        placeholder: 'Observações sobre o planejamento financeiro (opcional)',
        linhas: 6,
      },
    ],
  },
];

/**
 * Os setores sugeridos na etapa 1. São sugestões, não uma lista fechada: o plano
 * grava o texto do campo, e setor digitado fora daqui vale igual.
 */
export const SETORES: readonly string[] = [
  'Agronegócio',
  'Alimentos e bebidas',
  'Comércio e varejo',
  'Construção civil',
  'Economia criativa',
  'Educação',
  'Energia',
  'Indústria',
  'Logística e transporte',
  'Meio ambiente e sustentabilidade',
  'Petróleo e gás',
  'Saúde e bem-estar',
  'Serviços',
  'Tecnologia da informação',
  'Turismo e eventos',
];

/** Titulação do membro (etapa 4), na ordem do monitoramento semestral. */
export const TITULACOES = (Object.keys(ROTULO_TITULACAO) as Titulacao[]).map((valor) => ({
  valor,
  rotulo: ROTULO_TITULACAO[valor],
}));

/**
 * Titulação selecionável no cadastro de membro (14/12/2026): só ensino superior,
 * que é quem tem curso/área de formação para preencher. Ensino médio e técnico
 * continuam existindo no tipo (monitoramento conta membro antigo com essa
 * titulação), só não entram mais como opção nova aqui.
 */
export const TITULACOES_SELECIONAVEIS = TITULACOES.filter(
  (t) => t.valor !== 'ensino_medio' && t.valor !== 'tecnico',
);

/**
 * Formações sugeridas no cadastro de membro da equipe (etapa 4). Também são só
 * sugestões: o membro grava o texto do campo.
 */
export const FORMACOES: readonly string[] = [
  'Administração',
  'Agronomia',
  'Arquitetura e Urbanismo',
  'Ciência da Computação',
  'Ciências Biológicas',
  'Ciências Contábeis',
  'Design',
  'Direito',
  'Economia',
  'Enfermagem',
  'Engenharia Civil',
  'Engenharia de Computação',
  'Engenharia de Petróleo',
  'Engenharia de Produção',
  'Engenharia Elétrica',
  'Engenharia Mecânica',
  'Engenharia Química',
  'Farmácia',
  'Gastronomia',
  'Marketing',
  'Medicina Veterinária',
  'Nutrição',
  'Pedagogia',
  'Psicologia',
  'Publicidade e Propaganda',
  'Sistemas de Informação',
];

/**
 * Os campos curtos da etapa 1, que são inputs de uma linha. `daConta` marca os
 * que vêm do cadastro: o dono com nome na conta os vê travados, não digita.
 * `opcoes` liga as sugestões sob o campo, que continua aceitando texto livre.
 */
/** Formas de ingresso — as mesmas opções do monitoramento semestral. */
export const FORMAS_INGRESSO = ['Dr. Empreendedor', 'Startup Campos', 'Manifestação espontânea'];

export const CAMPOS_ETAPA_1 = [
  {
    nome: 'nome_proponente',
    rotulo: 'Nome do proponente',
    placeholder: 'Insira o nome do proponente',
    obrigatorio: true,
    erro: 'Informe o nome do proponente.',
    mascara: null,
    daConta: true,
    opcoes: null,
  },
  // Cópia do telefone da conta, para quem avalia ler no plano. Plano antigo não tem.
  {
    nome: 'telefone',
    rotulo: 'Telefone',
    placeholder: '(00) 00000-0000',
    obrigatorio: false,
    erro: '',
    mascara: 'telefone',
    daConta: true,
    opcoes: null,
  },
  {
    nome: 'nome_negocio',
    rotulo: 'Nome da empresa',
    placeholder: 'Insira o nome do negócio',
    obrigatorio: true,
    erro: 'Informe o nome do negócio.',
    mascara: null,
    daConta: false,
    opcoes: null,
  },
  {
    nome: 'setor_atuacao',
    rotulo: 'Setor de atuação',
    placeholder: 'Escolha ou digite o setor',
    obrigatorio: true,
    erro: 'Informe o setor de atuação.',
    mascara: null,
    daConta: false,
    opcoes: SETORES,
  },
  // Lista de sugestões com texto livre: outra forma de ingresso cabe aqui também.
  {
    nome: 'forma_ingresso',
    rotulo: 'Forma de ingresso',
    placeholder: 'Como entrou na incubação',
    obrigatorio: true,
    erro: 'Informe a forma de ingresso.',
    mascara: null,
    daConta: false,
    opcoes: FORMAS_INGRESSO,
  },
  // O CNPJ é opcional: há negócio sem CNPJ ainda.
  {
    nome: 'cnpj',
    rotulo: 'CNPJ',
    placeholder: '00.000.000/0000-00',
    obrigatorio: false,
    erro: 'CNPJ inválido: confira os 14 dígitos.',
    mascara: 'cnpj',
    daConta: false,
    opcoes: null,
  },
] as const;

/** Rótulo curto para a pílula da trilha; o título completo fica no cabeçalho do cartão. */
export const ROTULO_CURTO: Record<NumeroEtapa, string> = {
  1: 'Negócio',
  2: 'Canvas',
  3: 'Sumário',
  4: 'Equipe',
  5: 'Produto',
  6: 'Mercado',
  7: 'Marketing',
  8: 'Estrutura',
  9: 'Financeiro',
};

export const etapaPorNumero = (numero: NumeroEtapa): Etapa => ETAPAS[numero - 1] as Etapa;
