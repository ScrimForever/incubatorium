import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Compara sem acento nem caixa: "tecno" acha "Tecnologia", "educacao" acha "Educação". */
function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Campo de texto com sugestões: a lista abre sob o campo, filtra enquanto se
 * digita e aceita o que não está nela. O valor é sempre o texto do campo, então
 * entra num formulário como um input comum (`formControlName`).
 */
@Component({
  selector: 'app-campo-sugestoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campo-sugestoes.html',
  styleUrl: './campo-sugestoes.scss',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoSugestoes), multi: true },
  ],
})
export class CampoSugestoes implements ControlValueAccessor {
  readonly opcoes = input.required<readonly string[]>();
  /** `id` do input, para o `<label for>` de quem usa. */
  readonly inputId = input.required<string>();
  readonly placeholder = input('');
  readonly obrigatorio = input(false);

  protected readonly valor = signal('');
  protected readonly aberto = signal(false);
  protected readonly desabilitado = signal(false);
  /** Índice da sugestão destacada pelo teclado; -1 quando nenhuma. */
  protected readonly ativa = signal(-1);

  /** Só filtra depois que a pessoa digita; ao abrir o campo, a lista vem inteira. */
  private readonly digitando = signal(false);

  /**
   * O que a lista mostra. Quem abre o campo já preenchido (com um setor da lista
   * ou com texto próprio) quer ver as opções para trocar, não o filtro do que está lá.
   */
  protected readonly filtradas = computed(() => {
    const opcoes = this.opcoes();
    const busca = semAcento(this.valor());
    if (!this.digitando() || !busca) {
      return opcoes;
    }
    return opcoes.filter((opcao) => semAcento(opcao).includes(busca));
  });

  protected readonly listaVisivel = computed(() => this.aberto() && this.filtradas().length > 0);
  protected readonly idLista = computed(() => `${this.inputId()}-sugestoes`);
  protected readonly idAtiva = computed(() =>
    this.listaVisivel() && this.ativa() >= 0 ? `${this.idLista()}-${this.ativa()}` : null,
  );

  private aoMudar: (valor: string) => void = () => undefined;
  private aoTocar: () => void = () => undefined;

  writeValue(valor: string | null): void {
    this.valor.set(valor ?? '');
  }

  registerOnChange(fn: (valor: string) => void): void {
    this.aoMudar = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.aoTocar = fn;
  }

  setDisabledState(desabilitado: boolean): void {
    this.desabilitado.set(desabilitado);
  }

  protected abrir(): void {
    this.digitando.set(false);
    this.aberto.set(true);
    this.ativa.set(-1);
  }

  protected aoDigitar(evento: Event): void {
    this.definir((evento.target as HTMLInputElement).value);
    this.digitando.set(true);
    this.aberto.set(true);
    this.ativa.set(-1);
  }

  protected aoSair(): void {
    this.aberto.set(false);
    this.aoTocar();
  }

  /** `mousedown`, não `click`: escolhe antes de o campo perder o foco e fechar a lista. */
  protected escolher(opcao: string, evento?: Event): void {
    evento?.preventDefault();
    this.definir(opcao);
    this.aberto.set(false);
  }

  protected aoTeclar(evento: KeyboardEvent): void {
    const total = this.filtradas().length;
    switch (evento.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        evento.preventDefault();
        if (!this.aberto()) {
          this.abrir();
          return;
        }
        if (total) {
          const passo = evento.key === 'ArrowDown' ? 1 : -1;
          this.ativa.set((this.ativa() + passo + total) % total);
        }
        return;
      }
      case 'Enter': {
        const opcao = this.listaVisivel() ? this.filtradas()[this.ativa()] : undefined;
        if (opcao) {
          evento.preventDefault();
          this.escolher(opcao);
        }
        return;
      }
      case 'Escape':
        if (this.aberto()) {
          // Só fecha a lista: o Esc não pode subir e fechar um diálogo da tela.
          evento.stopPropagation();
          this.aberto.set(false);
        }
        return;
    }
  }

  private definir(valor: string): void {
    this.valor.set(valor);
    this.aoMudar(valor);
  }
}
