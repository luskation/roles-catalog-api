import { loggerOptions } from './logger.options';

type PinoHttp = { transport?: { target: string } };

const transportOf = (pretty?: boolean): PinoHttp['transport'] =>
  (loggerOptions('info', pretty).pinoHttp as PinoHttp).transport;

describe('loggerOptions', () => {
  it('prints with pino-pretty when asked to', () => {
    expect(transportOf(true)).toMatchObject({ target: 'pino-pretty' });
  });

  it('prints plain JSON otherwise', () => {
    expect(transportOf(false)).toBeUndefined();
  });

  describe('by default', () => {
    const { isTTY } = process.stdout;
    const setTTY = (value: boolean): void => {
      Object.defineProperty(process.stdout, 'isTTY', { value, configurable: true });
    };

    afterEach(() => {
      setTTY(isTTY);
    });

    it('uses pino-pretty in a terminal when it is installed, as in development', () => {
      setTTY(true);

      expect(transportOf()).toMatchObject({ target: 'pino-pretty' });
    });

    it('never asks for pino-pretty outside a terminal', () => {
      setTTY(false);

      expect(transportOf()).toBeUndefined();
    });
  });
});
