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
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { APP_ROUTES } from '../../core/constants/app-constants';
import { ApiError, SessionUser } from '../../core/models/auth';
import { PlanoResumo } from '../../core/models/plano';
import { Auth } from '../../core/services/auth';
import { PlanosService } from '../../core/services/planos';
import {
  MonitoramentoService,
  RegistrosPorEmpresa,
  TOTAL_MONITORAMENTOS,
} from '../../core/services/monitoramento';
import { UsuariosService } from '../../core/services/usuarios';
import { Icone } from '../../shared/components/icone/icone';
import { Painel } from '../../shared/components/painel/painel';

interface LinhaMonitoramento {
  readonly email: string;
  readonly negocio: string;
  readonly responsavel: string;
  readonly rota: string;
  /** Feitos de 1 a 6. */
  readonly feitos: number;
  /** Data do último enviado, já formatada; vazio se nenhum. */
  readonly ultimo: string;
  readonly completo: boolean;
  /** Um selo por monitoramento do programa; o enviado leva a rota de leitura e a data. */
  readonly marcas: readonly { numero: number; rota: string | null; data: string }[];
  readonly proximo: number;
}

/**
 * A tabela de monitoramentos: uma linha por empresa com plano aprovado (quem está
 * incubado). "Registrar" abre o próximo para preencher; cada selo enviado abre
 * aquele registro só para leitura; a contagem vem do documento
 * único de monitoramento (`MonitoramentoService`).
 */
@Component({
  selector: 'app-monitoramento',
  imports: [Painel, Icone, RouterLink],
  templateUrl: './monitoramento.html',
  styleUrl: './monitoramento.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Monitoramento implements OnInit {
  private readonly auth = inject(Auth);
  private readonly planos = inject(PlanosService);
  private readonly usuarios = inject(UsuariosService);
  private readonly monitoramento = inject(MonitoramentoService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly carregando = signal(true);
  protected readonly mensagemErro = signal('');
  protected readonly busca = signal('');
  /** Há filtro aplicado: a barra ganha o fundo verde e o Limpar aparece. */
  protected readonly filtrado = computed(() => !!this.busca().trim());
  private readonly empresas = signal<readonly PlanoResumo[]>([]);
  private readonly registros = signal<RegistrosPorEmpresa>({});

  protected readonly linhas = computed<LinhaMonitoramento[]>(() => {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    const registros = this.registros();
    return this.empresas()
      .map((p) => {
        const lista = registros[p.usuario_email] ?? [];
        const feitos = Math.min(lista.length, TOTAL_MONITORAMENTOS);
        const ultimo = lista.at(-1)?.enviado_em;
        return {
          email: p.usuario_email,
          negocio: p.nome_negocio || 'Empresa sem nome',
          responsavel: p.nome_proponente || '—',
          rota: APP_ROUTES.monitoramentoDe(p.usuario_email),
          feitos,
          ultimo: ultimo ? new Date(ultimo).toLocaleDateString('pt-BR') : '',
          completo: feitos >= TOTAL_MONITORAMENTOS,
          marcas: Array.from({ length: TOTAL_MONITORAMENTOS }, (_, i) => {
            const r = lista.find((x) => x.numero === i + 1);
            return {
              numero: i + 1,
              rota: r ? APP_ROUTES.monitoramentoVer(p.usuario_email, r.numero) : null,
              data: r ? new Date(r.enviado_em).toLocaleDateString('pt-BR') : '',
            };
          }),
          proximo: feitos + 1,
        };
      })
      .filter(
        (l) =>
          !termo ||
          [l.negocio, l.responsavel, l.email].some((t) =>
            t.toLocaleLowerCase('pt-BR').includes(termo),
          ),
      )
      .sort((a, b) => a.negocio.localeCompare(b.negocio, 'pt-BR'));
  });

  ngOnInit(): void {
    this.auth
      .me()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (u) => this.user.set(u),
        error: () => {
          this.auth.clearSession();
          void this.router.navigate([APP_ROUTES.login]);
        },
      });

    // Só quem ainda é incubado: plano de conta apagada ou que trocou de papel fica de fora.
    forkJoin([
      this.planos.listar('aprovado'),
      this.usuarios.listar(),
      this.monitoramento.registros(),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([planos, contas, registros]) => {
          this.registros.set(registros);
          const incubados = new Set(contas.filter((c) => c.is_incubado).map((c) => c.email));
          this.empresas.set(planos.filter((p) => incubados.has(p.usuario_email)));
          this.carregando.set(false);
        },
        error: (e: ApiError) => {
          this.mensagemErro.set(e.message);
          this.carregando.set(false);
        },
      });
  }

  /** O que está digitado, antes de Filtrar. */
  protected readonly rascunho = signal('');

  protected digitar(evento: Event): void {
    this.rascunho.set((evento.target as HTMLInputElement).value);
  }

  /** Aplica a busca: no botão Filtrar ou no Enter, como na Auditoria. */
  protected filtrar(evento?: Event): void {
    evento?.preventDefault();
    this.busca.set(this.rascunho());
  }

  protected limparFiltros(): void {
    this.rascunho.set('');
    this.filtrar();
  }
}
