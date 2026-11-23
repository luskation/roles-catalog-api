import { FakeClock } from '../../../test/support/fake-clock';
import {
  CircuitBreaker,
  CircuitOpenError,
  DEFAULT_CIRCUIT_BREAKER_OPTIONS,
  type StateChange,
} from './circuit-breaker';

class Outage extends Error {}
class NotAnOutage extends Error {}

const OPTIONS = { failureThreshold: 3, openDurationMs: 10_000 };

const isOutage = (error: unknown): boolean => error instanceof Outage;
const succeed = (): Promise<string> => Promise.resolve('ok');
const failWith = (error: Error) => (): Promise<string> => Promise.reject(error);

describe('CircuitBreaker', () => {
  let clock: FakeClock;
  let changes: StateChange[];
  let circuit: CircuitBreaker;

  beforeEach(() => {
    clock = new FakeClock('2026-11-23T12:00:00.000Z');
    changes = [];
    circuit = new CircuitBreaker(clock, OPTIONS, (change) => changes.push(change));
  });

  const run = (task: () => Promise<string>): Promise<string> => circuit.execute(task, isOutage);

  async function failTimes(times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      await expect(run(failWith(new Outage()))).rejects.toBeInstanceOf(Outage);
    }
  }

  async function open(): Promise<void> {
    await failTimes(OPTIONS.failureThreshold);
    expect(circuit.state).toBe('open');
  }

  describe('closed', () => {
    it('starts closed and lets calls through', async () => {
      expect(circuit.state).toBe('closed');
      await expect(run(succeed)).resolves.toBe('ok');
    });

    it('stays closed below the failure threshold', async () => {
      await failTimes(OPTIONS.failureThreshold - 1);

      expect(circuit.state).toBe('closed');
    });

    it('counts only consecutive failures: a success resets the count', async () => {
      await failTimes(OPTIONS.failureThreshold - 1);
      await run(succeed);
      await failTimes(OPTIONS.failureThreshold - 1);

      expect(circuit.state).toBe('closed');
    });

    it('does not count errors that are not outages', async () => {
      for (let i = 0; i < OPTIONS.failureThreshold; i++) {
        await expect(run(failWith(new NotAnOutage()))).rejects.toBeInstanceOf(NotAnOutage);
      }

      expect(circuit.state).toBe('closed');
    });

    it('opens on the failure threshold', async () => {
      await open();

      expect(changes).toEqual([{ from: 'closed', to: 'open' }]);
    });
  });

  describe('open', () => {
    it('rejects right away, without running the task', async () => {
      await open();
      const task = jest.fn(succeed);

      await expect(circuit.execute(task, isOutage)).rejects.toBeInstanceOf(CircuitOpenError);
      expect(task).not.toHaveBeenCalled();
    });

    it('tells how long it stays open', async () => {
      await open();
      clock.advance(4_000);

      await expect(run(succeed)).rejects.toMatchObject({ retryAfterMs: 6_000 });
    });

    it('stays open until the open duration is over', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs - 1);

      expect(circuit.state).toBe('open');
      await expect(run(succeed)).rejects.toBeInstanceOf(CircuitOpenError);
    });
  });

  describe('half-open', () => {
    it('turns half-open once the open duration is over', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs);

      expect(circuit.state).toBe('half-open');
    });

    it('closes when the trial call works', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs);

      await expect(run(succeed)).resolves.toBe('ok');

      expect(circuit.state).toBe('closed');
      expect(changes).toEqual([
        { from: 'closed', to: 'open' },
        { from: 'open', to: 'half-open' },
        { from: 'half-open', to: 'closed' },
      ]);
    });

    it('opens again for a full duration when the trial call fails', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs);

      await failTimes(1);

      expect(circuit.state).toBe('open');
      await expect(run(succeed)).rejects.toMatchObject({ retryAfterMs: OPTIONS.openDurationMs });
    });

    it('lets a single trial call through at a time', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs);

      let finishTrial = (): void => undefined;
      const trial = run(
        () =>
          new Promise<string>((resolve) => {
            finishTrial = () => {
              resolve('ok');
            };
          }),
      );

      await expect(run(succeed)).rejects.toBeInstanceOf(CircuitOpenError);

      finishTrial();
      await expect(trial).resolves.toBe('ok');
      expect(circuit.state).toBe('closed');
    });

    it('allows a new trial when the last one ended in an error that is not an outage', async () => {
      await open();
      clock.advance(OPTIONS.openDurationMs);

      await expect(run(failWith(new NotAnOutage()))).rejects.toBeInstanceOf(NotAnOutage);

      expect(circuit.state).toBe('half-open');
      await expect(run(succeed)).resolves.toBe('ok');
      expect(circuit.state).toBe('closed');
    });
  });

  it('opens after 5 consecutive failures and stays open for 30 s by default', () => {
    expect(DEFAULT_CIRCUIT_BREAKER_OPTIONS).toEqual({
      failureThreshold: 5,
      openDurationMs: 30_000,
    });
  });
});
