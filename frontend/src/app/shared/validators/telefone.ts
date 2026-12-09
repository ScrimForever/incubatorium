import { AbstractControl, ValidationErrors } from '@angular/forms';

/** DDD + número: 10 dígitos (fixo) ou 11 (celular). Aceita com ou sem máscara. */
export function telefoneValido(valor: string): boolean {
  const digitos = valor.replace(/\D/g, '').length;
  return digitos === 10 || digitos === 11;
}

/** Campo vazio passa (quem cobra é o `required`); preenchido, tem de ter DDD e número. */
export function telefoneValidator(control: AbstractControl): ValidationErrors | null {
  const valor = String(control.value ?? '').trim();
  return valor && !telefoneValido(valor) ? { telefone: true } : null;
}
