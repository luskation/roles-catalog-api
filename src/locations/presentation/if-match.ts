import { HttpException, HttpStatus } from '@nestjs/common';

const STRONG_VERSION_TAG = /^"([1-9]\d*)"$/;

export const IF_MATCH_REQUIRED =
  'The If-Match header is required. Send the ETag from the last read of this location.';
export const IF_MATCH_WILDCARD_REJECTED =
  'If-Match: * is not accepted. Send the ETag from the last read of this location.';

export function parseIfMatch(header: string): number[] {
  return header
    .split(',')
    .map((tag) => STRONG_VERSION_TAG.exec(tag.trim())?.[1])
    .filter((version) => version !== undefined)
    .map(Number);
}

// Updates and deletes need to know which version the client read. Without If-Match there is no
// way to tell. RFC 9110 lets `*` match any current version, which would skip the lost-update
// check that RN-04 requires, so it is refused the same way (428, as RFC 6585 allows).
export function requireIfMatch(header: string | undefined): number[] {
  if (header === undefined) {
    throw new HttpException(IF_MATCH_REQUIRED, HttpStatus.PRECONDITION_REQUIRED);
  }
  if (header.trim() === '*') {
    throw new HttpException(IF_MATCH_WILDCARD_REJECTED, HttpStatus.PRECONDITION_REQUIRED);
  }
  return parseIfMatch(header);
}
