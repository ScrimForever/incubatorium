import { noPeriodo } from './data-hora';

describe('noPeriodo', () => {
  it('sem limites, tudo passa', () => {
    expect(noPeriodo(null, '', '')).toBe(true);
  });

  it('confere o dia contra o início e o fim, inclusive', () => {
    expect(noPeriodo('2026-12-10T15:00:00Z', '2026-12-10', '2026-12-10')).toBe(true);
    expect(noPeriodo('2026-12-09', '2026-12-10', '')).toBe(false);
    expect(noPeriodo('2026-12-11', '', '2026-12-10')).toBe(false);
  });

  it('sem data, fica de fora quando há período', () => {
    expect(noPeriodo(undefined, '2026-12-01', '')).toBe(false);
  });
});
