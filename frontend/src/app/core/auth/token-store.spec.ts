import { pareceJwt } from './token-store';

describe('pareceJwt', () => {
  it('aceita o formato de tres partes base64url', () => {
    expect(pareceJwt('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.aBc-_123')).toBe(true);
  });

  it('recusa endereco comum, que deve virar pagina nao encontrada', () => {
    expect(pareceJwt('dashboard')).toBe(false);
    expect(pareceJwt('minha.conta')).toBe(false);
    expect(pareceJwt('')).toBe(false);
  });

  it('recusa caractere que nao existe em base64url', () => {
    expect(pareceJwt('abc.d+f.ghi')).toBe(false);
    expect(pareceJwt('abc.d/f.ghi')).toBe(false);
  });
});
