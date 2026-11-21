import { KeyedLock } from './keyed-lock';

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('KeyedLock', () => {
  let lock: KeyedLock;

  beforeEach(() => {
    lock = new KeyedLock();
  });

  it('returns what the task returns', async () => {
    await expect(lock.run('park', () => Promise.resolve(42))).resolves.toBe(42);
  });

  it('runs tasks with the same key one at a time, in arrival order', async () => {
    const events: string[] = [];
    const task = (name: string) => async (): Promise<void> => {
      events.push(`${name}:start`);
      await tick();
      events.push(`${name}:end`);
    };

    await Promise.all([lock.run('park', task('a')), lock.run('park', task('b'))]);

    expect(events).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });

  it('runs tasks with different keys at the same time', async () => {
    const events: string[] = [];
    const task = (name: string) => async (): Promise<void> => {
      events.push(`${name}:start`);
      await tick();
      events.push(`${name}:end`);
    };

    await Promise.all([lock.run('park', task('a')), lock.run('lake', task('b'))]);

    expect(events).toEqual(['a:start', 'b:start', 'a:end', 'b:end']);
  });

  it('releases the key when the task fails', async () => {
    await expect(lock.run('park', () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');

    await expect(lock.run('park', () => Promise.resolve('next'))).resolves.toBe('next');
  });

  it('forgets a key once nothing is waiting on it', async () => {
    await lock.run('park', () => Promise.resolve());

    expect(lock.size).toBe(0);
  });
});
