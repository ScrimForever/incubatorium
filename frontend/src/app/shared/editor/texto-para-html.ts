import { limparHtml } from './limpar-html';

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

/**
 * Converte texto puro (com `\n`) em parágrafos HTML: sem isso o Quill junta
 * todas as linhas num parágrafo só. Valor que já começa com tag passa só pela
 * limpeza (`limparHtml`): é por aqui que todo HTML gravado chega à tela.
 */
export function textoParaHtml(valor: string): string {
  if (!valor.trim()) {
    return valor;
  }
  if (valor.trimStart().startsWith('<')) {
    return limparHtml(valor);
  }
  return valor
    .split(/\r?\n/)
    .map((linha) => `<p>${linha.replace(/[&<>"]/g, (c) => ESCAPES[c]) || '<br>'}</p>`)
    .join('');
}
