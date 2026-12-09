import { FormControl } from '@angular/forms';

import { nomeCompletoValidator, separarNome } from './nome-completo';

describe('nomeCompletoValidator', () => {
  it('separa a primeira palavra do resto, ignorando espaço sobrando', () => {
    expect(separarNome('  Ana  Maria de Souza ')).toEqual({
      nome: 'Ana',
      sobrenome: 'Maria de Souza',
    });
  });

  it('recusa uma palavra só', () => {
    expect(nomeCompletoValidator(new FormControl('Ana'))).toEqual({ nomeCompleto: true });
  });

  it('aceita nome e sobrenome, e deixa o vazio para o required', () => {
    expect(nomeCompletoValidator(new FormControl('Ana Souza'))).toBeNull();
    expect(nomeCompletoValidator(new FormControl(''))).toBeNull();
  });
});
