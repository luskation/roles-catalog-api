import { DomainError } from '../../shared/domain/domain-error';

export const EDIT_DAY_TIME_ZONE = 'America/Sao_Paulo';

export class DailyEditLimitError extends DomainError {
  readonly code = 'daily-edit-limit-reached';

  constructor(id: string, nextEditAllowedAt: Date) {
    const next = nextEditAllowedAt.toISOString();

    super(
      `Location ${id} was already edited today (${EDIT_DAY_TIME_ZONE}). The next edit is allowed at ${next}.`,
      { nextEditAllowedAt: next },
    );
  }
}

const wallClock = new Intl.DateTimeFormat('en-US', {
  timeZone: EDIT_DAY_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

// Diferença entre o relógio de São Paulo e o UTC naquele instante. Vem da base de fusos do Intl, e não de um -3 fixo, para acompanhar qualquer mudança de horário de verão.
function offsetMs(instant: Date): number {
  const parts = wallClock.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value);

  const wallClockAsUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  // O formatter não tem milissegundos; compara com o instante truncado no segundo.
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;

  return wallClockAsUtc - truncated;
}

// Meia-noite de São Paulo seguinte à última edição: a partir dela o local pode ser editado de novo.
export function nextEditAllowedAt(lastEditedAt: Date): Date {
  const local = new Date(lastEditedAt.getTime() + offsetMs(lastEditedAt));
  const nextMidnightAsUtc = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() + 1,
  );

  // O offset pode ser outro na meia-noite seguinte (troca de horário de verão): recalcula nela.
  const guess = new Date(nextMidnightAsUtc - offsetMs(lastEditedAt));
  return new Date(nextMidnightAsUtc - offsetMs(guess));
}
