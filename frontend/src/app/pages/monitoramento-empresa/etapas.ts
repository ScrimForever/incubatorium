import { FORMAS_INGRESSO } from '../questionario/etapas';
import { Titulacao } from '../../core/models/questionario';

/**
 * As etapas do monitoramento semestral, transcritas do Google Forms que a
 * incubadora usa hoje (mapa em `docs/formulario-monitoramento.md`). Mudar um
 * texto aqui muda a tela — nenhum rótulo é escrito no template.
 */

export type TipoCampo =
  | 'texto'
  | 'paragrafo'
  | 'valor'
  | 'escolha'
  | 'suspensa'
  /** Input com sugestões e texto livre, como na etapa 1 do plano. */
  | 'sugestoes'
  | 'caixas'
  | 'nota'
  | 'aviso'
  /** UF fixa + municípios do IBGE (CEP opcional pela ViaCEP); grava `municipio_uf` e `municipio`. */
  | 'municipio';

export interface CampoMonitoramento {
  readonly nome: string;
  readonly tipo: TipoCampo;
  readonly rotulo: string;
  readonly ajuda?: string;
  readonly opcoes?: readonly string[];
  /** Acrescenta "Outro" com um campo de texto livre. */
  readonly outro?: boolean;
  readonly obrigatorio?: boolean;
  /** Só aparece (e só é cobrado) quando este campo vale "Sim". No Forms a regra é escrita no enunciado. */
  /** Ocupa a linha inteira da grade. */
  readonly largo?: boolean;
  /** Opções longas: uma por linha, com o texto quebrando, em vez de cards lado a lado. */
  readonly lista?: boolean;
  /** Só aparece (e só é exigido) quando esta pergunta é respondida com "Sim". */
  readonly seSim?: string;
  /** Abre um bloco novo da etapa: linha divisória e este subtítulo antes do campo. */
  readonly secao?: string;
}

export interface EtapaMonitoramento {
  readonly numero: number;
  readonly titulo: string;
  /** Rótulo curto da trilha. */
  readonly rotulo: string;
  readonly introducao?: string;
  readonly campos: readonly CampoMonitoramento[];
}

const SIM_NAO = ['Sim', 'Não'];
const AJUDA_VALOR = 'Escreva o valor sem o R$.';
const SE_NAO_ZERO = 'Caso a resposta anterior seja negativa, coloque este valor como 0.';

const contagem = (de: number, ate: number, ultimo: string): string[] => [
  ...Array.from({ length: ate - de + 1 }, (_, i) => String(de + i)),
  ultimo,
];
const EQUIPE = contagem(1, 20, 'Mais de 20');
const TITULACAO = contagem(0, 15, 'Mais de 15');

/** O número como as listas o oferecem: acima do teto vira a última opção. */
const naLista = (n: number, opcoes: readonly string[]): string =>
  opcoes.includes(String(n)) ? String(n) : opcoes[opcoes.length - 1];

/**
 * Equipe e titulação já preenchidas a partir da etapa 4 do plano, para o avaliador
 * só conferir. O plano guarda o curso, não o nível: sem pista de pós ou de técnico
 * no texto, quem tem curso conta como graduado e quem não tem, como ensino médio.
 */
/** Titulação do membro → contador do monitoramento. */
const CONTADOR: Record<
  Titulacao,
  'ensino_medio' | 'tecnico' | 'graduados' | 'mestres' | 'doutores'
> = {
  ensino_medio: 'ensino_medio',
  tecnico: 'tecnico',
  graduacao: 'graduados',
  mestrado: 'mestres',
  doutorado: 'doutores',
};

/**
 * Total e titulação da equipe a partir da etapa 4 do plano. Conta pela
 * titulação escolhida no membro; o membro antigo, gravado só com o texto livre
 * da formação, ainda é deduzido pelo texto.
 */
export function equipeDoPlano(
  membros: readonly { titulacao?: Titulacao; formacao_academica?: string }[],
): Record<string, string> {
  const n = { ensino_medio: 0, tecnico: 0, graduados: 0, mestres: 0, doutores: 0 };
  for (const m of membros) {
    if (m.titulacao) {
      n[CONTADOR[m.titulacao]]++;
      continue;
    }
    const f = (m.formacao_academica ?? '').toLowerCase();
    if (/doutor|phd/.test(f)) n.doutores++;
    else if (/mestr/.test(f)) n.mestres++;
    else if (/t[ée]cnic/.test(f)) n.tecnico++;
    else if (!f.trim() || /m[ée]dio/.test(f)) n.ensino_medio++;
    else n.graduados++;
  }
  const r: Record<string, string> = {};
  if (membros.length) r['equipe_total'] = naLista(membros.length, EQUIPE);
  for (const [k, v] of Object.entries(n)) r[`titulacao_${k}`] = naLista(v, TITULACAO);
  return membros.length ? r : {};
}

/**
 * A soma da titulação não bate com o total da equipe? Devolve o aviso, ou ''.
 * "Mais de N" conta como N+1: basta para notar a diferença.
 */
export function somaDaEquipe(r: Readonly<Record<string, unknown>>): string {
  const num = (v: unknown): number | null => {
    if (typeof v !== 'string' || !v) return null;
    const d = parseInt(v.replace(/\D/g, ''), 10);
    return Number.isNaN(d) ? null : v.startsWith('Mais') ? d + 1 : d;
  };
  const total = num(r['equipe_total']);
  const partes = ['ensino_medio', 'tecnico', 'graduados', 'mestres', 'doutores'].map((k) =>
    num(r[`titulacao_${k}`]),
  );
  if (total === null || partes.some((p) => p === null)) return '';
  const soma = partes.reduce<number>((a, p) => a + (p ?? 0), 0);
  return soma === total
    ? ''
    : `A soma da titulação (${soma}) não bate com o total da equipe (${total}).`;
}

/** O Forms escreve a última opção de dois jeitos, conforme o eixo. */
const planejamento = (
  eixo: string,
  nome: string,
  ordem = ['Integral', 'Parcial'],
  nao = `Não possui planejamento para desenvolver o Eixo ${eixo}`,
) =>
  ({
    nome: `planejamento_${nome}`,
    tipo: 'escolha',
    rotulo: `Possui planejamento para o desenvolvimento do Eixo ${eixo}?`,
    opcoes: [...ordem, nao],
    obrigatorio: true,
    largo: true,
    secao: 'Avaliação do eixo',
  }) as const;

const notaDoEixo = (eixo: string, nome: string): CampoMonitoramento[] => [
  {
    nome: `nota_${nome}`,
    tipo: 'nota',
    rotulo: `Nota do Eixo ${eixo}`,
    largo: true,
  },
  {
    nome: `justificativa_${nome}`,
    tipo: 'paragrafo',
    rotulo: `Justificativa da nota do Eixo ${eixo}`,
    largo: true,
  },
];

/**
 * Pergunta Sim/Não seguida do valor em R$. O valor só abre no "Sim"; no "Não" o
 * Forms pedia 0, o que o envio fará sozinho.
 */
const simComValor = (
  nome: string,
  pergunta: string,
  rotuloValor: string,
  seNao = 'a resposta anterior seja negativa',
): CampoMonitoramento[] => [
  { nome, tipo: 'escolha', rotulo: pergunta, opcoes: SIM_NAO, obrigatorio: true },
  {
    nome: `${nome}_valor`,
    tipo: 'valor',
    seSim: nome,
    rotulo: `${rotuloValor} (R$)`,
    ajuda: `Escreva o valor sem o R$. Caso ${seNao}, coloque este valor como 0.`,
  },
];

/** Pergunta Sim/Não seguida de "Disserte sobre a pergunta anterior". */
const simComTexto = (
  nome: string,
  pergunta: string,
  comentario: string,
  opcoes = SIM_NAO,
): CampoMonitoramento[] => [
  { nome, tipo: 'escolha', rotulo: pergunta, opcoes, obrigatorio: true },
  { nome: `${nome}_texto`, tipo: 'paragrafo', rotulo: comentario, largo: true },
];

/** Marca o primeiro campo da lista como início de um bloco. */
const bloco = (secao: string, campos: CampoMonitoramento[]): CampoMonitoramento[] =>
  campos.map((c, i) => (i === 0 ? { ...c, secao } : c));

export const ETAPAS_MONITORAMENTO: readonly EtapaMonitoramento[] = [
  {
    numero: 1,
    titulo: 'Identificação',
    rotulo: 'Identificação',
    introducao:
      'Formulário de monitoramento semestral das empresas que fazem parte do Programa de Incubação.',
    campos: [
      // Startup, responsável e número do monitoramento já são conhecidos: a tela
      // os mostra travados, vindos do plano e da contagem, em vez de perguntar.
      { nome: 'avaliador', tipo: 'texto', rotulo: 'Avaliador', obrigatorio: true },
      {
        nome: 'municipio',
        tipo: 'municipio',
        rotulo: 'Município de origem',
        obrigatorio: true,
        largo: true,
      },
      {
        nome: 'forma_ingresso',
        tipo: 'sugestoes',
        rotulo: 'Forma de ingresso',
        opcoes: FORMAS_INGRESSO,
        obrigatorio: true,
      },
    ],
  },
  {
    numero: 2,
    titulo: 'Eixo Empreendedor',
    rotulo: 'Empreendedor',
    campos: [
      {
        secao: 'Equipe',
        nome: 'equipe_total',
        tipo: 'suspensa',
        rotulo: 'Qual o número total de pessoas na equipe?',
        opcoes: EQUIPE,
        obrigatorio: true,
      },
      {
        nome: 'titulacao_aviso',
        tipo: 'aviso',
        rotulo: 'Titulação da equipe: marque quantas pessoas há em cada nível.',
        largo: true,
      },
      ...(
        [
          ['ensino_medio', 'Ensino médio'],
          ['tecnico', 'Técnico'],
          ['graduados', 'Graduados'],
          ['mestres', 'Mestres'],
          ['doutores', 'Doutores'],
        ] as const
      ).map(([nome, rotulo]): CampoMonitoramento => ({
        nome: `titulacao_${nome}`,
        tipo: 'suspensa',
        rotulo,
        opcoes: TITULACAO,
        obrigatorio: true,
      })),
      {
        nome: 'mao_de_obra',
        tipo: 'escolha',
        rotulo: 'A equipe possui toda a mão de obra necessária para desenvolver o negócio?',
        opcoes: ['Integral', 'Parcial', 'Não'],
        obrigatorio: true,
      },
      {
        secao: 'P&D e treinamento',
        nome: 'investiu_pd',
        tipo: 'escolha',
        rotulo: 'A startup realizou investimentos em P&D ou treinamento da equipe?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'treinamentos',
        seSim: 'investiu_pd',
        tipo: 'paragrafo',
        rotulo: 'Quais foram os treinamentos realizados?',
        largo: true,
      },
      {
        nome: 'investiu_pd_valor',
        seSim: 'investiu_pd',
        tipo: 'valor',
        rotulo: 'Recurso investido em P&D ou treinamento da equipe (R$)',
        ajuda: `${AJUDA_VALOR} ${SE_NAO_ZERO}`,
      },
      planejamento('Empreendedor', 'empreendedor'),
      ...notaDoEixo('Empreendedor', 'empreendedor'),
    ],
  },
  {
    numero: 3,
    titulo: 'Eixo Gestão',
    rotulo: 'Gestão',
    campos: [
      {
        secao: 'Processos e legalidade',
        nome: 'processos',
        tipo: 'escolha',
        rotulo: 'Os processos estão mapeados e controlados?',
        opcoes: ['Integral', 'Parcial', 'Não estão sendo mapeados e controlados'],
        obrigatorio: true,
      },
      {
        nome: 'exigencias_legais',
        tipo: 'escolha',
        rotulo: 'Possui exigências legais não sanadas?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'notas_fiscais',
        tipo: 'escolha',
        rotulo: 'Possui notas fiscais emitidas?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'notas_fiscais_quantidade',
        seSim: 'notas_fiscais',
        tipo: 'valor',
        rotulo: 'Quantidade de notas fiscais emitidas',
        ajuda: SE_NAO_ZERO,
      },
      {
        secao: 'Parcerias',
        nome: 'parcerias',
        tipo: 'escolha',
        rotulo: 'Possui parceria com instituições de pesquisa e fomento?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'parcerias_quais',
        seSim: 'parcerias',
        tipo: 'texto',
        rotulo: 'Quais as parcerias realizadas?',
      },
      ...bloco(
        'Captação de recursos',
        simComValor(
          'captacao_fomento',
          'Possui montante captado com instituições de fomento?',
          'Montante captado com fomento',
        ),
      ),
      ...simComValor(
        'investimento_proprio',
        'Possui montante de investimento próprio?',
        'Montante de investimento próprio',
      ),
      ...simComValor(
        'outras_fontes',
        'Possui montante de outras fontes (investidor anjo, capital de risco, bancos etc.)?',
        'Montante de outras fontes',
      ),
      planejamento('Gestão', 'gestao'),
      ...notaDoEixo('Gestão', 'gestao'),
    ],
  },
  {
    numero: 4,
    titulo: 'Eixo Capital',
    rotulo: 'Capital',
    campos: [
      ...bloco(
        'Resultados',
        simComValor('lucro', 'Já possui lucro?', 'Lucro', 'a empresa ainda não tenha obtido lucro'),
      ),
      ...simComValor(
        'faturamento',
        'Já possui faturamento?',
        'Faturamento',
        'a empresa ainda não tenha obtido faturamento',
      ),
      ...bloco(
        'Indicadores',
        simComValor(
          'break_even',
          'Já atingiu o break even point?',
          'Break even point',
          'a empresa ainda não tenha atingido',
        ),
      ),
      ...simComValor(
        'payback',
        'Já atingiu o payback?',
        'Payback',
        'a empresa ainda não tenha atingido',
      ),
      ...simComValor(
        'rentabilidade',
        'Já possui rentabilidade do negócio?',
        'Rentabilidade do negócio',
        'a empresa ainda não tenha atingido',
      ),
      ...simComValor(
        'lucratividade',
        'Já possui lucratividade do negócio?',
        'Lucratividade do negócio',
        'a empresa ainda não tenha atingido',
      ),
      ...bloco(
        'Caixa e impostos',
        simComTexto('fluxo_caixa', 'Possui fluxo de caixa?', 'Comente o fluxo de caixa'),
      ),
      ...simComTexto(
        'sustentabilidade',
        'Possui sustentabilidade financeira?',
        'Comente a sustentabilidade financeira',
        ['Sim', 'Parcial', 'Não'],
      ),
      {
        nome: 'impostos',
        tipo: 'valor',
        rotulo: 'Valor dos impostos pagos atualmente (Municipal, Estadual e Federal)',
        ajuda: AJUDA_VALOR,
      },
      planejamento('Capital', 'capital'),
      ...notaDoEixo('Capital', 'capital'),
    ],
  },
  {
    numero: 5,
    titulo: 'Eixo Tecnologia',
    rotulo: 'Tecnologia',
    campos: [
      {
        secao: 'Validação',
        nome: 'validacao',
        tipo: 'escolha',
        rotulo: 'Fez a validação da tecnologia?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'validacao_como',
        seSim: 'validacao',
        tipo: 'paragrafo',
        rotulo: 'Como foi feita a validação?',
        largo: true,
      },
      {
        secao: 'Propriedade intelectual',
        nome: 'pi',
        tipo: 'escolha',
        rotulo: 'Possui algum ativo de Propriedade Intelectual solicitado e/ou concedido?',
        opcoes: SIM_NAO,
        obrigatorio: true,
        largo: true,
      },
      {
        nome: 'pi_quantidade',
        seSim: 'pi',
        tipo: 'valor',
        rotulo: 'Quantos ativos?',
      },
      {
        nome: 'pi_concedidos',
        seSim: 'pi',
        tipo: 'texto',
        rotulo: 'Quais ativos foram concedidos?',
      },
      {
        nome: 'pi_tipos',
        seSim: 'pi',
        tipo: 'caixas',
        rotulo: 'Quais seriam esses ativos?',
        opcoes: [
          'Patente',
          'Marca',
          'Desenho Industrial',
          'Indicação Geográfica',
          'Programas de Computador',
          'Topografias de Circuitos',
          'Proteção Sui Generis',
          'Direito Autoral',
          'Segredo Industrial',
          'Outros',
        ],
        largo: true,
      },
      ...bloco(
        'Inovação',
        simComValor(
          'inovacao',
          'Possui recursos investidos em inovação?',
          'Valor investido em inovação',
        ),
      ),
      {
        nome: 'tecnologia',
        tipo: 'paragrafo',
        rotulo: 'Em poucas palavras, defina a tecnologia e/ou inovação a ser inserida no mercado.',
        largo: true,
      },
      {
        secao: 'Maturidade tecnológica (TRL)',
        nome: 'trl',
        tipo: 'escolha',
        rotulo: 'Qual o Nível de Maturidade Tecnológica da sua empresa?',
        lista: true,
        opcoes: [
          'TRL/MRL 1:  Ideia da pesquisa que está sendo iniciada e esses primeiros indícios de viabilidade estão sendo traduzidos em pesquisa e desenvolvimento futuros.',
          'TRL/MRL 2: Os princípios básicos foram definidos e há resultados com aplicações práticas que apontam para a confirmação da ideia inicial.',
          'TRL/MRL 3: Em geral, estudos analíticos e/ou laboratoriais são necessários nesse nível para ver se uma tecnologia é viável e pronta para prosseguir para o processo de desenvolvimento. Nesse caso, muitas vezes, é construído um modelo de prova de conceito.',
          'TRL/MRL 4: Coloca-se em prática a prova de conceito, que consiste em sua aplicação em ambiente similar ao real, podendo constituir testes em escala de laboratório.',
          'TRL/MRL 5: A tecnologia deve passar por testes mais rigorosos do que a tecnologia que está apenas na TRL 4, ou seja, validação em ambiente relevante de componentes ou arranjos experimentais, com configurações físicas finais. Capacidade de produzir protótipo do componente do produto.',
          'TRL/MRL 6: A tecnologia constitui um protótipo totalmente funcional ou modelo representacional, sendo demonstrado em ambiente operacional (ambiente relevante no caso das principais tecnologias facilitadoras).',
          'TRL/MRL 7: O protótipo está demonstrado e validado em ambiente operacional (ambiente relevante no caso das principais tecnologias facilitadoras).',
          'TRL/MRL 8: A tecnologia foi testada e qualificada para ambiente real, estando pronta para ser implementada em um sistema ou tecnologia já existente.',
          'TRL/MRL 9: A tecnologia está comprovada em ambiente operacional (fabricação competitiva no caso das principais tecnologias facilitadoras), uma vez que já foi testada, validada e comprovada em todas as condições, com seu uso em todo seu alcance e quantidade. Produção estabelecida.',
          'Não soube informar sobre a maturidade tecnológica',
        ],
        largo: true,
      },
      planejamento(
        'Tecnologia',
        'tecnologia',
        ['Parcial', 'Integral'],
        'Não possui planejamento para o desenvolvimento do Eixo Tecnologia',
      ),
      ...notaDoEixo('Tecnologia', 'tecnologia'),
    ],
  },
  {
    numero: 6,
    titulo: 'Eixo Mercado',
    rotulo: 'Mercado',
    campos: [
      ...bloco(
        'Produtos e clientes',
        simComTexto(
          'portfolio',
          'Possui um portfólio de produtos e serviços oferecidos?',
          'Comente o portfólio',
        ),
      ),
      {
        nome: 'canais',
        tipo: 'paragrafo',
        rotulo: 'Quais canais de distribuição estão sendo usados nas vendas?',
        largo: true,
      },
      ...simComTexto(
        'clientes',
        'Possui lista dos principais clientes mapeados?',
        'Comente a lista de clientes',
      ),
      {
        secao: 'Vendas',
        nome: 'vendas',
        tipo: 'escolha',
        rotulo: 'Possuem vendas já realizadas?',
        opcoes: SIM_NAO,
        obrigatorio: true,
      },
      {
        nome: 'vendas_numero',
        seSim: 'vendas',
        tipo: 'valor',
        rotulo: 'Número de vendas já realizadas',
      },
      {
        nome: 'ticket_medio',
        seSim: 'vendas',
        tipo: 'valor',
        rotulo: 'Qual o ticket médio?',
        ajuda: AJUDA_VALOR,
      },
      {
        nome: 'share',
        tipo: 'paragrafo',
        rotulo: 'Mercado atendido (share)?',
        largo: true,
      },
      {
        nome: 'preco',
        tipo: 'escolha',
        rotulo: 'Como você classifica o preço praticado pela empresa em relação a concorrência?',
        opcoes: [
          'Acima da concorrência',
          'Abaixo da concorrência',
          'Similar ao preço da concorrência',
        ],
        obrigatorio: true,
      },
      planejamento(
        'Mercado',
        'mercado',
        undefined,
        'Não possui planejamento para o desenvolvimento do Eixo Mercado',
      ),
      ...notaDoEixo('Mercado', 'mercado'),
    ],
  },
  {
    numero: 7,
    titulo: 'Nível de maturidade da empresa',
    rotulo: 'Maturidade',
    campos: [
      {
        nome: 'maturidade',
        tipo: 'escolha',
        rotulo: 'Informe o nível de maturidade da empresa:',
        lista: true,
        opcoes: [
          'Skate: Modelo de Negócios definido e/ou validado',
          'Bicicleta: Produto e/ou Serviço pronto',
          'Carro: Vendas realizadas com o Produto e/ou Serviço',
          'Avião: Vendas realizadas com o Produto e/ou Serviço e processos de gestão definidos',
          'Foguete: Com graduação ou sendo adequada para graduar',
        ],
        obrigatorio: true,
        largo: true,
      },
    ],
  },
];

/** Valor de "Outro" nas escolhas com texto livre. */
export const OPCAO_OUTRO = 'Outro';
export const NOTAS_EIXO = [0, 1, 2, 3, 4, 5] as const;
