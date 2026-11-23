import { HttpException, HttpStatus } from '@nestjs/common';
import {
  IF_MATCH_REQUIRED,
  IF_MATCH_WILDCARD_REJECTED,
  parseIfMatch,
  requireIfMatch,
} from './if-match';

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

describe('requireIfMatch', () => {
  function rejection(header: string | undefined): HttpException {
    try {
      requireIfMatch(header);
    } catch (error) {
      if (error instanceof HttpException) return error;
    }
    throw new Error('expected an HttpException');
  }

  it('reads the versions of a header with ETags', () => {
    expect(requireIfMatch('"3"')).toEqual([3]);
  });

  it('leaves an ETag that matches no version to the use case, which answers 412', () => {
    expect(requireIfMatch('"abc"')).toEqual([]);
  });

  it('answers 428 when the header is missing', () => {
    const error = rejection(undefined);

    expect(error.getStatus()).toBe(HttpStatus.PRECONDITION_REQUIRED);
    expect(error.message).toBe(IF_MATCH_REQUIRED);
  });

  it.each(['*', ' * '])('answers 428 to the wildcard %j', (header) => {
    const error = rejection(header);

    expect(error.getStatus()).toBe(HttpStatus.PRECONDITION_REQUIRED);
    expect(error.message).toBe(IF_MATCH_WILDCARD_REJECTED);
  });
});
