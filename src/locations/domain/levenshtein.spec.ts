import { levenshtein } from './levenshtein';

describe('levenshtein', () => {
  it.each([
    ['', '', 0],
    ['abc', '', 3],
    ['', 'abc', 3],
    ['ibirapuera', 'ibirapuera', 0],
    ['ibirapuera', 'ibirapuerra', 1],
    ['kitten', 'sitting', 3],
    ['flaw', 'lawn', 2],
  ])('distance between "%s" and "%s" is %d', (a, b, expected) => {
    expect(levenshtein(a, b)).toBe(expected);
    expect(levenshtein(b, a)).toBe(expected);
  });

  it('counts characters as code points, so an emoji is one edit', () => {
    expect(levenshtein('lago 🌳', 'lago 🌲')).toBe(1);
  });
});
