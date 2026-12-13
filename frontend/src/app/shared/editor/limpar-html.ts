import DOMPurify from 'dompurify';

/**
 * Tira do HTML do editor o que pode executar código (script, `on*`, `javascript:`)
 * e mantém o que o Quill grava: as tags da barra, `class` (`ql-size-*`, `ql-align-*`,
 * `ql-indent-*`), `style` (cor e destaque), `data-list` e o `target` do link.
 *
 * Por quê: o `getSemanticHTML()` do Quill 2.0.3 tem XSS conhecido e sem correção
 * (GHSA-v3m3-f69x-jf25), e a API grava o HTML que chegar. Limpar ao gravar e ao
 * exibir protege quem abre o plano, inclusive de conteúdo gravado sem passar pelo editor.
 */
export function limparHtml(html: string): string {
  if (!html) {
    return '';
  }
  return DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
}
