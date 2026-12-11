import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { RouterLink } from '@angular/router';

import { APP_ROUTES } from '../../core/constants/app-constants';
import { ApiError, SessionUser } from '../../core/models/auth';
import {
  CLASSE_SITUACAO,
  IncubadoResumo,
  ROTULO_SITUACAO,
  SituacaoIncubacao,
} from '../../core/models/incubado';
import { PlanoResumo } from '../../core/models/plano';
import { ROTULO_STATUS } from '../../core/models/questionario';
import { Auth } from '../../core/services/auth';
import { IncubadosService } from '../../core/services/incubados';
import { PlanosService } from '../../core/services/planos';
import { ToastService } from '../../core/services/toast';
import { Icone } from '../../shared/components/icone/icone';
import { Paginacao } from '../../shared/components/paginacao/paginacao';
import { Painel } from '../../shared/components/painel/painel';

/** Incubados por página — o mesmo número das outras listagens. */
const POR_PAGINA = 10;

const SITUACOES: readonly SituacaoIncubacao[] = ['ativo', 'concluido', 'desistente'];

const FILTROS: readonly { valor: SituacaoIncubacao | 'todos'; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  ...SITUACOES.map((valor) => ({ valor, rotulo: ROTULO_SITUACAO[valor] })),
];

interface Linha extends IncubadoResumo {
  readonly nome: string;
  readonly negocio: string;
  readonly rotuloSituacao: string;
  readonly classeSituacao: string;
  readonly rotuloPlano: string;
  readonly classePlano: string;
  readonly rotaPlano: string;
}

/**
 * Painel do colaborador: todos os incubados (não só os de um consultor), com a
 * situação no programa e o estado do plano, e a troca de situação.
 */
@Component({
  selector: 'app-incubados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Painel, Icone, Paginacao, ReactiveFormsModule, RouterLink],
  templateUrl: './incubados.html',
  styleUrl: './incubados.scss',
  host: { '(document:keydown.escape)': 'fecharModal()' },
})
export class Incubados implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly incubados = inject(IncubadosService);
  private readonly planos = inject(PlanosService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly carregando = signal(true);
  protected readonly mensagemErro = signal('');
  protected readonly filtros = FILTROS;
  protected readonly filtro = signal<SituacaoIncubacao | 'todos'>('todos');
  protected readonly busca = this.fb.nonNullable.control('');
  private readonly termo = signal('');
  /** Há filtro aplicado: a barra ganha o fundo verde e o Limpar aparece. */
  protected readonly filtrado = computed(() => !!this.termo().trim());
  private readonly resumos = signal<IncubadoResumo[]>([]);
  /** Nome e negócio vêm da etapa 1 do plano; o painel do backend só traz o e-mail. */
  private readonly nomes = signal(new Map<string, PlanoResumo>());

  /** Nenhum incubado no servidor — diferente de "nenhum neste filtro". */
  protected readonly semNinguem = computed(() => !this.resumos().length);

  protected readonly situacoes = SITUACOES.map((valor) => ({
    valor,
    rotulo: ROTULO_SITUACAO[valor],
  }));

  /** O incubado cuja situação está sendo trocada; nulo = modal fechada. */
  protected readonly alterando = signal<IncubadoResumo | null>(null);
  protected readonly novaSituacao = this.fb.nonNullable.control<SituacaoIncubacao>('ativo');
  protected readonly salvando = signal(false);
  protected readonly erroModal = signal('');

  protected readonly porPagina = POR_PAGINA;
  protected readonly pagina = signal(1);

  protected readonly linhas = computed<Linha[]>(() => {
    const termo = this.termo().trim().toLowerCase();
    const filtro = this.filtro();
    const nomes = this.nomes();
    return this.resumos()
      .filter((i) => filtro === 'todos' || i.situacao === filtro)
      .map((i) => ({
        ...i,
        nome: nomes.get(i.email)?.nome_proponente || '',
        negocio: nomes.get(i.email)?.nome_negocio || '',
        rotuloSituacao: ROTULO_SITUACAO[i.situacao],
        classeSituacao: CLASSE_SITUACAO[i.situacao],
        rotuloPlano: ROTULO_STATUS[i.status_questionario],
        classePlano: `selo selo--${i.status_questionario}`,
        rotaPlano: APP_ROUTES.planoDoIncubado(i.email),
      }))
      .filter((i) => !termo || `${i.nome} ${i.negocio} ${i.email}`.toLowerCase().includes(termo));
  });

  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.linhas().length / POR_PAGINA)),
  );

  protected readonly paginaAtual = computed(() => Math.min(this.pagina(), this.totalPaginas()));

  protected readonly linhasPaginadas = computed(() => {
    const inicio = (this.paginaAtual() - 1) * POR_PAGINA;
    return this.linhas().slice(inicio, inicio + POR_PAGINA);
  });

  /** Gravar a mesma situação não muda nada: o botão só libera com uma diferente. */
  private readonly escolhida = signal<SituacaoIncubacao>('ativo');
  protected readonly semMudanca = computed(() => this.escolhida() === this.alterando()?.situacao);

  /** Aplica a busca: no botão Filtrar ou no Enter, como na Auditoria. */
  protected filtrar(evento?: Event): void {
    evento?.preventDefault();
    this.termo.set(this.busca.value);
    this.pagina.set(1);
  }

  protected limparFiltros(): void {
    this.busca.setValue('');
    this.filtrar();
  }

  ngOnInit(): void {
    this.novaSituacao.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.escolhida.set(v));

    this.auth
      .me()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.user.set(user);
          this.buscar();
        },
        error: () => this.carregando.set(false),
      });
  }

  protected trocarFiltro(valor: SituacaoIncubacao | 'todos'): void {
    this.filtro.set(valor);
    this.pagina.set(1);
  }

  protected irParaPagina(n: number): void {
    this.pagina.set(Math.min(Math.max(1, n), this.totalPaginas()));
  }

  protected abrirModal(incubado: IncubadoResumo): void {
    this.erroModal.set('');
    this.novaSituacao.setValue(incubado.situacao);
    this.escolhida.set(incubado.situacao);
    this.alterando.set(incubado);
  }

  protected fecharModal(): void {
    if (!this.salvando()) {
      this.alterando.set(null);
    }
  }

  protected salvar(): void {
    const alvo = this.alterando();
    const situacao = this.novaSituacao.value;
    if (!alvo || situacao === alvo.situacao) {
      return;
    }
    this.salvando.set(true);
    this.erroModal.set('');
    this.incubados
      .alterarSituacao(alvo.email, situacao)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resposta) => {
          // A lista local troca só a linha: não vale reler tudo por uma situação.
          this.resumos.update((lista) =>
            lista.map((i) =>
              i.email === resposta.email ? { ...i, situacao: resposta.situacao } : i,
            ),
          );
          this.salvando.set(false);
          this.alterando.set(null);
          this.toast.sucesso(
            `Situação de ${resposta.email} alterada para ${ROTULO_SITUACAO[resposta.situacao]}.`,
          );
        },
        error: (err: ApiError) => {
          this.salvando.set(false);
          this.erroModal.set(err.message);
        },
      });
  }

  private buscar(): void {
    this.carregando.set(true);
    this.mensagemErro.set('');
    this.incubados
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.resumos.set([...lista].sort((a, b) => a.email.localeCompare(b.email)));
          this.carregando.set(false);
          this.buscarNomes(lista.map((i) => i.email));
        },
        error: (err: ApiError) => {
          this.resumos.set([]);
          this.carregando.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  /** O nome é conforto: sem os planos, a linha mostra o e-mail. */
  private buscarNomes(emails: string[]): void {
    this.planos
      .resumosDe(emails)
      .pipe(
        catchError(() => of(new Map<string, PlanoResumo>())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((mapa) => this.nomes.set(mapa));
  }
}
