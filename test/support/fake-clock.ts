import { Clock } from '../../src/shared/domain/clock';

// Relógio controlado pelo teste: fica parado até alguém mudar a hora.
export class FakeClock extends Clock {
  private current: Date;

  constructor(start: Date | string = '2026-11-19T15:00:00.000Z') {
    super();
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date | string): void {
    this.current = new Date(date);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
