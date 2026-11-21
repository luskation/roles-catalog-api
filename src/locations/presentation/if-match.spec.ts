import { parseIfMatch } from './if-match';

describe('parseIfMatch', () => {
  it.each([
    ['"1"', [1]],
    ['"12"', [12]],
    ['"1", "2"', [1, 2]],
    ['"1",W/"2", "3"', [1, 3]],
  ])('reads the versions in %s', (header, expected) => {
    expect(parseIfMatch(header)).toEqual(expected);
  });

  it.each([
    ['a weak ETag, as If-Match uses strong comparison', 'W/"1"'],
    ['the wildcard, which would skip the lost-update check', '*'],
    ['an unquoted value', '1'],
    ['a value that is not a version', '"abc"'],
    ['a leading zero, which never matches the ETag we send', '"01"'],
    ['an empty header', ''],
  ])('reads no version from %s', (_, header) => {
    expect(parseIfMatch(header)).toEqual([]);
  });
});
