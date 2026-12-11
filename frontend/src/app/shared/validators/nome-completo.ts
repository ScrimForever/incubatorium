import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Campo vazio passa (quem cobra é o `required`); preenchido, pede nome e sobrenome. */
export function nomeCompletoValidator(control: AbstractControl): ValidationErrors | null {
  const palavras = String(control.value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return palavras.length === 1 ? { nomeCompleto: true } : null;
}
