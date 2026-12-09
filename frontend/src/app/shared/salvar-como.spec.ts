import { salvarComo } from './salvar-como';

describe('salvarComo', () => {
  let criado: HTMLAnchorElement | undefined;
  let noDocumentoNoClique: boolean | undefined;
  let revogadas: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    criado = undefined;
    noDocumentoNoClique = undefined;
    revogadas = [];

    const original = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = original(tag);
      if (tag === 'a') {
        criado = el as HTMLAnchorElement;
        vi.spyOn(el, 'click').mockImplementation(() => {
          noDocumentoNoClique = el.isConnected;
        });
      }
      return el;
    });

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:teste');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u: string) => void revogadas.push(u));
  });

  /**
   * Link fora do documento no clique ou URL revogada na mesma volta: nos dois
   * casos o Chrome nao baixa nada, em silencio.
   */
  it('poe o link no documento antes de clicar, e o tira depois', () => {
    salvarComo(new Blob(['x']), 'mercado.pdf');

    expect(noDocumentoNoClique, 'link tem de estar no documento').toBe(true);
    expect(criado?.isConnected, 'e sair de la depois').toBe(false);
    vi.advanceTimersByTime(10_000);
  });

  it('nao esconde o link: com display none o Chrome ignora o clique', () => {
    salvarComo(new Blob(['x']), 'mercado.pdf');

    expect(criado?.hidden).toBe(false);
    expect(criado?.style.display).not.toBe('none');
    vi.advanceTimersByTime(10_000);
  });

  it('nomeia o arquivo salvo', () => {
    salvarComo(new Blob(['x']), 'planilha 2026.xlsx');

    expect(criado?.download).toBe('planilha 2026.xlsx');
    expect(criado?.getAttribute('href')).toBe('blob:teste');
    vi.advanceTimersByTime(10_000);
  });

  it('so devolve o blob depois, senao o download e cancelado', () => {
    salvarComo(new Blob(['x']), 'mercado.pdf');

    expect(revogadas, 'nao pode revogar na mesma volta').toEqual([]);
    vi.advanceTimersByTime(10_000);
    expect(revogadas).toEqual(['blob:teste']);
  });

  afterEach(() => {
    vi.useRealTimers();
    // Sem isso, o createElement do teste seguinte espiona o espião e entra em laço.
    vi.restoreAllMocks();
  });
});
