import { FormsModule } from '@angular/forms';
import { CampoSugestoes } from '../../shared/components/campo-sugestoes/campo-sugestoes';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { formatarCep } from '../../shared/directives/mascara';
import { catchError, forkJoin, of } from 'rxjs';

import { APP_ROUTES, UFS } from '../../core/constants/app-constants';
import { PlanoResumo } from '../../core/models/plano';
import { ApiError, SessionUser } from '../../core/models/auth';
import { Auth } from '../../core/services/auth';
import { LocalidadesService } from '../../core/services/localidades';
import { PlanosService } from '../../core/services/planos';
import { Icone } from '../../shared/components/icone/icone';
import { Mascara, formatarMoeda } from '../../shared/directives/mascara';
import { Painel } from '../../shared/components/painel/painel';
import {
  CampoMonitoramento,
  ETAPAS_MONITORAMENTO,
  NOTAS_EIXO,
  OPCAO_OUTRO,
  equipeDoPlano,
  somaDaEquipe,
} from './etapas';

type Resposta = string | readonly string[];

/** O campo como a tela o desenha: já resolvido o que aparece e o que falta. */
interface CampoVista {
  readonly campo: CampoMonitoramento;
  readonly id: string;
  readonly opcoes: readonly string[];
  readonly valor: string;
  readonly marcados: readonly string[];
  readonly outroAtivo: boolean;
  readonly outroTexto: string;
  readonly invalido: boolean;
  /** Campos curtos que o "Sim" abre: na mesma linha das opções. */
  readonly curtos: readonly CampoVista[];
  /** Valor em reais: leva a máscara R$ 0,00 do projeto, que já serve de exemplo. */
  readonly moeda: boolean;
  /** Exemplo dentro do campo de número que não é dinheiro. */
  readonly dica: string | null;
  /** Algum campo curto aberto pelo "Sim" ficou em branco. */
  readonly faltaCurto: boolean;
  /** Textos longos que o "Sim" abre: logo abaixo da pergunta. */
  readonly dependentes: readonly CampoVista[];
}

/**
 * Monitoramento semestral de uma empresa incubada, em etapas como o questionário.
 * Startup, responsável e número do monitoramento vêm do plano e da contagem — não
 * se pergunta o que o sistema já sabe. PRÉVIA: a API ainda não tem rota de
 * monitoramento, então as respostas vivem só nesta tela e o envio fica travado.
 */
@Component({
  selector: 'app-monitoramento-empresa',
  imports: [Painel, Icone, Mascara, RouterLink, FormsModule, CampoSugestoes],
  templateUrl: './monitoramento-empresa.html',
  styleUrl: './monitoramento-empresa.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonitoramentoEmpresa implements OnInit {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly planos = inject(PlanosService);
  private readonly localidades = inject(LocalidadesService);

  /** :email da URL — o dono do plano aprovado (withComponentInputBinding). */
  readonly email = input('');

  protected readonly rotaLista = APP_ROUTES.monitoramento;
  protected readonly ufs = UFS;
  protected readonly outro = OPCAO_OUTRO;
  protected readonly empresa = signal<PlanoResumo | null>(null);
  protected readonly mensagemErro = signal('');
  /**
   * Sem rota de monitoramento nenhum foi gravado: este é sempre o 1º. Quando a API
   * listar os anteriores, vira a contagem + 1 (máximo de 6 no programa).
   */
  protected readonly numeroMonitoramento = signal(1);
  /** Vem da etapa 1 do plano: não se pergunta de novo. */
  protected readonly cnpj = signal('');

  // Município: UF fixa, cidades do IBGE, CEP opcional pela ViaCEP.
  protected readonly municipios = signal<readonly string[]>([]);
  protected readonly carregandoMunicipios = signal(false);
  protected readonly erroMunicipio = signal('');
  protected readonly cep = signal('');
  protected readonly buscandoCep = signal(false);
  protected readonly ufEscolhida = computed(() => texto(this.respostas()['municipio_uf']));

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly etapas = ETAPAS_MONITORAMENTO;
  protected readonly notas = NOTAS_EIXO;

  protected readonly numero = signal(1);
  private readonly respostas = signal<Record<string, Resposta>>({});
  /** Aviso sob a titulação quando a soma dos níveis não bate com o total. */
  protected readonly avisoSoma = computed(() => somaDaEquipe(this.respostas()));
  /** Etapas em que se tentou avançar: só nelas o erro aparece. */
  private readonly tentadas = signal<ReadonlySet<number>>(new Set());

  protected readonly etapa = computed(() => this.etapas[this.numero() - 1]);
  protected readonly ehPrimeira = computed(() => this.numero() === 1);
  protected readonly ehUltima = computed(() => this.numero() === this.etapas.length);

  protected readonly campos = computed<CampoVista[]>(() => {
    const r = this.respostas();
    const mostrarErro = this.tentadas().has(this.numero());
    const campos = this.etapa().campos;
    const vista = (campo: CampoMonitoramento): CampoVista => {
      const bruto = r[campo.nome];
      const valor = typeof bruto === 'string' ? bruto : '';
      const abertos =
        valor === 'Sim' ? campos.filter((d) => d.seSim === campo.nome).map((d) => vista(d)) : [];
      return {
        moeda: ehMoeda(campo),
        dica: campo.tipo === 'valor' && !ehMoeda(campo) ? 'Só números' : null,
        curtos: abertos.filter((d) => ehCurto(d.campo)),
        faltaCurto: abertos.some((d) => ehCurto(d.campo) && d.invalido),
        dependentes: abertos.filter((d) => !ehCurto(d.campo)),
        campo,
        id: `mon-${campo.nome}`,
        opcoes: campo.outro ? [...(campo.opcoes ?? []), OPCAO_OUTRO] : (campo.opcoes ?? []),
        valor,
        marcados: Array.isArray(bruto) ? bruto : [],
        outroAtivo: valor === OPCAO_OUTRO,
        outroTexto: texto(r[`${campo.nome}_outro`]),
        invalido: mostrarErro && faltando(campo, r),
      };
    };
    return campos.filter((c) => !c.seSim).map((c) => vista(c));
  });

  private readonly completas = computed(() => {
    const r = this.respostas();
    return this.etapas.map((e) => e.campos.every((c) => !faltando(c, r)));
  });

  protected readonly progresso = computed(() => {
    const feitas = this.completas().filter(Boolean).length;
    return Math.round((feitas / this.etapas.length) * 100);
  });

  /** Trilha travada como a do questionário: abre até a primeira etapa incompleta. */
  protected readonly passos = computed(() => {
    const completas = this.completas();
    const primeiraAberta = completas.findIndex((ok) => !ok);
    const limite = primeiraAberta === -1 ? this.etapas.length : primeiraAberta + 1;
    return this.etapas.map((e) => ({
      numero: e.numero,
      rotulo: e.rotulo,
      nome: `Etapa ${e.numero}: ${e.titulo}`,
      atual: e.numero === this.numero(),
      completa: completas[e.numero - 1],
      acessivel: e.numero <= limite,
    }));
  });

  protected readonly faltamNaEtapa = computed(() =>
    this.campos().some(
      (c) => c.invalido || [...c.curtos, ...c.dependentes].some((d) => d.invalido),
    ),
  );

  ngOnInit(): void {
    forkJoin([
      this.auth.me(),
      this.planos.listar('aprovado'),
      // Sem o plano inteiro a tela segue: só não vem nada preenchido.
      this.planos.plano(this.email()).pipe(catchError(() => of(null))),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([u, aprovados, plano]) => {
          this.user.set(u);
          const empresa = aprovados.find((p) => p.usuario_email === this.email());
          this.empresa.set(empresa ?? null);
          if (!empresa) {
            this.mensagemErro.set('Esta empresa não tem plano aprovado: não há o que monitorar.');
          }
          // Quem abre o monitoramento é o avaliador da visita.
          const nome = [u.nome, u.sobrenome].filter(Boolean).join(' ');
          this.responder('avaliador', nome || u.email);
          this.cnpj.set(plano?.json_questionario?.['1']?.cnpj ?? '');
          const membros = plano?.json_questionario?.['4']?.equipe ?? [];
          this.respostas.update((r) => ({ ...r, ...equipeDoPlano(membros) }));
          // Forma de ingresso declarada no plano: vem igual, opção da lista ou texto livre.
          const ingresso = plano?.json_questionario?.['1']?.forma_ingresso?.trim();
          if (ingresso) {
            this.responder('forma_ingresso', ingresso);
          }
        },
        error: () => {
          this.auth.clearSession();
          void this.router.navigate([APP_ROUTES.login]);
        },
      });
  }

  protected escolherUf(evento: Event): void {
    const uf = (evento.target as HTMLSelectElement).value;
    this.responder('municipio_uf', uf);
    this.responder('municipio', '');
    this.carregarMunicipios(uf);
  }

  /** Máscara 00000-000 enquanto digita; a ViaCEP recebe só os dígitos. */
  protected digitarCep(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const formatado = formatarCep(campo.value);
    campo.value = formatado;
    this.cep.set(formatado);
  }

  /** Preenche UF e município pelo CEP — atalho; a escolha manual segue valendo. */
  protected buscarCep(): void {
    this.buscandoCep.set(true);
    this.erroMunicipio.set('');
    this.localidades
      .cidadeDoCep(this.cep())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ uf, municipio }) => {
          this.buscandoCep.set(false);
          this.responder('municipio_uf', uf);
          this.carregarMunicipios(uf, municipio);
        },
        error: (e: ApiError) => {
          this.buscandoCep.set(false);
          this.erroMunicipio.set(e.message);
        },
      });
  }

  private carregarMunicipios(uf: string, escolher = ''): void {
    this.municipios.set([]);
    this.erroMunicipio.set('');
    if (!uf) {
      return;
    }
    this.carregandoMunicipios.set(true);
    this.localidades
      .municipios(uf)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.carregandoMunicipios.set(false);
          this.municipios.set(lista);
          this.responder('municipio', escolher);
        },
        error: () => {
          this.carregandoMunicipios.set(false);
          this.erroMunicipio.set('Não foi possível carregar os municípios do IBGE. Tente de novo.');
        },
      });
  }

  protected responder(nome: string, valor: Resposta): void {
    this.respostas.update((r) => ({ ...r, [nome]: valor }));
  }

  protected digitar(nome: string, evento: Event, moeda = false): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    // A diretiva formata o que se vê; aqui a resposta guarda o mesmo texto.
    this.responder(nome, moeda ? formatarMoeda(valor) : valor);
  }

  protected alternarCaixa(nome: string, opcao: string, marcados: readonly string[]): void {
    this.responder(
      nome,
      marcados.includes(opcao) ? marcados.filter((m) => m !== opcao) : [...marcados, opcao],
    );
  }

  protected irPara(numero: number): void {
    this.numero.set(numero);
  }

  protected voltar(): void {
    this.numero.update((n) => Math.max(1, n - 1));
  }

  protected avancar(): void {
    const atual = this.numero();
    this.tentadas.update((s) => new Set(s).add(atual));
    if (!this.completas()[atual - 1] || this.ehUltima()) {
      return;
    }
    this.numero.set(atual + 1);
  }
}

function texto(v: Resposta | undefined): string {
  return typeof v === 'string' ? v : '';
}

/** Campo de uma linha, que cabe ao lado das opções do "Sim". */
function ehCurto(c: CampoMonitoramento): boolean {
  return c.tipo === 'texto' || c.tipo === 'valor';
}

/** Valor em R$: o rótulo ou a ajuda do Forms falam em reais. */
function ehMoeda(c: CampoMonitoramento): boolean {
  return c.tipo === 'valor' && (c.rotulo.includes('R$') || !!c.ajuda?.includes('R$'));
}

function faltando(c: CampoMonitoramento, r: Record<string, Resposta>): boolean {
  if (!c.obrigatorio || (c.seSim && r[c.seSim] !== 'Sim')) {
    return false;
  }
  const v = r[c.nome];
  if (Array.isArray(v)) {
    return v.length === 0;
  }
  if (!texto(v).trim()) {
    return true;
  }
  return v === OPCAO_OUTRO && !texto(r[`${c.nome}_outro`]).trim();
}
