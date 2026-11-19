import { characterCount } from './character-count';

describe('characterCount', () => {
  it.each([
    ['', 0],
    ['abc', 3],
    ['Jaraguá', 7],
    ['Jaraguá', 7], // "a" + acento combinante: 1 caractere visível
    ['🌳🌳', 2], // 2 unidades UTF-16 cada
    ['👨‍👩‍👧', 1], // emoji composto por 5 code points
  ])('counts "%s" as %d', (value, expected) => {
    expect(characterCount(value)).toBe(expected);
  });
});
