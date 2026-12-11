import { FormControl } from '@angular/forms';

import { nomeCompletoValidator } from './nome-completo';

describe('nomeCompletoValidator', () => {
  it('recusa uma palavra só, ignorando espaço sobrando', () => {
    expect(nomeCompletoValidator(new FormControl('  Ana '))).toEqual({ nomeCompleto: true });
  });

  it('aceita nome e sobrenome, e deixa o vazio para o required', () => {
    expect(nomeCompletoValidator(new FormControl('Ana Souza'))).toBeNull();
    expect(nomeCompletoValidator(new FormControl(''))).toBeNull();
  });
});
