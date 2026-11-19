import { resolveRequestId } from './request-id';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it.each([
    '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
    '3F2B8C1E-9D4A-4C6B-8E2F-1A2B3C4D5E6F',
    '01890a5d-ac96-774b-bcce-b302099a8057',
  ])('keeps a valid UUID (%s)', (id) => {
    expect(resolveRequestId(id)).toBe(id);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['not a UUID', 'abc'],
    ['UUID with extra text', '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f\nforged log line'],
    ['repeated header', ['3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f']],
  ])('generates a new UUID when the header is %s', (_case, header) => {
    expect(resolveRequestId(header)).toMatch(UUID_V4);
  });
});
