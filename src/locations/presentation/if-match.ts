const STRONG_VERSION_TAG = /^"([1-9]\d*)"$/;

export function parseIfMatch(header: string): number[] {
  return header
    .split(',')
    .map((tag) => STRONG_VERSION_TAG.exec(tag.trim())?.[1])
    .filter((version) => version !== undefined)
    .map(Number);
}
