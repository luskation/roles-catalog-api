import { InvalidLocationNameError, LocationName, normalizeName } from './location-name';

describe('LocationName', () => {
  describe('create', () => {
    it('trims and collapses inner whitespace, including tabs and line breaks', () => {
      expect(LocationName.create('  Parque \t do\n\n  Ibirapuera  ').value).toBe(
        'Parque do Ibirapuera',
      );
    });

    it('stores the Unicode NFC form, so the same name has a single representation', () => {
      const decomposed = 'Café do Mirante'; // "e" + acento combinante

      expect(LocationName.create(decomposed).value).toBe('Café do Mirante');
    });

    it('keeps the original casing and accents', () => {
      expect(LocationName.create('Pico do Jaraguá').value).toBe('Pico do Jaraguá');
    });

    it.each([
      ['3 characters', 'Rio'],
      ['100 characters', 'a'.repeat(100)],
      ['3 characters after trimming', '   Lua   '],
      ['3 accented characters', 'Açú'],
    ])('accepts %s', (_case, raw) => {
      expect(() => LocationName.create(raw)).not.toThrow();
    });

    it.each([
      ['empty', ''],
      ['only whitespace', '   \t  '],
      ['2 characters', 'ab'],
      ['2 characters after trimming', '   ab   '],
      ['101 characters', 'a'.repeat(101)],
    ])('rejects %s', (_case, raw) => {
      expect(() => LocationName.create(raw)).toThrow(InvalidLocationNameError);
    });

    it('counts characters as people see them, not UTF-16 code units', () => {
      // Cada 🌳 ocupa 2 unidades UTF-16 e 👨‍👩‍👧 ocupa 8; os dois contam como 1 caractere.
      expect(() => LocationName.create('👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧')).not.toThrow();
      expect(() => LocationName.create('👨‍👩‍👧👨‍👩‍👧')).toThrow(InvalidLocationNameError);
      expect(() => LocationName.create('🌳🌳')).toThrow(InvalidLocationNameError);
      expect(() => LocationName.create('🌳🌳🌳')).not.toThrow();
      expect(() => LocationName.create('🌳'.repeat(100))).not.toThrow();
      expect(() => LocationName.create('🌳'.repeat(101))).toThrow(InvalidLocationNameError);
    });

    it('exposes the error code used by the HTTP layer', () => {
      expect(() => LocationName.create('ab')).toThrow(
        expect.objectContaining({ code: 'invalid-location-name' }),
      );
    });
  });

  describe('normalized', () => {
    it.each([
      ['Parque Ibirapuera', 'parque ibirapuera'],
      ['Cachoeira do Saltão!', 'cachoeira do saltao'],
      ['Pico-do-Jaraguá', 'pico do jaragua'],
      ['Mirante (Zona Sul), SP.', 'mirante zona sul sp'],
      ['  JARDIM   BOTÂNICO  ', 'jardim botanico'],
      ['Ç ã é ô ü', 'c a e o u'],
    ])('turns "%s" into "%s"', (raw, expected) => {
      expect(LocationName.create(raw).normalized()).toBe(expected);
    });

    it('gives the same result for composed and decomposed accents', () => {
      expect(LocationName.create('Jaraguá').normalized()).toBe(
        LocationName.create('Jaraguá').normalized(),
      );
    });
  });

  describe('normalizeName', () => {
    it('applies the same normalization as LocationName to free text', () => {
      const name = LocationName.create('Cachoeira do Saltão!');

      expect(normalizeName('Cachoeira do Saltão!')).toBe(name.normalized());
    });

    it('accepts text shorter than a valid name, as search terms are', () => {
      expect(normalizeName('  Sã ')).toBe('sa');
    });

    it('turns text made only of punctuation into an empty string', () => {
      expect(normalizeName('.*+?')).toBe('');
    });
  });
});
