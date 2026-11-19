// Conta caracteres como a pessoa enxerga (grafemas), não unidades UTF-16: um emoji conta 1. Usado em todos os limites de tamanho de texto do domínio.
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function characterCount(value: string): number {
  return Array.from(graphemes.segment(value)).length;
}
