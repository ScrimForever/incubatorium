/**
 * Rolagem das telas em etapas (questionário e monitoramento). Suave para quem não
 * pediu menos movimento ao sistema; o foco vai junto, sem rolar de novo, para o
 * leitor de tela anunciar onde a pessoa chegou.
 */
export function rolarAte(top: number): void {
  const reduz = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  window.scrollTo({ top: Math.max(0, top), behavior: reduz ? 'auto' : 'smooth' });
}

export function focarSemRolar(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement)) {
    return;
  }
  if (!el.matches('input, select, textarea, button, [href], [tabindex]')) {
    el.setAttribute('tabindex', '-1');
  }
  el.focus({ preventScroll: true });
}

/**
 * Leva até `alvo`, descontando a faixa grudada no topo (`topo`), e foca o
 * primeiro campo dele — ou o próprio alvo, se não houver campo.
 */
export function rolarAteCampo(alvo: Element, topo: Element | null): void {
  const altura = topo?.getBoundingClientRect().height ?? 0;
  rolarAte(alvo.getBoundingClientRect().top + window.scrollY - altura - 16);
  focarSemRolar(alvo.querySelector('input:not([type=hidden]), select, textarea, button') ?? alvo);
}
