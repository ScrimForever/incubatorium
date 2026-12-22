import { FormsModule } from '@angular/forms';
import { CampoSugestoes } from '../../shared/components/campo-sugestoes/campo-sugestoes';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { formatarCep } from '../../shared/directives/mascara';
import { forkJoin } from 'rxjs';

import { APP_ROUTES, UFS } from '../../core/constants/app-constants';
import { ComAlteracoes } from '../../core/guards/saida-guard';
import { focarSemRolar, rolarAte, rolarAteCampo } from '../../shared/rolagem/rolagem';
import { PlanoResumo } from '../../core/models/plano';
import { RespostaMonitoramento } from '../../core/models/monitoramento';
import { ApiError, SessionUser } from '../../core/models/auth';
import { Auth } from '../../core/services/auth';
import { LocalidadesService } from '../../core/services/localidades';
import { PlanosService, resumoDe } from '../../core/services/planos';
import { MonitoramentoService, TOTAL_MONITORAMENTOS } from '../../core/services/monitoramento';
import { ToastService } from '../../core/services/toast';
import { Icone } from '../../shared/components/icone/icone';
import { Mascara, formatarMoeda } from '../../shared/directives/mascara';
import { Painel } from '../../shared/components/painel/painel';
import {
  CampoMonitoramento,
  equipeDoPlano,
  ETAPAS_MONITORAMENTO,
  NOTAS_EIXO,
  OPCAO_OUTRO,
  somaDaEquipe,
} from './etapas';

type Resposta = RespostaMonitoramento;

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
 * se pergunta o que o sistema já sabe. O envio grava no documento do admin logado
 * (`MonitoramentoService`); o número é o total já enviado por todos os admins + 1.
 */
@Component({
  selector: 'app-monitoramento-empresa',
  imports: [Painel, Icone, Mascara, RouterLink, FormsModule, CampoSugestoes],
  templateUrl: './monitoramento-empresa.html',
  styleUrl: './monitoramento-empresa.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'avisarAoFechar($event)',
    '(document:keydown.escape)': 'cancelarEnvio()',
  },
})
export class MonitoramentoEmpresa implements OnInit, ComAlteracoes {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly planos = inject(PlanosService);
  private readonly localidades = inject(LocalidadesService);
  private readonly monitoramento = inject(MonitoramentoService);
  private readonly toast = inject(ToastService);

  /** :email da URL — o dono do plano aprovado (withComponentInputBinding). */
  readonly email = input('');
  /**
   * :registro da URL — o número de um monitoramento já enviado. Com ele a tela só
   * mostra aquele registro, como foi gravado; sem ele, abre o próximo para preencher.
   */
  readonly registro = input('');
  protected readonly leitura = computed(() => !!this.registro());
  /** Quando e por quem o registro aberto em leitura foi enviado. */
  protected readonly enviadoEm = signal('');
  protected readonly enviadoPor = signal('');

  protected readonly rotaLista = APP_ROUTES.monitoramento;
  protected readonly ufs = UFS;
  protected readonly outro = OPCAO_OUTRO;
  protected readonly empresa = signal<PlanoResumo | null>(null);
  protected readonly mensagemErro = signal('');
  /** Os já enviados pela empresa (todos os admins) + 1; máximo de 6 no programa. */
  protected readonly numeroMonitoramento = signal(1);
  protected readonly enviando = signal(false);
  protected readonly erroEnvio = signal('');
  /** Vem da etapa 1 do plano: não se pergunta de novo. */
  protected readonly cnpj = signal('');

  // Município: UF fixa, cidades do IBGE, CEP opcional pela ViaCEP.
  protected readonly municipios = signal<readonly string[]>([]);
  protected readonly carregandoMunicipios = signal(false);
  protected readonly erroMunicipio = signal('');
  protected readonly cep = signal('');
  protected readonly buscandoCep = signal(false);
  protected readonly ufEscolhida = computed(() => texto(this.respostas()['municipio_uf']));
  /** A soma da titulação não bate com o total da equipe: aviso abaixo do bloco. */
  protected readonly avisoSoma = computed(() => somaDaEquipe(this.respostas()));

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly etapas = ETAPAS_MONITORAMENTO;
  protected readonly notas = NOTAS_EIXO;

  protected readonly numero = signal(1);
  private readonly respostas = signal<Record<string, Resposta>>({});
  /** A pessoa mexeu em alguma resposta (o que a tela preenche sozinha não conta). */
  private readonly alterado = signal(false);
  protected readonly confirmandoEnvio = signal(false);
  private readonly dialogoEnvio = viewChild<ElementRef<HTMLElement>>('dialogoEnvio');
  private ultimoFoco: HTMLElement | null = null;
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

  /** Forma de ingresso: renderizada junto do Avaliador, na mesma linha (14/12/2026). */
  protected readonly campoFormaIngresso = computed(() =>
    this.campos().find((c) => c.campo.nome === 'forma_ingresso'),
  );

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
      // Em leitura tudo está gravado: a trilha toda fica aberta.
      acessivel: this.leitura() || e.numero <= limite,
    }));
  });

  protected readonly faltamNaEtapa = computed(() =>
    this.campos().some(
      (c) => c.invalido || [...c.curtos, ...c.dependentes].some((d) => d.invalido),
    ),
  );

  constructor() {
    // A confirmação de envio recebe o foco e o devolve ao fechar.
    effect(() => {
      const dialogo = this.dialogoEnvio();
      if (this.confirmandoEnvio() && dialogo) {
        this.ultimoFoco ??= document.activeElement as HTMLElement | null;
        dialogo.nativeElement.focus();
      } else if (!this.confirmandoEnvio() && this.ultimoFoco) {
        if (this.ultimoFoco.isConnected) {
          this.ultimoFoco.focus();
        }
        this.ultimoFoco = null;
      }
    });
  }

  ngOnInit(): void {
    // Sessão e dados da empresa andam em paralelo e falham de jeitos diferentes:
    // sem sessão volta ao login; sem plano, a tela diz por quê.
    this.auth
      .me()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (u) => {
          this.user.set(u);
          // Quem abre o monitoramento é o avaliador da visita (em leitura vale o gravado).
          if (!this.leitura()) {
            this.preencher('avaliador', u.nome_completo?.trim() || u.email);
          }
        },
        error: () => {
          this.auth.clearSession();
          void this.router.navigate([APP_ROUTES.login]);
        },
      });

    if (this.leitura()) {
      this.carregarRegistro();
      return;
    }
    // O plano inteiro dá tudo: se está aprovado, nome, proponente, CNPJ e forma de ingresso.
    forkJoin([this.planos.plano(this.email()), this.monitoramento.registros()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([plano, registros]) => {
          if (plano.status_questionario !== 'aprovado') {
            this.mensagemErro.set('Esta empresa não tem plano aprovado: não há o que monitorar.');
            return;
          }
          this.empresa.set({ ...resumoDe(plano), usuario_email: this.email() });
          const feitos = registros[this.email()]?.length ?? 0;
          this.numeroMonitoramento.set(feitos + 1);
          if (feitos >= TOTAL_MONITORAMENTOS) {
            this.mensagemErro.set('Esta empresa já tem os seis monitoramentos do programa.');
          }
          this.cnpj.set(plano.json_questionario?.['1']?.cnpj ?? '');
          // Forma de ingresso declarada no plano: vem igual, opção da lista ou texto livre.
          const ingresso = plano.json_questionario?.['1']?.forma_ingresso?.trim();
          if (ingresso) {
            this.preencher('forma_ingresso', ingresso);
          }
          // Município de origem: desde 14/12/2026 o plano já traz; antigo segue em branco.
          const uf = plano.json_questionario?.['1']?.municipio_uf?.trim();
          const municipio = plano.json_questionario?.['1']?.municipio?.trim() ?? '';
          if (uf) {
            this.preencher('municipio_uf', uf);
            this.carregarMunicipios(uf, municipio);
          }
          // Equipe e titulação a partir da etapa 4 do plano: só para conferir.
          const membros = plano.json_questionario?.['4']?.equipe ?? [];
          for (const [campo, valor] of Object.entries(equipeDoPlano(membros))) {
            this.preencher(campo, valor);
          }
        },
        error: (e: ApiError) => this.mensagemErro.set(e.message),
      });
  }

  /**
   * Um monitoramento já enviado, como foi gravado. Só o `/todos`: o registro traz
   * startup, proponente e CNPJ da época, então o plano não é pedido.
   */
  private carregarRegistro(): void {
    this.monitoramento
      .registros()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (todos) => {
          const numero = Number(this.registro());
          const achado = (todos[this.email()] ?? []).find((r) => r.numero === numero);
          if (!achado) {
            this.mensagemErro.set('Este monitoramento não foi encontrado.');
            return;
          }
          const r = achado.respostas;
          this.respostas.set({ ...r });
          this.empresa.set({
            usuario_email: this.email(),
            status_questionario: 'aprovado',
            nome_negocio: texto(r['startup']),
            nome_proponente: texto(r['proponente']),
          });
          this.cnpj.set(texto(r['cnpj']));
          this.numeroMonitoramento.set(achado.numero);
          this.enviadoEm.set(new Date(achado.enviado_em).toLocaleDateString('pt-BR'));
          this.enviadoPor.set(achado.enviado_por);
          // A lista do IBGE não é pedida: o município gravado é a única opção.
          const municipio = texto(r['municipio']);
          this.municipios.set(municipio ? [municipio] : []);
        },
        error: (e: ApiError) => this.mensagemErro.set(e.message),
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
          this.preencher('municipio', escolher);
        },
        error: () => {
          this.carregandoMunicipios.set(false);
          this.erroMunicipio.set('Não foi possível carregar os municípios do IBGE. Tente de novo.');
        },
      });
  }

  protected responder(nome: string, valor: Resposta): void {
    this.preencher(nome, valor);
    this.alterado.set(true);
  }

  /** O que a própria tela preenche (plano, conta, IBGE): não conta como mudança. */
  private preencher(nome: string, valor: Resposta): void {
    this.respostas.update((r) => ({ ...r, [nome]: valor }));
  }

  /** O que a pessoa digitou e ainda não foi enviado. */
  temAlteracoes(): boolean {
    return this.alterado() && !this.enviando();
  }

  protected avisarAoFechar(evento: BeforeUnloadEvent): void {
    if (this.temAlteracoes()) {
      evento.preventDefault();
    }
  }

  /** Troca de etapa: sobe suave até o título, que recebe o foco. */
  private mudarEtapa(numero: number): void {
    this.numero.set(numero);
    afterNextRender(
      () => {
        rolarAte(0);
        focarSemRolar(this.host.nativeElement.querySelector('#mon-titulo'));
      },
      { injector: this.injector },
    );
  }

  /** Leva até a primeira pergunta que falta, logo abaixo da trilha grudada. */
  private mostrarPendencia(): void {
    afterNextRender(
      () => {
        const raiz = this.host.nativeElement;
        // Escolhas marcam o grupo (`.mon-invalido`); texto e lista, o próprio campo.
        const erro = raiz.querySelector('.mon-cartao .mon-invalido, .mon-cartao .campo-invalido');
        const alvo = erro?.classList.contains('campo-invalido')
          ? (erro.closest('.form-group') ?? erro)
          : erro;
        if (alvo) {
          rolarAteCampo(alvo, raiz.querySelector('.quest-topo'));
        } else {
          rolarAte(0);
        }
      },
      { injector: this.injector },
    );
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
    if (numero !== this.numero()) {
      this.mudarEtapa(numero);
    }
  }

  protected voltar(): void {
    this.mudarEtapa(Math.max(1, this.numero() - 1));
  }

  /** Confere tudo e pede a confirmação: o envio não tem desfazer. */
  protected enviar(): void {
    const atual = this.numero();
    this.tentadas.update((s) => new Set(s).add(atual));
    if (this.enviando()) {
      return;
    }
    if (this.completas().some((ok) => !ok)) {
      this.mostrarPendencia();
      return;
    }
    this.confirmandoEnvio.set(true);
  }

  protected cancelarEnvio(): void {
    if (this.confirmandoEnvio() && !this.enviando()) {
      this.confirmandoEnvio.set(false);
    }
  }

  /** Grava o monitoramento; volta para a tabela, que já mostra a contagem nova. */
  protected confirmarEnvio(): void {
    if (this.enviando()) {
      return;
    }
    const empresa = this.empresa();
    const autor = this.user()?.email ?? '';
    // O que veio do plano vai junto: o registro se lê sozinho, mesmo se o plano mudar.
    const respostas = {
      ...this.respostas(),
      startup: empresa?.nome_negocio ?? '',
      proponente: empresa?.nome_proponente ?? '',
      cnpj: this.cnpj(),
    };
    this.enviando.set(true);
    this.erroEnvio.set('');
    this.monitoramento
      .registrar(this.email(), respostas, autor)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.alterado.set(false);
          this.confirmandoEnvio.set(false);
          this.toast.sucesso(`${r.numero}º monitoramento registrado.`);
          void this.router.navigate([APP_ROUTES.monitoramento]);
        },
        error: (e: ApiError) => {
          this.enviando.set(false);
          this.confirmandoEnvio.set(false);
          this.erroEnvio.set(e.message);
        },
      });
  }

  protected avancar(): void {
    const atual = this.numero();
    if (this.ehUltima()) {
      return;
    }
    // Leitura não valida: registro antigo pode não ter campo que nasceu depois.
    if (this.leitura()) {
      this.mudarEtapa(atual + 1);
      return;
    }
    this.tentadas.update((s) => new Set(s).add(atual));
    if (!this.completas()[atual - 1]) {
      this.mostrarPendencia();
      return;
    }
    this.mudarEtapa(atual + 1);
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
