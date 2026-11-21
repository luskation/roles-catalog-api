// Número mínimo de inserções, remoções e trocas para transformar `a` em `b`.
// Conta por code point (Array.from), para um emoji ou um caractere fora do BMP valer uma edição só.
export function levenshtein(a: string, b: string): number {
  const source = Array.from(a);
  const target = Array.from(b);

  // Só duas linhas da matriz: a anterior e a atual.
  let previous = Array.from({ length: target.length + 1 }, (_, index) => index);

  for (const [i, sourceChar] of source.entries()) {
    const current = [i + 1];

    for (const [j, targetChar] of target.entries()) {
      const substitution = (previous[j] ?? 0) + (sourceChar === targetChar ? 0 : 1);
      const insertion = (current[j] ?? 0) + 1;
      const deletion = (previous[j + 1] ?? 0) + 1;
      current.push(Math.min(substitution, insertion, deletion));
    }

    previous = current;
  }

  return previous[target.length] ?? 0;
}
