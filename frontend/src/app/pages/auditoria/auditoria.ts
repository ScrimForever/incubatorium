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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { ApiError, SessionUser } from '../../core/models/auth';
import {
  EventoAcesso,
  FiltroAcessos,
  ROTULO_EVENTO,
  ROTULO_MOTIVO,
  RegistroAcesso,
  RelatorioAcessos,
} from '../../core/models/auditoria';
import { AuditoriaService } from '../../core/services/auditoria';
import { Auth } from '../../core/services/auth';
import { Icone } from '../../shared/components/icone/icone';
import { Painel } from '../../shared/components/painel/painel';
import { salvarComo } from '../../shared/salvar-como';

/** Registros por página. O backend aceita até 500; 20 cabe numa tela. */
const POR_PAGINA = 20;

const FILTROS: readonly { valor: EventoAcesso | 'todos'; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'login_sucesso', rotulo: 'Logins' },
  { valor: 'login_falha', rotulo: 'Logins recusados' },
  { valor: 'senha_alterada', rotulo: 'Trocas de senha' },
];

const CLASSE_EVENTO: Record<EventoAcesso, string> = {
  login_sucesso: 'selo selo--ok',
  login_falha: 'selo',
  senha_alterada: 'selo selo--neutro',
};

interface Linha extends RegistroAcesso {
  readonly rotuloEvento: string;
  readonly classeEvento: string;
  readonly detalhe: string;
  readonly quando: string;
  readonly navegador: string;
}

/**
 * Histórico de acessos para a coordenação: quem entrou, quem foi recusado e
 * quem trocou a senha, mais recentes primeiro, com os dois relatórios em PDF.
 * A paginação é do servidor, que não diz o total: "Próxima" some quando a
 * página volta incompleta.
 */
@Component({
  selector: 'app-auditoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Painel, Icone, ReactiveFormsModule],
  templateUrl: './auditoria.html',
  styleUrl: './auditoria.scss',
})
export class Auditoria implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly auditoria = inject(AuditoriaService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly carregando = signal(true);
  protected readonly mensagemErro = signal('');
  protected readonly filtros = FILTROS;
  protected readonly evento = signal<EventoAcesso | 'todos'>('todos');
  protected readonly pagina = signal(1);
  private readonly registros = signal<RegistroAcesso[]>([]);

  /** Busca e período só valem ao clicar em Filtrar — cada mudança é uma ida à API. */
  protected readonly form = this.fb.nonNullable.group({ email: '', desde: '', ate: '' });
  private readonly aplicado = signal({ email: '', desde: '', ate: '' });
  /** Há filtro aplicado: a barra ganha o fundo verde e o Limpar aparece. */
  protected readonly filtrado = computed(() =>
    Object.values(this.aplicado()).some((v) => !!v.trim()),
  );

  /** Qual PDF está sendo gerado; o de sucesso passa de 400 KB e demora. */
  protected readonly baixando = signal<RelatorioAcessos | null>(null);
  protected readonly erroRelatorio = signal('');

  protected readonly temAnterior = computed(() => this.pagina() > 1);
  protected readonly temProxima = computed(() => this.registros().length === POR_PAGINA);
  protected readonly faixa = computed(() => {
    const inicio = (this.pagina() - 1) * POR_PAGINA;
    return `${inicio + 1}–${inicio + this.registros().length}`;
  });

  protected readonly linhas = computed<Linha[]>(() =>
    this.registros().map((r) => ({
      ...r,
      rotuloEvento: ROTULO_EVENTO[r.evento],
      classeEvento: CLASSE_EVENTO[r.evento],
      detalhe: detalheDe(r),
      quando: dataHora(r.criado_em),
      navegador: navegadorDe(r.user_agent),
    })),
  );

  ngOnInit(): void {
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

  protected trocarEvento(valor: EventoAcesso | 'todos'): void {
    if (valor !== this.evento()) {
      this.evento.set(valor);
      this.pagina.set(1);
      this.buscar();
    }
  }

  protected filtrar(): void {
    this.aplicado.set(this.form.getRawValue());
    this.pagina.set(1);
    this.buscar();
  }

  protected limpar(): void {
    this.form.reset();
    this.filtrar();
  }

  protected irPara(delta: number): void {
    this.pagina.update((p) => Math.max(1, p + delta));
    this.buscar();
  }

  protected baixar(tipo: RelatorioAcessos): void {
    this.baixando.set(tipo);
    this.erroRelatorio.set('');
    this.auditoria
      .relatorio(tipo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pdf) => {
          salvarComo(pdf, `${tipo}-${new Date().toISOString().slice(0, 10)}.pdf`);
          this.baixando.set(null);
        },
        error: (err: ApiError) => {
          this.baixando.set(null);
          this.erroRelatorio.set(err.message);
        },
      });
  }

  private buscar(): void {
    this.carregando.set(true);
    this.mensagemErro.set('');
    this.auditoria
      .acessos(this.filtroAtual())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.registros.set(lista);
          this.carregando.set(false);
        },
        error: (err: ApiError) => {
          this.registros.set([]);
          this.carregando.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  private filtroAtual(): FiltroAcessos {
    const { email, desde, ate } = this.aplicado();
    const evento = this.evento();
    return {
      email: email.trim() || undefined,
      evento: evento === 'todos' ? undefined : evento,
      desde: desde ? inicioDoDia(desde, 0) : undefined,
      // O `ate` da API é exclusivo: o dia escolhido entra inteiro.
      ate: ate ? inicioDoDia(ate, 1) : undefined,
      limite: POR_PAGINA,
      deslocamento: (this.pagina() - 1) * POR_PAGINA,
    };
  }
}

/** Meia-noite local do dia `AAAA-MM-DD` (mais `dias`), em ISO com fuso. */
function inicioDoDia(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString();
}

function detalheDe(r: RegistroAcesso): string {
  const motivo = r.motivo ? ROTULO_MOTIVO[r.motivo] : '';
  if (r.motivo === 'administrador' && r.autor_email) {
    return `${motivo} (${r.autor_email})`;
  }
  return motivo;
}

function dataHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
}

/** O user-agent inteiro não diz nada a quem lê; o nome do navegador basta. */
export function navegadorDe(ua: string | null): string {
  if (!ua) {
    return '';
  }
  const conhecidos: [RegExp, string][] = [
    [/Edg\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Firefox\//, 'Firefox'],
    [/Chrome\//, 'Chrome'],
    [/Safari\//, 'Safari'],
    [/curl\//, 'curl'],
    [/python|httpx|aiohttp/i, 'Script'],
  ];
  return conhecidos.find(([re]) => re.test(ua))?.[1] ?? 'Outro';
}
