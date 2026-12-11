/**
 * Data e hora em PT-BR (dd/mm/aaaa hh:mm). Data inválida vira string vazia,
 * e não "Invalid Date".
 */
export function formatarQuando(iso: string): string {
  const data = new Date(iso);
  return Number.isNaN(data.getTime())
    ? ''
    : new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(data);
}

/**
 * A data cai no período? `desde` e `ate` são `aaaa-mm-dd` do `<input type="date">`;
 * vazio é sem limite. Compara só o dia (os 10 primeiros caracteres do ISO).
 */
export function noPeriodo(iso: string | null | undefined, desde: string, ate: string): boolean {
  if (!desde && !ate) return true;
  if (!iso) return false;
  const dia = iso.slice(0, 10);
  return (!desde || dia >= desde) && (!ate || dia <= ate);
}
