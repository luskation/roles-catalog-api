import { DailyEditLimitError, EDIT_DAY_TIME_ZONE, nextEditAllowedAt } from './edit-limit';
import { Location } from './location';

const CREATED_AT = new Date('2026-11-19T15:00:00.000Z');

// Horários de parede em São Paulo (UTC-3 desde 2019, sem horário de verão).
const SP = (wallClock: string): Date => new Date(`${wallClock}-03:00`);

function editedAt(lastEditedAt: Date): Location {
  return Location.create(
    {
      name: 'Parque Ibirapuera',
      description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
      category: 'park',
      environment: 'urban',
      coordinates: { lat: -23.5874, lon: -46.6576 },
    },
    CREATED_AT,
  ).update({ name: 'Parque do Ibirapuera' }, lastEditedAt);
}

describe('daily edit limit (RN-05)', () => {
  it('counts the day in America/Sao_Paulo', () => {
    expect(EDIT_DAY_TIME_ZONE).toBe('America/Sao_Paulo');
  });

  describe('nextEditAllowedAt', () => {
    it.each([
      ['mid-afternoon', SP('2026-11-20T15:30:00'), SP('2026-11-21T00:00:00')],
      ['23:59', SP('2026-11-20T23:59:59.999'), SP('2026-11-21T00:00:00')],
      ['00:00 sharp', SP('2026-11-21T00:00:00'), SP('2026-11-22T00:00:00')],
      // 01:00 UTC do dia 21 ainda é dia 20 em São Paulo.
      [
        'a time already on the next day in UTC',
        new Date('2026-11-21T01:00:00Z'),
        SP('2026-11-21T00:00:00'),
      ],
      ['the last day of the year', SP('2026-12-31T20:00:00'), SP('2027-01-01T00:00:00')],
      // Horário de verão de 2018/2019 (UTC-2): prova que o fuso vem da base do Intl, não de um -3 fixo.
      [
        'a day under the old daylight saving time',
        new Date('2019-01-10T12:00:00Z'),
        new Date('2019-01-11T02:00:00Z'),
      ],
    ])('is the next midnight in São Paulo after an edit at %s', (_, lastEditedAt, expected) => {
      expect(nextEditAllowedAt(lastEditedAt)).toEqual(expected);
    });
  });

  describe('Location.update', () => {
    it('allows the first edit on the day the location was created', () => {
      const location = Location.create(
        {
          name: 'Parque Ibirapuera',
          description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
          category: 'park',
          environment: 'urban',
          coordinates: { lat: -23.5874, lon: -46.6576 },
        },
        CREATED_AT,
      );

      expect(location.update({ name: 'Parque do Ibirapuera' }, CREATED_AT).version).toBe(2);
    });

    it('rejects a second edit on the same day and says when the next one is allowed', () => {
      const location = editedAt(SP('2026-11-20T09:00:00'));

      expect(() =>
        location.update(
          { description: 'Parque com lagos, museus e muita sombra.' },
          SP('2026-11-20T18:00:00'),
        ),
      ).toThrow(
        expect.objectContaining({
          code: 'daily-edit-limit-reached',
          details: { nextEditAllowedAt: '2026-11-21T03:00:00.000Z' },
        }),
      );
    });

    it('rejects at 23:59 and allows at 00:00 of the next day', () => {
      const location = editedAt(SP('2026-11-20T23:00:00'));
      const changes = { description: 'Parque com lagos, museus e muita sombra.' };

      expect(() => location.update(changes, SP('2026-11-20T23:59:59.999'))).toThrow(
        DailyEditLimitError,
      );
      expect(location.update(changes, SP('2026-11-21T00:00:00')).lastEditedAt).toEqual(
        SP('2026-11-21T00:00:00'),
      );
    });

    it('uses the São Paulo day, not the UTC day', () => {
      // 20:00 e 22:00 de São Paulo caem em dias UTC diferentes (23:00Z do dia 20 e 01:00Z do dia 21)...
      const location = editedAt(SP('2026-11-20T20:00:00'));

      // ...mas são o mesmo dia em São Paulo.
      expect(() =>
        location.update(
          { description: 'Parque com lagos, museus e muita sombra.' },
          SP('2026-11-20T22:00:00'),
        ),
      ).toThrow(DailyEditLimitError);
    });

    it('lets a no-op edit through on a blocked day, as it is not an edit', () => {
      const location = editedAt(SP('2026-11-20T09:00:00'));

      expect(location.update({ name: 'Parque do Ibirapuera' }, SP('2026-11-20T18:00:00'))).toBe(
        location,
      );
    });
  });
});
