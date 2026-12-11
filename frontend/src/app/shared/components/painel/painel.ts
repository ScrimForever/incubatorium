import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { APP_ROUTES, ROLE_LABEL } from '../../../core/constants/app-constants';
import { Role, SessionUser } from '../../../core/models/auth';
import { BotaoSair } from '../botao-sair/botao-sair';
import { Icone, IconeNome } from '../icone/icone';

/** Uma entrada do menu lateral. */
interface ItemMenu {
  readonly rotulo: string;
  readonly icone: IconeNome;
  /** Definida quando o módulo existe. Sem rota, o item entra cadeado. */
  readonly rota?: string;
  /** O que falta no backend. Vazio quando o item está disponível. */
  readonly pendencia: string;
}

const bloqueado = (rotulo: string, icone: IconeNome, pendencia: string): ItemMenu => ({
  rotulo,
  icone,
  pendencia,
});

const SEM_AGENDA = 'aguarda os endpoints de agenda';

/**
 * O menu de cada papel. Módulo sem endpoint no backend entra cadeado, com o
 * motivo à vista, em vez de uma tela vazia.
 */
export function menuPara(role: Role): readonly ItemMenu[] {
  const visaoGeral: ItemMenu = {
    rotulo: 'Visão geral',
    icone: 'painel',
    rota: APP_ROUTES.dashboard(role),
    pendencia: '',
  };
  const meuPlano: ItemMenu = {
    rotulo: 'Meu plano',
    icone: 'documento',
    rota: APP_ROUTES.meuPlano,
    pendencia: '',
  };
  const planosDeNegocio: ItemMenu = {
    rotulo: 'Planos de negócio',
    icone: 'documento',
    rota: APP_ROUTES.planosDeNegocio,
    pendencia: '',
  };
  const usuarios: ItemMenu = {
    rotulo: 'Usuários',
    icone: 'equipe',
    rota: APP_ROUTES.usuarios,
    pendencia: '',
  };
  const monitoramento: ItemMenu = {
    rotulo: 'Monitoramento',
    icone: 'painel',
    rota: APP_ROUTES.monitoramento,
    pendencia: '',
  };
  const minhaConta: ItemMenu = {
    rotulo: 'Minha conta',
    icone: 'usuario',
    rota: APP_ROUTES.minhaConta,
    pendencia: '',
  };

  const meusHorarios: ItemMenu = {
    rotulo: 'Meus horários',
    icone: 'relogio',
    rota: APP_ROUTES.meusHorarios,
    pendencia: '',
  };

  const consultorias: ItemMenu = {
    rotulo: 'Consultorias',
    icone: 'agenda',
    rota: APP_ROUTES.consultorias,
    pendencia: '',
  };

  // Avaliador e consultor têm menu curto de propósito: o trabalho deles é ler
  // planos, avaliar e atender. Sem "Visão geral" (o painel não lhes diz nada) e
  // sem item cadeado — módulo que não é deles não precisa nem aparecer negado.
  if (role === 'avaliador') {
    return [planosDeNegocio, consultorias, meusHorarios, minhaConta];
  }

  const porPapel: Record<Role, readonly ItemMenu[]> = {
    admin: [
      usuarios,
      planosDeNegocio,
      monitoramento,
      { rotulo: 'Auditoria', icone: 'lista', rota: APP_ROUTES.auditoria, pendencia: '' },
      bloqueado('Agenda', 'agenda', SEM_AGENDA),
      bloqueado('Práticas chaves', 'praticas', 'domínio ainda não existe no backend'),
    ],
    // Nunca usado: o `if` acima trata o avaliador antes. O `Record<Role, …>`
    // exige a chave, e deixá-la igual à lista curta evita divergência.
    avaliador: [planosDeNegocio, consultorias, meusHorarios, minhaConta],
    colaborador: [
      { rotulo: 'Incubados', icone: 'equipe', rota: APP_ROUTES.incubados, pendencia: '' },
      bloqueado('Agenda', 'agenda', SEM_AGENDA),
    ],
    incubado: [
      meuPlano,
      bloqueado('Equipe', 'equipe', 'aguarda os endpoints de membros'),
      {
        rotulo: 'Consultorias',
        icone: 'agenda',
        rota: APP_ROUTES.agendarConsultoria,
        pendencia: '',
      },
    ],
  };

  return [visaoGeral, ...porPapel[role], minhaConta];
}

/**
 * Casca das telas internas: menu lateral por papel, barra superior com a
 * identidade e o Sair, e o conteúdo da página projetado no meio.
 */
@Component({
  selector: 'app-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BotaoSair, Icone],
  templateUrl: './painel.html',
  styleUrl: './painel.scss',
})
export class Painel {
  readonly user = input.required<SessionUser>();
  /** Rótulo do item de menu correspondente à página atual. */
  readonly ativo = input('');
  /** Conteúdo sem a largura máxima (painéis embutidos, como o Power BI). */
  readonly largo = input(false);

  protected readonly menuAberto = signal(false);
  protected readonly menu = computed(() => menuPara(this.user().role));
  protected readonly papelRotulo = computed(() => ROLE_LABEL[this.user().role]);

  protected alternarMenu(): void {
    this.menuAberto.set(!this.menuAberto());
  }
}
