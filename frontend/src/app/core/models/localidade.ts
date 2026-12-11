/** Município como o IBGE devolve (só os campos que a tela usa). */
export interface MunicipioIbge {
  id: number;
  nome: string;
}

/** Resposta da ViaCEP. CEP com formato válido e inexistente vem `{ erro: "true" }`. */
export interface EnderecoViaCep {
  cep?: string;
  localidade?: string;
  uf?: string;
  erro?: string | boolean;
}

/** O que a tela precisa de um CEP: a cidade e a UF. */
export interface CidadeDoCep {
  uf: string;
  municipio: string;
}
