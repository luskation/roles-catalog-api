import express from 'express';
import { allowedMethods } from './allowed-methods';

function noop(): void {
  // Os handlers nunca são chamados; só o registro da rota importa.
}

describe('allowedMethods', () => {
  const app = express();
  app.get('/v1/things', noop);
  app.post('/v1/things', noop);
  app.delete('/v1/things/:id', noop);
  app.all('/{*path}', noop);

  it('lists every method of the matching routes, with HEAD implied by GET', () => {
    expect(allowedMethods(app, '/v1/things')).toEqual(['GET', 'HEAD', 'POST']);
  });

  it('matches parameterized paths', () => {
    expect(allowedMethods(app, '/v1/things/42')).toEqual(['DELETE']);
  });

  it('ignores catch-all routes that accept every method', () => {
    expect(allowedMethods(app, '/v1/unknown')).toEqual([]);
  });

  it('returns an empty list for something that is not an Express app', () => {
    expect(allowedMethods({}, '/v1/things')).toEqual([]);
    expect(allowedMethods(null, '/v1/things')).toEqual([]);
  });
});
