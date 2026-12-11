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
import { UsuariosService } from '../../core/services/usuarios';
import { Icone } from '../../shared/components/icone/icone';
import { Painel } from '../../shared/components/painel/painel';

/** O programa prevê seis monitoramentos semestrais por empresa. */
const TOTAL_MONITORAMENTOS = 6;

interface LinhaMonitoramento {
  readonly email: string;
  readonly negocio: string;
  readonly responsavel: string;
  readonly rota: string;
  /** Feitos de 1 a 6 — sempre 0 enquanto a API não grava monitoramento. */
  readonly feitos: number;
  readonly marcas: readonly boolean[];
  readonly proximo: number;
}

/**
 * A tabela de monitoramentos: uma linha por empresa com plano aprovado (quem está
 * incubado). Clicar abre o formulário da empresa. Sem rota de monitoramento na
 * API, a contagem é 0 para todas — nada de número inventado.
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
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly carregando = signal(true);
  protected readonly mensagemErro = signal('');
  protected readonly busca = signal('');
  /** Há filtro aplicado: a barra ganha o fundo verde e o Limpar aparece. */
  protected readonly filtrado = computed(() => !!this.busca().trim());
  private readonly empresas = signal<readonly PlanoResumo[]>([]);

  protected readonly linhas = computed<LinhaMonitoramento[]>(() => {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    return this.empresas()
      .map((p) => {
        const feitos = 0;
        return {
          email: p.usuario_email,
          negocio: p.nome_negocio || 'Empresa sem nome',
          responsavel: p.nome_proponente || '—',
          rota: APP_ROUTES.monitoramentoDe(p.usuario_email),
          feitos,
          marcas: Array.from({ length: TOTAL_MONITORAMENTOS }, (_, i) => i < feitos),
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
    forkJoin([this.planos.listar('aprovado'), this.usuarios.listar()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([planos, contas]) => {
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
