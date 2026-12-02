import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * A API guarda `nome` e `sobrenome` separados; a tela pede um campo só. A
 * primeira palavra é o nome e o resto, o sobrenome.
 */
export function separarNome(completo: string): { nome: string; sobrenome: string } {
  const [nome = '', ...resto] = completo.trim().split(/\s+/);
  return { nome, sobrenome: resto.join(' ') };
}

/** Campo vazio passa (quem cobra é o `required`); preenchido, pede nome e sobrenome. */
export function nomeCompletoValidator(control: AbstractControl): ValidationErrors | null {
  const valor = String(control.value ?? '').trim();
  return valor && !separarNome(valor).sobrenome ? { nomeCompleto: true } : null;
}
