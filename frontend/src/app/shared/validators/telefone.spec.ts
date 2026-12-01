import { FormControl } from '@angular/forms';

import { telefoneValidator, telefoneValido } from './telefone';

describe('telefoneValidator', () => {
  it('aceita celular e fixo, com ou sem máscara', () => {
    expect(telefoneValido('(22) 99999-0000')).toBeTrue();
    expect(telefoneValido('2227330000')).toBeTrue();
  });

  it('recusa número incompleto', () => {
    expect(telefoneValido('(22) 9999')).toBeFalse();
    expect(telefoneValidator(new FormControl('(22) 9999'))).toEqual({ telefone: true });
  });

  it('deixa o campo vazio para o required', () => {
    expect(telefoneValidator(new FormControl(''))).toBeNull();
  });
});
