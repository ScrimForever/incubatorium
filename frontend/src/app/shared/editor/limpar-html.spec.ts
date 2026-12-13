import Quill from 'quill';

import { EDITOR_CONFIG, valorDoEditor } from './editor-config';
import { limparHtml } from './limpar-html';

describe('limparHtml', () => {
  let area: HTMLElement;
  let editor: Quill;

  beforeEach(() => {
    area = document.createElement('div');
    const alvo = document.createElement('div');
    area.appendChild(alvo);
    document.body.appendChild(area);
    editor = new Quill(alvo, {
      theme: 'snow',
      modules: EDITOR_CONFIG.modules,
      formats: EDITOR_CONFIG.formats,
    });
  });

  afterEach(() => area.remove());

  /** Como o navegador monta o HTML ao exibir (ex.: descarta a quebra logo após `<pre>`). */
  function comoONavegadorLe(html: string): string {
    const molde = document.createElement('template');
    molde.innerHTML = html;
    return molde.innerHTML;
  }

  /** Um parágrafo com cada formato da barra, como o incubado escreveria. */
  function escreverTudo(): void {
    const linha = (texto: string, formatos: Record<string, unknown> = {}, bloco = {}) => {
      editor.insertText(editor.getLength() - 1, texto, formatos);
      editor.insertText(editor.getLength() - 1, '\n', bloco);
    };
    linha('Título', {}, { header: 2 });
    linha('Subtítulo', {}, { header: 3 });
    linha('negrito itálico', { bold: true, italic: true });
    linha('sublinhado tachado', { underline: true, strike: true });
    linha('pequeno', { size: 'small' });
    linha('enorme', { size: 'huge' });
    linha('vermelho com destaque', { color: '#e60000', background: '#ffff00' });
    linha('H2O', { script: 'sub' });
    linha('x2', { script: 'super' });
    linha('item numerado', {}, { list: 'ordered' });
    linha('marcador', {}, { list: 'bullet' });
    linha('tarefa', {}, { list: 'check' });
    linha('recuado', {}, { indent: 2 });
    linha('centro', {}, { align: 'center' });
    linha('direita', {}, { align: 'right' });
    linha('justificado', {}, { align: 'justify' });
    linha('citação', {}, { blockquote: true });
    linha('const a = 1 < 2;', {}, { 'code-block': true });
    linha('site', { link: 'https://teccampos.com.br' });
    linha('espaços  duplos   e acentuação: ção, é, ü & <menor>');
  }

  it('a tela fica igual com o HTML que o editor grava, em todos os formatos da barra', () => {
    escreverTudo();
    const html = valorDoEditor(editor);

    expect(html).toContain('ql-size-huge');
    expect(html).toContain('color:');
    expect(html).toContain('target="_blank"');
    expect(limparHtml(html)).toBe(comoONavegadorLe(html));
  });

  it('o editor reabre o texto limpo igual ao texto sem limpar', () => {
    escreverTudo();
    const html = valorDoEditor(editor);

    // A lista de tarefas já volta como marcadores sem o DOMPurify: é do getSemanticHTML.
    expect(editor.clipboard.convert({ html: limparHtml(html) })).toEqual(
      editor.clipboard.convert({ html }),
    );
  });

  it('mantém o texto simples já gravado nos planos', () => {
    const gravado = '<p>Nossa empresa atende 30 clientes em Campos.</p><p>Meta: 50.</p>';
    expect(limparHtml(gravado)).toBe(gravado);
  });

  it('tira script, eventos e links javascript', () => {
    const ataque =
      '<p>ok<script>alert(1)</script><img src=x onerror="alert(2)">' +
      '<a href="javascript:alert(3)">clique</a><span onmouseover="alert(4)">x</span></p>';

    const limpo = limparHtml(ataque);

    expect(limpo).not.toContain('script');
    expect(limpo).not.toContain('onerror');
    expect(limpo).not.toContain('javascript:');
    expect(limpo).not.toContain('onmouseover');
    expect(limpo).toContain('ok');
    expect(limpo).toContain('clique');
  });

  it('texto vazio continua vazio', () => {
    expect(limparHtml('')).toBe('');
  });
});
