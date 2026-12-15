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
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { cnpjValidator } from '../../shared/validators/cnpj';
import { Router, RouterLink } from '@angular/router';
import { QuillEditorComponent, type ContentChange } from 'ngx-quill';
import type Quill from 'quill';
import { forkJoin } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import { Painel } from '../../shared/components/painel/painel';

import { APP_ROUTES, UFS } from '../../core/constants/app-constants';
import { destinoPara } from '../../core/guards/plano-guard';
import { ApiError, SessionUser } from '../../core/models/auth';
import { LocalidadesService } from '../../core/services/localidades';
import {
  AjusteEtapa,
  Anexo,
  CLASSE_NOTA,
  ChaveEtapa,
  DecisaoPlano,
  ETAPAS_COM_AJUSTE,
  EXTENSOES_ANEXO,
  JsonQuestionario,
  MAXIMO_ANEXOS_POR_ETAPA,
  MembroEquipe,
  NUMEROS_ETAPA,
  Avaliacao,
  NumeroEtapa,
  ROTULO_NOTA,
  ROTULO_STATUS,
  StatusQuestionario,
  TAMANHO_MAXIMO_ANEXO,
  documentoVazio,
  Titulacao,
} from '../../core/models/questionario';
import { ArquivosService } from '../../core/services/arquivos';
import { Auth } from '../../core/services/auth';
import { PlanosService } from '../../core/services/planos';
import { UsuariosService } from '../../core/services/usuarios';
import {
  QuestionarioService,
  emPreenchimento,
  etapaAcessivel,
  etapaCompleta,
  etapaParaRetomar,
  etapasComAjuste,
  progresso,
} from '../../core/services/questionario';
import { CampoSugestoes } from '../../shared/components/campo-sugestoes/campo-sugestoes';
import { Icone } from '../../shared/components/icone/icone';
import { TopoSessao } from '../../shared/components/topo-sessao/topo-sessao';
import { ImprimirPlano } from '../../shared/components/imprimir-plano/imprimir-plano';
import { DesignarAvaliadoresModal } from '../../shared/components/designar-avaliadores-modal/designar-avaliadores-modal';
import { VisualizadorArquivo } from '../../shared/components/visualizador-arquivo/visualizador-arquivo';
import { formatarCep, Mascara, mascararValorSalvo } from '../../shared/directives/mascara';
import { focarSemRolar, rolarAte, rolarAteCampo } from '../../shared/rolagem/rolagem';
import { ComAlteracoes } from '../../core/guards/saida-guard';
import { salvarComo } from '../../shared/salvar-como';
import {
  acessibilizarEditor,
  manterMenusNaTela,
  valorDoEditor,
} from '../../shared/editor/editor-config';
import { formatarQuando } from '../../shared/data-hora';
import { textoParaHtml } from '../../shared/editor/texto-para-html';
import {
  CAMPOS_ETAPA_1,
  CampoTexto,
  ETAPAS,
  Etapa,
  FORMACOES,
  ROTULO_CURTO,
  ROTULO_TITULACAO,
  TITULACOES_SELECIONAVEIS,
  etapaPorNumero,
} from './etapas';
import { ToastService } from '../../core/services/toast';

/** O que a modal de confirmação vai remover, já com o texto da pergunta. */
interface Remocao {
  readonly titulo: string;
  /** Pergunta dividida em volta do nome, que aparece em negrito; `depois` traz o espaço inicial. */
  readonly antes: string;
  readonly nome: string;
  readonly depois: string;
  readonly remover: () => void;
}

/** Um passo na trilha de bolinhas do topo. */
interface Passo {
  readonly numero: NumeroEtapa;
  /** Rótulo curto da pílula, e o nome acessível ("5. Produto") que não some com ele. */
  readonly rotulo: string;
  readonly nome: string;
  readonly completa: boolean;
  /** Etapa com ajuste pedido por quem avalia: a pílula fica vermelha. */
  readonly ajuste: boolean;
  readonly acessivel: boolean;
  readonly atual: boolean;
}

/**
 * Questionário Plano de Negócios, em tela cheia e sem menu. O estado é um
 * documento só (`json_questionario`), com uma entrada por aba de "1" a "9";
 * toda gravação manda o documento inteiro, porque o `PUT` substitui o JSON.
 */
@Component({
  selector: 'app-questionario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    QuillEditorComponent,
    Icone,
    TopoSessao,
    RouterLink,
    VisualizadorArquivo,
    ImprimirPlano,
    DesignarAvaliadoresModal,
    Mascara,
    CampoSugestoes,
    Painel,
    NgTemplateOutlet,
  ],
  templateUrl: './questionario.html',
  styleUrl: './questionario.scss',
  host: {
    '(document:keydown.escape)': 'fecharDialogos()',
    '(window:beforeunload)': 'avisarAoFechar($event)',
  },
})
export class Questionario implements OnInit, ComAlteracoes {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly usuarios = inject(UsuariosService);
  private readonly toast = inject(ToastService);
  private readonly service = inject(QuestionarioService);
  private readonly arquivos = inject(ArquivosService);
  private readonly planos = inject(PlanosService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * `'edicao'` (padrão): o incubado preenche o próprio plano. `'avaliacao'`: a mesma
   * tela bloqueada para edição, com o card de nota por etapa. Vem do `data.modo` da rota.
   */
  readonly modo = input<'edicao' | 'avaliacao' | 'leitura'>('edicao');
  /** No modo avaliação, o e-mail do dono do plano (`:email` da rota). */
  readonly email = input('');
  /** O `accept` dos seletores de anexo: a lista do backend, para o navegador já filtrar. */
  protected readonly tiposAceitos = EXTENSOES_ANEXO.join(',');
  /**
   * `'leitura'` é o próprio incubado relendo o plano já enviado (`/meu-plano`): a
   * mesma tela travada da avaliação, com as notas à vista e nada para gravar.
   */
  protected readonly ehProprio = computed(() => this.modo() === 'leitura');
  // Comparação positiva: rota sem `data.modo` entrega `undefined`, não o padrão.
  protected readonly ehAvaliacao = computed(
    () => this.modo() === 'avaliacao' || this.modo() === 'leitura',
  );
  protected readonly voltarLista = computed(() =>
    this.ehColaborador() ? APP_ROUTES.incubados : APP_ROUTES.planosDeNegocio,
  );

  protected readonly user = signal<SessionUser | null>(null);
  protected readonly json = signal<JsonQuestionario>(documentoVazio());
  protected readonly carregado = signal(false);
  protected readonly numero = signal<NumeroEtapa>(1);
  protected readonly salvando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly mensagemErro = signal('');
  protected readonly mensagemSucesso = signal('');
  protected readonly membroAberto = signal(false);
  /** O membro aberto na modal para edição; `null` quando ela cadastra um novo. */
  protected readonly membroEditando = signal<MembroEquipe | null>(null);
  /** Membro ou anexo à espera da confirmação de remoção. */
  protected readonly remocao = signal<Remocao | null>(null);
  /** Etapa 9 completa na tela, esperando o "sim" antes de ir para análise. */
  protected readonly confirmandoEnvio = signal(false);
  /** Anexo aberto no modal de pré-visualização; `null` quando fechado. */
  protected readonly arquivoPreview = signal<Anexo | null>(null);
  /** A etapa de onde o anexo aberto veio — a rota de download precisa da aba. */
  private readonly abaPreview = signal<NumeroEtapa>(6);
  /**
   * Conteúdo do anexo aberto, para a modal desenhar o arquivo de verdade. Fica
   * `null` enquanto baixa, quando falha e sempre no modo avaliação.
   */
  protected readonly conteudoPreview = signal<Blob | null>(null);
  protected readonly baixandoPreview = signal(false);
  protected readonly erroPreview = signal('');
  /**
   * Os campos vazios só ficam vermelhos depois de tentar avançar; antes, a etapa
   * recém-aberta apareceria toda em erro. A borda por `:focus`/`blur` é do CSS.
   */
  protected readonly tentouAvancar = signal(false);

  protected readonly form = signal<FormGroup>(this.fb.group({}));

  // ----- avaliação (só no modo 'avaliacao') -----

  protected readonly valores: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
  protected readonly rotuloNota = ROTULO_NOTA;
  protected readonly classeNota = CLASSE_NOTA;
  /** Rascunho local da nota por etapa, antes de gravar. */
  protected readonly escolhido = signal<Record<string, 1 | 2 | 3 | 4 | 5 | null>>({});
  protected readonly comentario = signal<Record<string, string>>({});
  /** Etapa cuja nota está sendo gravada (separado do `salvando` do documento). */
  protected readonly salvandoNota = signal<NumeroEtapa | null>(null);
  /** Etapa cuja nota já gravada foi reaberta para edição. */
  protected readonly editandoNota = signal<NumeroEtapa | null>(null);

  /** A minha avaliação em cada etapa, para o card abrir preenchido. */
  protected readonly minhas = computed<Map<string, Avaliacao>>(() => {
    const email = this.user()?.email;
    const json = this.json();
    const minhas = new Map<string, Avaliacao>();
    for (const numero of NUMEROS_ETAPA) {
      const chave = String(numero);
      const avaliacao = json[chave as ChaveEtapa].avaliacao;
      if (avaliacao && avaliacao.avaliador === email) {
        minhas.set(chave, avaliacao);
      }
    }
    return minhas;
  });

  /** A minha avaliação da etapa aberta, quando já gravada. */
  protected readonly minhaDaEtapa = computed<Avaliacao | null>(
    () => this.minhas().get(String(this.numero())) ?? null,
  );

  /**
   * O formulário aparece quando ainda não avaliei esta etapa ou quando pedi para
   * editar; com nota gravada e fora da edição, o card mostra só a leitura.
   */
  protected readonly formularioAberto = computed(
    () =>
      // A coordenação decide e o colaborador acompanha: para eles o card é leitura.
      !this.ehLeitor() &&
      !this.ehProprio() &&
      !this.etapaBloqueada() &&
      (this.minhaDaEtapa() === null || this.editandoNota() === this.numero()),
  );

  /** Reabre a própria nota para edição, já preenchida com o que foi gravado. */
  protected editarNota(): void {
    this.editandoNota.set(this.numero());
    setTimeout(() => {
      document
        .querySelector<HTMLElement>('.aval-card')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  /** Desiste da edição: o rascunho vai fora e a nota gravada volta à leitura. */
  protected cancelarEdicao(): void {
    const numero = this.numero();
    this.escolhido.set(semEtapa(this.escolhido(), numero));
    this.comentario.set(semEtapa(this.comentario(), numero));
    this.editandoNota.set(null);
  }

  /** A nota desta etapa: a minha, ou a de quem avaliou antes — a etapa tem uma só. */
  protected readonly notaDaEtapa = computed<Avaliacao | null>(
    () => this.json()[String(this.numero()) as ChaveEtapa].avaliacao,
  );

  /**
   * O que a escala e o campo mostram: o rascunho enquanto edito, a nota gravada
   * quando o card está travado — inclusive a de outro consultor, que não passa
   * pelo rascunho.
   */
  protected readonly valorEmTela = computed<1 | 2 | 3 | 4 | 5 | null>(() =>
    this.formularioAberto() ? this.valorDe(this.numero()) : (this.notaDaEtapa()?.nota ?? null),
  );

  protected readonly textoEmTela = computed(() => {
    if (this.formularioAberto()) {
      return this.textoDe(this.numero());
    }
    const comentario = this.notaDaEtapa()?.comentario ?? '';
    return textoParaHtml(comentario);
  });

  /** Os dois rótulos do card: é por eles que se sabe em que estado ele está. */
  protected readonly rotuloAvaliacao = computed(() => {
    if (this.formularioAberto()) {
      return this.minhaDaEtapa() ? 'Editando sua avaliação' : 'Avaliação';
    }
    // Fora a minha, o rótulo é neutro: quem avaliou vai na assinatura, no
    // rodapé do card, com nome e e-mail — não no título.
    return this.minhaDaEtapa() && !this.ehLeitor() ? 'Sua avaliação' : 'Avaliação';
  });

  protected readonly rotuloComentario = computed(() => {
    if (this.formularioAberto()) {
      return 'Notas e observações';
    }
    return this.minhaDaEtapa() && !this.ehLeitor()
      ? 'Suas notas e observações'
      : 'Notas e observações';
  });

  /** Campo travado e sem texto não é um convite a escrever: é um "não houve". */
  protected readonly placeholderComentario = computed(() => {
    if (this.formularioAberto()) {
      // Trava o campo até escolher uma nota de 1 a 5 (pedido do Scrim, 14/12/2026).
      return this.valorEmTela()
        ? 'Adicione suas notas e observações sobre esta etapa…'
        : 'Dê uma nota de 1 a 5 para liberar este campo.';
    }
    // Etapa sem nota nenhuma não tem comentário "faltando": quem explica é o
    // aviso no rodapé do card.
    return this.notaDaEtapa() ? 'Sem comentário.' : '';
  });

  /**
   * Cada etapa só pode ser avaliada uma vez: nota de outro consultor trava o
   * formulário; o autor continua podendo editar a dele.
   */
  protected readonly etapaBloqueada = computed(() => {
    const avaliacao = this.notaDaEtapa();
    return avaliacao !== null && avaliacao.avaliador !== this.user()?.email;
  });

  // ----- decisão da coordenação (aprovar / devolver) -----

  /** Situação do plano lido, para a barra saber se já houve decisão. */
  protected readonly statusPlano = signal<StatusQuestionario | null>(null);
  /**
   * Já teve avaliadores designados — o status não muda (19/11/2026), só o
   * rótulo do botão e o selo. `GET /usuarios/{email}/plano` não traz
   * `avaliado_admin` (divergência 18, só o `/questionario/todos` tem), então
   * sem ter designado nesta mesma sessão (`designadoNestaSessao`) o único
   * sinal confiável é a própria etapa já ter nota: nota não existe sem
   * designação antes.
   */
  private readonly designadoNestaSessao = signal(false);
  protected readonly jaDesignado = computed(
    () => this.designadoNestaSessao() || this.etapasAvaliadas() > 0,
  );
  /** Nome da conta dona do plano, para o topo da coordenação. */
  protected readonly nomeDono = signal('');
  /**
   * Telefone da conta dona do plano, que só a coordenação consegue ler. Com ele,
   * a etapa 1 mostra o número atual da conta em vez da cópia gravada no plano.
   */
  private readonly telefoneDono = signal('');

  /**
   * Só a coordenação vê o nome no topo e o telefone da conta. Não há `GET` de um usuário só (a rota
   * por e-mail responde `405`), então sai da listagem; falhou, fica só o e-mail.
   */
  private carregarDono(): void {
    if (!this.ehCoordenacao()) {
      return;
    }
    this.usuarios
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (contas) => {
          const dono = contas.find((c) => c.email === this.email());
          this.nomeDono.set(dono?.nome_completo?.trim() ?? '');
          const telefone = mascararValorSalvo('telefone', dono?.telefone ?? '');
          this.telefoneDono.set(telefone);
          // A etapa 1 pode já estar montada com a cópia do plano: troca pelo da conta.
          if (telefone) {
            this.form().get('telefone')?.setValue(telefone);
          }
        },
        error: () => this.nomeDono.set(''),
      });
  }

  /** A modal que envia o plano para os avaliadores está aberta. */
  protected readonly designando = signal(false);

  /**
   * Só a coordenação decide e corrige as respostas do incubado. O backend aceita
   * o consultor na mesma rota; a trava do papel fica no `PlanosService`.
   */
  protected readonly ehCoordenacao = computed(
    () => this.ehAvaliacao() && this.user()?.role === 'admin',
  );

  /**
   * Abriu o plano alheio sem dar nota: a coordenação e o colaborador. Para eles o
   * card é leitura e a trilha marca as etapas avaliadas por qualquer consultor.
   */
  protected readonly ehLeitor = computed(
    () => this.ehAvaliacao() && this.user()?.role !== 'avaliador',
  );

  /** O colaborador chega pela lista de Incubados, e é para lá que volta. */
  protected readonly ehColaborador = computed(() => this.user()?.role === 'colaborador');

  /**
   * Plano aberto por quem avalia ou decide: as respostas do incubado ficam
   * travadas para todos, coordenação inclusive (13/11/2026).
   */
  protected readonly somenteLeitura = computed(() => this.ehAvaliacao());

  /** Quantas das nove etapas já receberam nota, de qualquer avaliador. */
  protected readonly etapasAvaliadas = computed(
    () =>
      NUMEROS_ETAPA.filter((numero) => this.json()[String(numero) as ChaveEtapa].avaliacao !== null)
        .length,
  );

  protected readonly totalEtapas = NUMEROS_ETAPA.length;

  /** Enviar para avaliação: só com o plano aguardando aprovação. As notas vêm depois. */
  protected readonly podeDecidir = computed(() => this.statusPlano() === 'aguardando_aprovacao');

  protected abrirDesignacao(): void {
    this.designando.set(true);
  }

  protected fecharDesignacao(): void {
    this.designando.set(false);
  }

  /** Designou os avaliadores: o status não muda, mas relê o plano mesmo assim. */
  protected designado(): void {
    this.designando.set(false);
    this.toast.sucesso('Avaliadores designados. O plano segue aguardando aprovação.');
    this.designadoNestaSessao.set(true);
    this.carregarParaAvaliacao();
  }

  /** A decisão já tomada, quando houve — quem, quando e por quê. */
  protected readonly decisao = computed<DecisaoPlano | null>(() => this.json().decisao ?? null);

  /** Para o incubado, no formulário: o motivo da devolução que a coordenação reabriu. */
  protected readonly devolucaoAnterior = computed(() => {
    const decisao = this.decisao();
    return !this.ehAvaliacao() && decisao?.status === 'rejeitado' ? decisao : null;
  });

  // ----- reabertura de um plano devolvido (só a coordenação) -----

  protected readonly reabrindo = signal(false);
  protected readonly salvandoReabertura = signal(false);

  protected abrirReabertura(): void {
    this.reabrindo.set(true);
  }

  protected fecharReabertura(): void {
    if (this.reabrindo() && !this.salvandoReabertura()) {
      this.reabrindo.set(false);
    }
  }

  /** O plano volta a `pendente`; o incubado corrige e reenvia para análise. */
  protected confirmarReabertura(): void {
    if (this.salvandoReabertura()) {
      return;
    }
    this.salvandoReabertura.set(true);
    this.limparAvisos();
    this.planos
      .reabrir(this.email())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          this.statusPlano.set(plano.status_questionario);
          this.salvandoReabertura.set(false);
          this.reabrindo.set(false);
          this.toast.sucesso('Plano reaberto. O incubado já pode corrigir e reenviar.');
        },
        error: (err: ApiError) => {
          this.salvandoReabertura.set(false);
          this.reabrindo.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  /**
   * Já designado: o selo mostra isso em vez do status (que o backend não muda,
   * medido em 14/12/2026) — um selo só, o mais correto para o momento.
   */
  protected readonly rotuloStatusPlano = computed(() => {
    if (this.jaDesignado()) {
      return 'Aguardando aprovador';
    }
    const status = this.statusPlano();
    return status ? ROTULO_STATUS[status] : '';
  });

  protected readonly classeStatusPlano = computed(() =>
    this.jaDesignado() ? 'selo selo--neutro' : `selo selo--${this.statusPlano() ?? ''}`,
  );

  // ----- pedido de ajuste por etapa (contrato, Parte 5) -----

  /** O ajuste pedido na etapa aberta, quando houver. */
  protected readonly ajusteDaEtapa = computed<AjusteEtapa | null>(
    () => this.json()[String(this.numero()) as ChaveEtapa].ajuste,
  );

  /** As outras etapas com ajuste, para o incubado saber que não é só esta. */
  protected readonly outrasComAjuste = computed(() => {
    const outras = etapasComAjuste(this.json()).filter((numero) => numero !== this.numero());
    if (!outras.length) {
      return '';
    }
    return `${outras.length === 1 ? 'na etapa' : 'nas etapas'} ${outras.join(', ')}`;
  });

  protected readonly pedindoAjuste = signal(false);
  protected readonly mensagemAjuste = signal('');
  protected readonly salvandoAjuste = signal(false);

  /** Mexeu no campo e o deixou vazio: só então o aviso aparece. */
  protected readonly mexeuAjuste = signal(false);
  /** Segundo passo da modal: revisar o que o incubado vai receber antes de enviar. */
  protected readonly confirmandoAjuste = signal(false);

  /**
   * O avaliador pede ajuste nas etapas 2 a 9, com o plano em análise ou já
   * devolvido por outro ajuste. A coordenação não pede: ela decide. O
   * `PlanosService` repete a regra antes de gravar.
   */
  protected readonly podePedirAjuste = computed(() => {
    const status = this.statusPlano();
    return (
      this.ehAvaliacao() &&
      this.user()?.role === 'avaliador' &&
      ETAPAS_COM_AJUSTE.includes(this.numero()) &&
      (status === 'aguardando_aprovacao' ||
        (status === 'pendente' && etapasComAjuste(this.json()).length > 0))
    );
  });

  protected readonly ajusteValido = computed(() => this.mensagemAjuste().trim().length > 0);

  /** Sugestão de texto para o campo "O que corrigir", diferente por etapa. */
  protected readonly placeholderAjuste = computed(() => {
    const ph: Record<number, string> = {
      2: 'Ex.: detalhe melhor o bloco de proposta de valor do Canvas.',
      3: 'Ex.: inclua os pontos-chave de diferenciação no Sumário.',
      4: 'Ex.: descreva a experiência do responsável pelo financeiro.',
      5: 'Ex.: especifique o diferencial do Produto frente aos concorrentes.',
      6: 'Ex.: adicione dados de tamanho e crescimento do mercado-alvo.',
      7: 'Ex.: detalhe os canais de aquisição de clientes no plano de Marketing.',
      8: 'Ex.: descreva a infraestrutura necessária nos primeiros 12 meses.',
      9: 'Ex.: preencha as projeções de receita para os 3 primeiros anos.',
    };
    return ph[this.numero()] ?? 'Ex.: descreva o que precisa ser corrigido nesta etapa.';
  });

  /** Abre a modal; com ajuste já pedido nesta etapa, ele vem para ser reescrito. */
  protected abrirAjuste(): void {
    this.mensagemAjuste.set(this.ajusteDaEtapa()?.mensagem ?? '');
    this.mexeuAjuste.set(false);
    this.confirmandoAjuste.set(false);
    this.pedindoAjuste.set(true);
  }

  protected fecharAjuste(): void {
    if (this.pedindoAjuste() && !this.salvandoAjuste()) {
      this.pedindoAjuste.set(false);
    }
  }

  protected escreverAjuste(evento: Event): void {
    this.mensagemAjuste.set((evento.target as HTMLTextAreaElement).value);
    this.mexeuAjuste.set(true);
  }

  /** Do texto para a revisão: o envio só sai depois do "Confirmar". */
  protected revisarAjuste(): void {
    if (this.ajusteValido()) {
      this.confirmandoAjuste.set(true);
    } else {
      this.mexeuAjuste.set(true);
    }
  }

  protected voltarAoTextoAjuste(): void {
    this.confirmandoAjuste.set(false);
  }

  /** Envia o pedido. Quem pediu e quando o `PlanosService` tira da sessão. */
  protected confirmarAjuste(): void {
    if (!this.ajusteValido() || !this.confirmandoAjuste() || this.salvandoAjuste()) {
      return;
    }
    this.salvandoAjuste.set(true);
    this.limparAvisos();
    this.planos
      .pedirAjuste(this.email(), { aba: this.numero(), mensagem: this.mensagemAjuste().trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          this.statusPlano.set(plano.status_questionario);
          this.salvandoAjuste.set(false);
          this.pedindoAjuste.set(false);
          this.toast.sucesso('Pedido de ajuste enviado. O plano voltou para o incubado.');
        },
        error: (err: ApiError) => {
          this.salvandoAjuste.set(false);
          this.pedindoAjuste.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  /** Data e hora da nota: a hora importa porque a etapa pode ser regravada no mesmo dia. */
  protected readonly dataNota = formatarQuando;

  /** Etapa cuja saída está pendente de confirmação (rascunho não salvo). */
  protected readonly saidaPendente = signal<NumeroEtapa | null>(null);

  private readonly trilha = viewChild<ElementRef<HTMLElement>>('trilha');

  /* A trilha rola na horizontal quando as nove abas não cabem; a medida sai depois
     da renderização, e rola só a trilha porque `scrollIntoView` arrastava a página. */
  private readonly seguirPassoAtual = effect(() => {
    const numero = this.numero();
    const nav = this.trilha()?.nativeElement;
    if (!nav) {
      return;
    }
    afterNextRender(
      () => {
        const passo = nav.querySelector<HTMLElement>(`[data-passo='${numero}']`);
        if (!passo || nav.scrollWidth <= nav.clientWidth) {
          return;
        }
        const deslocamento = passo.getBoundingClientRect().left - nav.getBoundingClientRect().left;
        nav.scrollTo({
          left: nav.scrollLeft + deslocamento - (nav.clientWidth - passo.offsetWidth) / 2,
        });
      },
      { injector: this.injector },
    );
  });

  protected readonly etapa = computed<Etapa>(() => etapaPorNumero(this.numero()));
  /** Etapa de campo único e obrigatório: o asterisco vai no título, que é o rótulo dele. */
  protected readonly tituloObrigatorio = computed(() =>
    this.etapa().campos.some((campo) => !campo.rotulo && campo.obrigatorio),
  );
  protected readonly camposEtapa1 = CAMPOS_ETAPA_1;
  protected readonly formacoes = FORMACOES;
  protected readonly titulacoes = TITULACOES_SELECIONAVEIS;
  protected readonly rotuloTitulacao = ROTULO_TITULACAO;

  // ----- etapa 1: município do negócio (UF fixa + municípios do IBGE, CEP opcional) -----
  private readonly localidades = inject(LocalidadesService);
  protected readonly ufs = UFS;
  protected readonly municipioUf = signal('');
  protected readonly municipios = signal<readonly string[]>([]);
  protected readonly carregandoMunicipios = signal(false);
  protected readonly erroMunicipio = signal('');
  protected readonly cep = signal('');
  protected readonly buscandoCep = signal(false);

  protected escolherUf(evento: Event): void {
    const uf = (evento.target as HTMLSelectElement).value;
    this.municipioUf.set(uf);
    this.form().get('municipio_uf')?.setValue(uf);
    this.form().get('municipio')?.setValue('');
    this.carregarMunicipios(uf);
  }

  protected escolherMunicipio(evento: Event): void {
    this.form()
      .get('municipio')
      ?.setValue((evento.target as HTMLSelectElement).value);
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
          this.municipioUf.set(uf);
          this.form().get('municipio_uf')?.setValue(uf);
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
          this.form().get('municipio')?.setValue(escolher);
        },
        error: () => {
          this.carregandoMunicipios.set(false);
          this.erroMunicipio.set('Não foi possível carregar os municípios do IBGE. Tente de novo.');
        },
      });
  }

  /**
   * Nome completo e telefone do cadastro, que a etapa 1 mostra travados para o
   * dono do plano. `null` para quem abre o plano alheio (a sessão é de outra
   * pessoa) e para conta antiga sem nome — essa segue digitando o proponente.
   */
  protected readonly dadosDaConta = computed(() => {
    const user = this.user();
    const nome = user?.nome_completo?.trim();
    if (this.modo() === 'avaliacao' || !nome) {
      return null;
    }
    return {
      telefone: mascararValorSalvo('telefone', user?.telefone ?? ''),
      proponente: nome,
    };
  });
  /** Editor vazio vira `''` (o `required` segue valendo) e sem `&nbsp;` no lugar de espaço. */
  protected readonly valorDoEditor = valorDoEditor;
  protected readonly total = ETAPAS.length;
  protected readonly ehUltima = computed(() => this.numero() === 9);
  protected readonly ehPrimeira = computed(() => this.numero() === 1);

  protected readonly passos = computed<Passo[]>(() => {
    const json = this.json();
    // Avaliação: trilha destravada (o avaliador navega livre) e o verde marca as
    // etapas que ele já avaliou, não a completude do incubado.
    const avaliacao = this.ehAvaliacao();
    const minhas = this.minhas();
    // Para a coordenação, "completa" é etapa avaliada por qualquer consultor —
    // ela não dá nota, então marcar só as dela deixaria a trilha sempre cinza.
    const coordenacao = this.ehLeitor() || this.ehProprio();
    return NUMEROS_ETAPA.map((numero) => ({
      numero,
      rotulo: ROTULO_CURTO[numero],
      nome: `${numero}. ${ROTULO_CURTO[numero]}`,
      completa: avaliacao
        ? coordenacao
          ? json[String(numero) as ChaveEtapa].avaliacao !== null
          : minhas.has(String(numero))
        : etapaCompleta(json, numero),
      ajuste: !!json[String(numero) as ChaveEtapa].ajuste,
      acessivel: avaliacao ? true : etapaAcessivel(json, numero),
      atual: numero === this.numero(),
    }));
  });

  /**
   * Na avaliação a barra mede o avanço de quem está na tela: as notas do consultor
   * ou, para a coordenação (que não dá nota), as etapas avaliadas por qualquer um.
   */
  protected readonly progresso = computed(() => {
    if (!this.ehAvaliacao()) {
      return progresso(this.json());
    }
    const feitas =
      this.ehLeitor() || this.ehProprio() ? this.etapasAvaliadas() : this.minhas().size;
    return Math.round((feitas / NUMEROS_ETAPA.length) * 100);
  });

  /** Etapa 4 sem nenhum membro, depois de tentar avançar. */
  protected readonly equipeFaltando = computed(
    () => this.tentouAvancar() && this.numero() === 4 && this.membros().length === 0,
  );

  /** A etapa aberta cobra anexo e ainda não tem nenhum? (6 e 9 cobram.) */
  protected readonly anexoFaltando = computed(() => {
    if (!this.tentouAvancar()) {
      return false;
    }
    const numero = this.numero();
    if (numero === 6) {
      return this.anexosMercado().length === 0;
    }
    return numero === 9 && this.planilhas().length === 0;
  });

  protected readonly membros = computed<readonly MembroEquipe[]>(() => this.json()['4'].equipe);

  /** Anexos: um por etapa (6 e 9), embutidos no próprio JSON. */
  protected readonly anexosMercado = computed<readonly Anexo[]>(() => this.json()['6'].arquivos);
  protected readonly planilhas = computed<readonly Anexo[]>(() => this.json()['9'].arquivos);

  protected readonly formMembro = this.fb.nonNullable.group({
    nome: ['', Validators.required],
    // Vazio no membro antigo: editar pede a escolha antes de salvar.
    titulacao: ['' as Titulacao | '', Validators.required],
    // Opcional: nem toda titulação tem curso (ensino médio e técnico já não
    // entram mais nas opções, mas o campo segue livre para quem quiser).
    formacao_academica: [''],
    experiencia: [''],
    email: ['', [Validators.required, Validators.email]],
    telefone: [''],
  });

  private readonly dialogoMembro = viewChild<ElementRef<HTMLElement>>('dialogoMembro');
  private readonly dialogoRemocao = viewChild<ElementRef<HTMLElement>>('dialogoRemocao');
  private readonly dialogoEnvio = viewChild<ElementRef<HTMLElement>>('dialogoEnvio');
  private readonly dialogoSaida = viewChild<ElementRef<HTMLElement>>('dialogoSaida');
  private readonly dialogoAjuste = viewChild<ElementRef<HTMLElement>>('dialogoAjuste');
  private readonly dialogoReabertura = viewChild<ElementRef<HTMLElement>>('dialogoReabertura');
  private ultimoFoco: HTMLElement | null = null;

  constructor() {
    // Abrir move o foco para a modal; fechar devolve para quem a abriu — o
    // mesmo contrato do `activation-modal`, senão `aria-modal` é promessa vazia.
    effect(() => {
      const dialogo =
        this.dialogoMembro() ??
        this.dialogoRemocao() ??
        this.dialogoEnvio() ??
        this.dialogoSaida() ??
        this.dialogoAjuste() ??
        this.dialogoReabertura();
      const aberto =
        this.membroAberto() ||
        this.remocao() !== null ||
        this.confirmandoEnvio() ||
        this.saidaPendente() !== null ||
        this.pedindoAjuste() ||
        this.reabrindo();
      if (aberto && dialogo) {
        this.ultimoFoco ??= document.activeElement as HTMLElement | null;
        dialogo.nativeElement.focus();
      } else if (!aberto && this.ultimoFoco) {
        // Depois de remover, o botão que abriu a modal já saiu da tela.
        if (this.ultimoFoco.isConnected) {
          this.ultimoFoco.focus();
        }
        this.ultimoFoco = null;
      }
    });
  }

  ngOnInit(): void {
    this.auth
      .me()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.user.set(user);
          // A conta pode chegar depois do plano: os campos travados entram agora.
          const conta = this.dadosDaConta();
          if (conta) {
            this.form().get('nome_proponente')?.setValue(conta.proponente);
            this.form().get('telefone')?.setValue(conta.telefone);
          }
          this.carregarDono();
        },
        error: () => {
          this.auth.clearSession();
          void this.router.navigate([APP_ROUTES.login]);
        },
      });

    if (this.ehProprio()) {
      this.carregarProprio();
      return;
    }
    if (this.ehAvaliacao()) {
      this.carregarParaAvaliacao();
      return;
    }

    this.service
      .meu()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          // Plano já enviado não volta ao formulário: cada status tem a sua tela.
          if (!emPreenchimento(plano.status_questionario)) {
            const user = this.user();
            void this.router.navigate(
              [destinoPara(plano.status_questionario, user?.role ?? 'incubado')],
              { replaceUrl: true },
            );
            return;
          }
          this.json.set(plano.json_questionario);
          this.numero.set(etapaParaRetomar(plano.json_questionario));
          this.carregado.set(true);
          this.montarFormulario();
          this.conferirAnexosNoDisco();
        },
        error: (err: ApiError) => this.mensagemErro.set(err.message),
      });
  }

  /** Modo leitura: o próprio plano, já enviado, na tela do questionário travada. */
  private carregarProprio(): void {
    this.service
      .meu()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          this.statusPlano.set(plano.status_questionario);
          this.numero.set(1);
          this.carregado.set(true);
          this.montarFormulario();
        },
        error: (err: ApiError) => this.mensagemErro.set(err.message),
      });
  }

  /**
   * Modo avaliação: lê o plano de outra pessoa sem redirecionar por status, sem
   * conferir anexo no disco (o disco é do avaliado) e sem gravar o documento.
   */
  private carregarParaAvaliacao(): void {
    this.planos
      .plano(this.email())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          this.statusPlano.set(plano.status_questionario);
          this.numero.set(1);
          this.carregado.set(true);
          this.montarFormulario();
        },
        error: (err: ApiError) => this.mensagemErro.set(err.message),
      });
  }

  /**
   * O documento e o disco do backend podem discordar; quem manda é o disco: ficha
   * sem arquivo sai da lista e da próxima gravação. Roda depois de a tela abrir
   * para não atrasar a primeira pintura com dois `GET`.
   */
  private conferirAnexosNoDisco(): void {
    forkJoin({ '6': this.arquivos.listar(6), '9': this.arquivos.listar(9) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((noDisco) => {
        const json = this.json();
        const semArquivo = (chave: '6' | '9'): Anexo[] =>
          json[chave].arquivos.filter((anexo) => !noDisco[chave].includes(anexo.nome));

        if (!semArquivo('6').length && !semArquivo('9').length) {
          return;
        }
        const limpo: JsonQuestionario = {
          ...json,
          '6': {
            ...json['6'],
            arquivos: json['6'].arquivos.filter((a) => noDisco['6'].includes(a.nome)),
          },
          '9': {
            ...json['9'],
            arquivos: json['9'].arquivos.filter((a) => noDisco['9'].includes(a.nome)),
          },
        };
        this.gravar(limpo);
      });
  }

  /** Monta o FormGroup da etapa a partir da definição em `etapas.ts`. */
  private montarFormulario(): void {
    const aba = this.abaAtual();
    const controles: Record<string, unknown> = {};
    const validadores = (obrigatorio: boolean): unknown[] =>
      obrigatorio ? [Validators.required] : [];
    if (this.numero() === 1) {
      for (const campo of CAMPOS_ETAPA_1) {
        // Com dados no cadastro, proponente e telefone são a conta — não o que estava gravado.
        const conta = this.dadosDaConta();
        const daConta =
          campo.nome === 'nome_proponente'
            ? conta?.proponente
            : campo.nome === 'telefone'
              ? (conta?.telefone ?? (this.telefoneDono() || null))
              : null;
        const salvo = daConta ?? String(aba[campo.nome] ?? '');
        const valor = campo.mascara ? mascararValorSalvo(campo.mascara, salvo) : salvo;
        const extra = campo.mascara === 'cnpj' ? [cnpjValidator] : [];
        controles[campo.nome] = [valor, [...validadores(campo.obrigatorio), ...extra]];
      }
      const uf = String(aba['municipio_uf'] ?? '');
      const municipio = String(aba['municipio'] ?? '');
      controles['municipio_uf'] = [uf, Validators.required];
      controles['municipio'] = [municipio, Validators.required];
      this.municipioUf.set(uf);
      this.erroMunicipio.set('');
      if (uf && this.somenteLeitura()) {
        // Em leitura o município gravado é a única opção: não há IBGE a pedir.
        this.municipios.set(municipio ? [municipio] : []);
      } else if (uf) {
        this.carregarMunicipios(uf, municipio);
      } else {
        this.municipios.set([]);
      }
    }
    for (const campo of this.etapa().campos) {
      controles[campo.nome] = [
        textoParaHtml(String(aba[campo.nome] ?? '')),
        validadores(campo.obrigatorio),
      ];
    }
    this.form.set(this.fb.group(controles));
  }

  /** Traduz a barra do editor, liga-o ao rótulo do campo e segura os menus na tela. */
  protected aoCriarEditor(editor: Quill, campo: CampoTexto): void {
    // Etapa de campo único não tem rótulo: o título do cartão faz esse papel.
    acessibilizarEditor(editor, campo.rotulo ? `${campo.nome}-rotulo` : 'quest-titulo');
    manterMenusNaTela(editor);
    editor.root.setAttribute('aria-required', String(campo.obrigatorio));
  }

  /** A aba atual como mapa solto — as chaves variam de etapa para etapa. */
  private abaAtual(): Record<string, unknown> {
    const chave = String(this.numero()) as ChaveEtapa;
    return this.json()[chave] as unknown as Record<string, unknown>;
  }

  /** Mescla campos numa aba e devolve o documento inteiro, pronto para o PUT. */
  private documentoCom(numero: NumeroEtapa, campos: Record<string, unknown>): JsonQuestionario {
    const chave = String(numero) as ChaveEtapa;
    const json = this.json();
    return { ...json, [chave]: { ...json[chave], ...campos } };
  }

  protected irPara(numero: NumeroEtapa): void {
    // Avaliação: navegação livre. O avaliador não edita, então não há o que gravar.
    if (this.ehAvaliacao()) {
      if (numero === this.numero()) {
        return;
      }
      // A coordenação corrige: o que mudou na etapa é salvo antes de sair, como
      // no fluxo do incubado. Sem mudança, só navega.
      if (this.ehCoordenacao()) {
        if (this.form().dirty) {
          this.salvarEntao(() => this.navegarAvaliacao(numero));
        } else {
          this.navegarAvaliacao(numero);
        }
        return;
      }
      // Rascunho de nota não salvo: pergunta antes de sair, senão ele se perde.
      if (this.etapaSuja(this.numero())) {
        this.saidaPendente.set(numero);
        return;
      }
      this.navegarAvaliacao(numero);
      return;
    }
    if (!this.passos().find((passo) => passo.numero === numero)?.acessivel) {
      return;
    }
    this.salvarEntao(() => {
      this.numero.set(numero);
      this.montarFormulario();
      this.tentouAvancar.set(false);
      this.mensagemSucesso.set('');
      this.voltarAoTopo();
    });
  }

  /**
   * A etapa nova começa do topo: sem isto, "Próximo" no fim de uma etapa longa
   * caía no meio da seguinte.
   */
  private voltarAoTopo(): void {
    afterNextRender(
      () => {
        rolarAte(0);
        focarSemRolar(this.host.nativeElement.querySelector('#quest-titulo'));
      },
      { injector: this.injector },
    );
  }

  /**
   * Respostas ainda não gravadas: a etapa do incubado ou da coordenação com campo
   * mexido, ou a nota do avaliador em rascunho. A `saidaGuard` e o fechar da aba
   * perguntam antes de jogar isso fora.
   */
  temAlteracoes(): boolean {
    if (this.enviando()) {
      return false;
    }
    if (!this.ehAvaliacao() || this.ehCoordenacao()) {
      return this.form().dirty;
    }
    return this.etapaSuja(this.numero());
  }

  protected avisarAoFechar(evento: BeforeUnloadEvent): void {
    if (this.temAlteracoes()) {
      evento.preventDefault();
    }
  }

  /**
   * Leva a tela até o que falta preencher, logo abaixo do topo grudado; no celular
   * o campo vazio ficava fora da vista e o toque parecia não fazer nada. Sem
   * pendência no cartão, sobe até o aviso.
   */
  private mostrarPendencia(): void {
    afterNextRender(
      () => {
        const raiz = this.host.nativeElement;
        const erro = raiz.querySelector(
          '.quest-cartao .field-error, .quest-cartao .quest-vazio--invalido',
        );
        const alvo = erro?.closest('.form-group, .quest-anexos') ?? erro;
        if (!alvo) {
          rolarAte(0);
          return;
        }
        rolarAteCampo(alvo, raiz.querySelector('.quest-topo'));
      },
      { injector: this.injector },
    );
  }

  protected voltar(): void {
    if (!this.ehPrimeira()) {
      this.irPara((this.numero() - 1) as NumeroEtapa);
    }
  }

  /** Troca de etapa no modo avaliação (sem gravar o documento). */
  private navegarAvaliacao(numero: NumeroEtapa): void {
    this.editandoNota.set(null);
    this.numero.set(numero);
    this.montarFormulario();
    this.mensagemSucesso.set('');
    this.voltarAoTopo();
  }

  /** A etapa tem rascunho de nota diferente do que está salvo? */
  private etapaSuja(numero: NumeroEtapa): boolean {
    const chave = String(numero);
    const rascunhoValor = this.escolhido()[chave];
    const rascunhoTexto = this.comentario()[chave];
    if (rascunhoValor === undefined && rascunhoTexto === undefined) {
      return false;
    }
    const salva = this.minhas().get(chave);
    const valor = rascunhoValor === undefined ? (salva?.nota ?? null) : rascunhoValor;
    const texto = rascunhoTexto === undefined ? (salva?.comentario ?? '') : rascunhoTexto;
    return valor !== (salva?.nota ?? null) || texto.trim() !== (salva?.comentario ?? '').trim();
  }

  /** "Sair sem salvar": descarta o rascunho e vai para a etapa pendente. */
  protected confirmarSaida(): void {
    const destino = this.saidaPendente();
    if (destino === null) {
      return;
    }
    this.escolhido.set(semEtapa(this.escolhido(), this.numero()));
    this.comentario.set(semEtapa(this.comentario(), this.numero()));
    this.saidaPendente.set(null);
    this.navegarAvaliacao(destino);
  }

  protected cancelarSaida(): void {
    if (this.saidaPendente() !== null) {
      this.saidaPendente.set(null);
    }
  }

  protected avancar(): void {
    // Avaliação: só navega para a próxima etapa, sem validar nem gravar.
    if (this.ehAvaliacao()) {
      if (!this.ehUltima()) {
        this.irPara((this.numero() + 1) as NumeroEtapa);
      }
      return;
    }
    // Feedback imediato, antes de esperar a gravação: os campos vazios acendem.
    this.revelarPendencias();
    if (this.ehUltima()) {
      this.pedirEnvio();
      return;
    }
    // Etapa incompleta não grava: antes, o PUT saía com a etapa em branco.
    if (this.form().invalid || this.equipeFaltando() || this.anexoFaltando()) {
      this.mensagemErro.set('Preencha esta etapa antes de avançar.');
      this.mostrarPendencia();
      return;
    }
    this.salvarEntao(() => {
      const proxima = (this.numero() + 1) as NumeroEtapa;
      if (!this.passos().find((passo) => passo.numero === proxima)?.acessivel) {
        this.mensagemErro.set('Preencha esta etapa antes de avançar.');
        this.mostrarPendencia();
        return;
      }
      this.numero.set(proxima);
      this.montarFormulario();
      this.tentouAvancar.set(false);
      this.mensagemSucesso.set('');
      this.voltarAoTopo();
    });
  }

  /** Marca tudo como tocado para as legendas e as bordas aparecerem. */
  private revelarPendencias(): void {
    this.tentouAvancar.set(true);
    this.form().markAllAsTouched();
  }

  protected salvar(): void {
    const aviso = this.ehCoordenacao()
      ? 'Alterações salvas no plano.'
      : 'Formulário salvo com sucesso!';
    this.salvarEntao(() => this.toast.sucesso(aviso));
  }

  /** Grava a etapa aberta e só então segue. */
  private salvarEntao(depois: () => void): void {
    if (this.salvando()) {
      return;
    }
    const valores = this.form().getRawValue() as Record<string, unknown>;
    this.gravar(this.documentoCom(this.numero(), valores), () => {
      this.form().markAsPristine();
      depois();
    });
  }

  // ----- etapa 4: equipe -----

  protected abrirMembro(): void {
    this.formMembro.reset();
    this.membroEditando.set(null);
    this.membroAberto.set(true);
  }

  /** A mesma modal do cadastro, já preenchida com o membro. */
  protected editarMembro(membro: MembroEquipe): void {
    const { nome, titulacao = '', formacao_academica, experiencia, email, telefone } = membro;
    this.formMembro.reset({ nome, titulacao, formacao_academica, experiencia, email, telefone });
    this.membroEditando.set(membro);
    this.membroAberto.set(true);
  }

  protected fecharMembro(): void {
    if (this.membroAberto()) {
      this.membroAberto.set(false);
      this.membroEditando.set(null);
    }
  }

  /** Esc fecha a modal que estiver aberta. */
  protected fecharDialogos(): void {
    this.fecharMembro();
    this.cancelarRemocao();
    this.cancelarEnvio();
    this.fecharPreview();
    this.cancelarSaida();
    this.fecharAjuste();
    this.fecharReabertura();
  }

  // ----- pré-visualização de anexo -----

  /**
   * De quem é a pasta de anexos que esta tela lê: no modo avaliação, a do dono
   * do plano (`?email=`); no do incubado, a de quem está logado.
   */
  protected readonly donoDosAnexos = computed(() =>
    this.ehAvaliacao() && !this.ehProprio() ? this.email() : undefined,
  );

  /**
   * O PDF do backend só aceita consultor e coordenação; o incubado e o
   * colaborador seguem com a impressão do navegador.
   */
  protected readonly pdfDoServidor = computed(
    () =>
      this.ehAvaliacao() &&
      !this.ehProprio() &&
      (this.user()?.role === 'admin' || this.user()?.role === 'avaliador'),
  );

  /**
   * Abre a modal e já busca o conteúdo, para a prévia ser o arquivo real. No modo
   * avaliação lê o disco do dono do plano (consultor, colaborador e coordenação).
   */
  protected abrirPreview(arquivo: Anexo, numero: NumeroEtapa): void {
    this.abaPreview.set(numero);
    this.arquivoPreview.set(arquivo);
    this.conteudoPreview.set(null);
    this.erroPreview.set('');

    this.baixandoPreview.set(true);
    this.arquivos
      .baixar(numero, arquivo.nome, this.donoDosAnexos())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conteudo) => {
          this.baixandoPreview.set(false);
          // O modal pode ter sido fechado enquanto baixava; aí não há o que mostrar.
          if (this.arquivoPreview()?.nome === arquivo.nome) {
            this.conteudoPreview.set(conteudo);
          }
        },
        error: (err: ApiError) => {
          this.baixandoPreview.set(false);
          this.erroPreview.set(err.message);
        },
      });
  }

  protected fecharPreview(): void {
    if (this.arquivoPreview()) {
      this.arquivoPreview.set(null);
      this.conteudoPreview.set(null);
      this.erroPreview.set('');
      this.baixandoPreview.set(false);
    }
  }

  /**
   * Salva o anexo aberto no disco do usuário. Reaproveita o que a prévia já
   * baixou; se não há nada (falhou, ou é tipo sem prévia), busca de novo.
   */
  protected baixarAnexo(): void {
    const arquivo = this.arquivoPreview();
    if (!arquivo) {
      return;
    }

    const pronto = this.conteudoPreview();
    if (pronto) {
      salvarComo(pronto, arquivo.nome);
      return;
    }

    this.baixandoPreview.set(true);
    this.erroPreview.set('');
    this.arquivos
      .baixar(this.abaPreview(), arquivo.nome, this.donoDosAnexos())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conteudo) => {
          this.baixandoPreview.set(false);
          this.conteudoPreview.set(conteudo);
          salvarComo(conteudo, arquivo.nome);
        },
        error: (err: ApiError) => {
          this.baixandoPreview.set(false);
          this.erroPreview.set(err.message);
        },
      });
  }

  /** Prende o Tab dentro da modal. O `shift` vem do template. */
  protected prenderTab(evento: Event, shift: boolean, dialogo: HTMLElement): void {
    const focaveis = Array.from(
      dialogo.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focaveis.length === 0) {
      return;
    }
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = document.activeElement;

    if (shift && (ativo === primeiro || ativo === dialogo)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!shift && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  /** Cadastra, ou substitui no mesmo lugar da lista quando a modal veio do lápis. */
  protected salvarMembro(): void {
    if (this.formMembro.invalid) {
      this.formMembro.markAllAsTouched();
      return;
    }
    const { titulacao, ...resto } = this.formMembro.getRawValue();
    // O validador já garantiu a escolha.
    const valores = { ...resto, titulacao: titulacao as Titulacao };
    const editando = this.membroEditando();
    const equipe = editando
      ? this.membros().map((membro) =>
          membro.id === editando.id ? { id: editando.id, ...valores } : membro,
        )
      : [...this.membros(), { id: `m-${Date.now()}`, ...valores }];
    this.gravar(this.documentoCom(4, { equipe }));
    this.fecharMembro();
  }

  protected pedirRemocaoMembro(alvo: MembroEquipe): void {
    this.remocao.set({
      titulo: 'Remover membro',
      antes: 'Tem certeza que deseja remover',
      nome: alvo.nome,
      depois: ' da equipe?',
      remover: () => {
        const equipe = this.membros().filter((membro) => membro.id !== alvo.id);
        this.gravar(this.documentoCom(4, { equipe }));
      },
    });
  }

  protected cancelarRemocao(): void {
    if (this.remocao()) {
      this.remocao.set(null);
    }
  }

  protected confirmarRemocao(): void {
    this.remocao()?.remover();
    this.remocao.set(null);
  }

  // ----- anexos -----

  /**
   * Envia primeiro, grava a ficha depois — assim a lista nunca exibe arquivo
   * que o backend não recebeu.
   */
  protected anexar(evento: Event, numero: NumeroEtapa): void {
    const entrada = evento.target as HTMLInputElement;
    const arquivos = Array.from(entrada.files ?? []);
    entrada.value = '';
    if (!arquivos.length) {
      return;
    }
    this.limparAvisos();

    // Mesmo nome substitui o que já estava lá; o resto se soma à lista.
    const nomesNovos = new Set(arquivos.map((arquivo) => arquivo.name));
    const mantidos = this.json()[numero === 6 ? '6' : '9'].arquivos.filter(
      (anexo) => !nomesNovos.has(anexo.nome),
    );
    if (mantidos.length + arquivos.length > MAXIMO_ANEXOS_POR_ETAPA) {
      const vagas = MAXIMO_ANEXOS_POR_ETAPA - mantidos.length;
      this.mensagemErro.set(
        `Cada etapa aceita até ${MAXIMO_ANEXOS_POR_ETAPA} arquivos. ` +
          (vagas > 0
            ? `Ainda cabe${vagas > 1 ? 'm' : ''} ${vagas}.`
            : 'Remova algum para enviar outro.'),
      );
      return;
    }

    const grandes = arquivos.filter((arquivo) => arquivo.size > TAMANHO_MAXIMO_ANEXO);
    if (grandes.length) {
      const limite = Math.round(TAMANHO_MAXIMO_ANEXO / (1024 * 1024));
      this.mensagemErro.set(
        `Cada arquivo pode ter no máximo ${limite} MB. ` +
          `Acima do limite: ${grandes.map((arquivo) => arquivo.name).join(', ')}.`,
      );
      return;
    }

    this.salvando.set(true);
    this.arquivos
      .enviar(numero, arquivos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (anexos) => {
          this.salvando.set(false);
          this.gravar(this.documentoCom(numero, { arquivos: [...mantidos, ...anexos] }));
        },
        error: (err: ApiError) => {
          this.salvando.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  protected pedirRemocaoAnexo(numero: NumeroEtapa, nome: string): void {
    this.remocao.set({
      titulo: 'Remover arquivo',
      antes: 'Tem certeza que deseja remover o arquivo',
      nome,
      depois: '?',
      // Apaga do disco primeiro; a ficha só sai se o backend confirmou, para o
      // documento nunca ficar mais limpo que o disco.
      remover: () => {
        this.salvando.set(true);
        this.limparAvisos();
        this.arquivos
          .apagar(numero, [nome])
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.salvando.set(false);
              const chave = numero === 6 ? '6' : '9';
              const arquivos = this.json()[chave].arquivos.filter((anexo) => anexo.nome !== nome);
              this.gravar(this.documentoCom(numero, { arquivos }));
            },
            error: (err: ApiError) => {
              this.salvando.set(false);
              this.mensagemErro.set(err.message);
            },
          });
      },
    });
  }

  /** Tamanho legível, para a lista de anexos. */
  protected tamanhoLegivel(bytes: number): string {
    return bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(bytes / 1024))} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * Cada ação nova começa sem os avisos da anterior: sem isto, o "salvo com
   * sucesso" do rascunho continuava no topo junto com o erro do envio.
   */
  private limparAvisos(): void {
    this.mensagemErro.set('');
    this.mensagemSucesso.set('');
  }

  private gravar(json: JsonQuestionario, depois?: () => void): void {
    this.salvando.set(true);
    this.limparAvisos();
    // Na avaliação só a coordenação grava, e no plano de outra pessoa; fora dela,
    // quem grava é o dono, no próprio plano.
    const gravacao = this.ehCoordenacao()
      ? this.planos.corrigir(this.email(), json)
      : this.service.salvar(json);
    gravacao.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (plano) => {
        this.salvando.set(false);
        this.json.set(plano.json_questionario);
        depois?.();
      },
      error: (err: ApiError) => {
        this.salvando.set(false);
        this.mensagemErro.set(err.message);
      },
    });
  }

  // ----- envio final -----

  /**
   * Confere as nove com o que está na tela e só então pergunta — nada vai ao
   * servidor antes do "sim", porque depois de enviado não se edita mais. Gravar
   * aqui gerava um `PUT` de rascunho e outro no envio: duas requisições por clique.
   */
  private pedirEnvio(): void {
    if (this.salvando() || this.enviando()) {
      return;
    }
    const json = this.documentoAtual();
    const incompletas = NUMEROS_ETAPA.filter((numero) => !etapaCompleta(json, numero));
    const outras = incompletas.filter((numero) => numero !== this.numero());
    if (incompletas.length) {
      // A trilha travada garante que só a última etapa pode faltar; a lista de
      // números cobre o caso raro de o servidor devolver uma etapa anterior vazia.
      this.limparAvisos();
      this.mensagemErro.set(
        outras.length
          ? `Faltam etapas para enviar: ${outras.join(', ')}.`
          : 'Preencha esta etapa antes de avançar.',
      );
      this.mostrarPendencia();
      return;
    }
    this.confirmandoEnvio.set(true);
  }

  /** O documento com a etapa aberta como está na tela, ainda não gravada. */
  private documentoAtual(): JsonQuestionario {
    const valores = this.form().getRawValue() as Record<string, unknown>;
    return this.documentoCom(this.numero(), valores);
  }

  protected cancelarEnvio(): void {
    if (this.confirmandoEnvio() && !this.enviando()) {
      this.confirmandoEnvio.set(false);
    }
  }

  protected confirmarEnvio(): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.limparAvisos();
    // Um único `PUT`: a etapa aberta vai junto com o status de envio.
    this.service
      .enviar(this.documentoAtual())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          this.form().markAsPristine();
          this.enviando.set(false);
          this.confirmandoEnvio.set(false);
          void this.router.navigate([APP_ROUTES.aguardandoAprovacao], { replaceUrl: true });
        },
        error: (err: ApiError) => {
          this.enviando.set(false);
          this.confirmandoEnvio.set(false);
          this.mensagemErro.set(err.message);
        },
      });
  }

  // ----- nota do avaliador (card no modo 'avaliacao') -----

  /** Valor escolhido na etapa, ou `null` para quem só quer comentar. */
  protected valorDe(numero: NumeroEtapa): 1 | 2 | 3 | 4 | 5 | null {
    const escolhido = this.escolhido()[String(numero)];
    return escolhido === undefined ? (this.minhas().get(String(numero))?.nota ?? null) : escolhido;
  }

  protected textoDe(numero: NumeroEtapa): string {
    const digitado = this.comentario()[String(numero)];
    return digitado === undefined
      ? (this.minhas().get(String(numero))?.comentario ?? '')
      : digitado;
  }

  protected escolher(numero: NumeroEtapa, valor: 1 | 2 | 3 | 4 | 5): void {
    const atual = this.valorDe(numero);
    // Clicar de novo no mesmo valor desmarca — e o campo de notas trava de novo.
    this.escolhido.set({ ...this.escolhido(), [String(numero)]: atual === valor ? null : valor });
  }

  protected aoCriarEditorAvaliacao(editor: Quill): void {
    acessibilizarEditor(editor, 'aval-comentario-rotulo');
    manterMenusNaTela(editor);
    const conteudo = this.textoDe(this.numero());
    if (conteudo) {
      editor.clipboard.dangerouslyPasteHTML(textoParaHtml(conteudo), 'silent');
    }
  }

  protected escreverAvaliacao(numero: NumeroEtapa, evento: ContentChange): void {
    const texto = evento.editor.getText().trim() ? valorDoEditor(evento.editor) : '';
    this.comentario.set({ ...this.comentario(), [String(numero)]: texto });
  }

  /** Nota obrigatória: o comentário só existe depois de uma nota de 1 a 5 (14/12/2026). */
  protected podeAvaliar(numero: NumeroEtapa): boolean {
    return this.salvandoNota() === null && this.valorDe(numero) !== null;
  }

  /** Grava a nota desta etapa, uma requisição por etapa. */
  protected avaliar(numero: NumeroEtapa): void {
    if (!this.podeAvaliar(numero)) {
      return;
    }
    this.salvandoNota.set(numero);
    this.mensagemErro.set('');
    this.mensagemSucesso.set('');

    this.planos
      .avaliar(this.email(), {
        aba: numero,
        nota: this.valorDe(numero),
        comentario: this.textoDe(numero).trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plano) => {
          this.json.set(plano.json_questionario);
          // O que foi digitado já voltou no documento: limpar o rascunho local
          // evita que ele mascare a nota gravada.
          this.escolhido.set(semEtapa(this.escolhido(), numero));
          this.comentario.set(semEtapa(this.comentario(), numero));
          this.salvandoNota.set(null);
          this.editandoNota.set(null);
          this.toast.sucesso(`Avaliação da etapa ${numero} registrada.`);
        },
        error: (err: ApiError) => {
          this.salvandoNota.set(null);
          this.mensagemErro.set(err.message);
        },
      });
  }
}

function semEtapa<T>(mapa: Record<string, T>, numero: NumeroEtapa): Record<string, T> {
  const copia = { ...mapa };
  delete copia[String(numero)];
  return copia;
}
