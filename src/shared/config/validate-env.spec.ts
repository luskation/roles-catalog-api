import { validateEnv } from './validate-env';

const required = {
  MONGODB_URI: 'mongodb://localhost:27017',
  MONGODB_DB: 'roles',
};

function expectInvalid(raw: Record<string, unknown>, variable: string): void {
  expect(() => validateEnv(raw)).toThrow(new RegExp(`\\b${variable}\\b`));
}

describe('validateEnv', () => {
  it('applies defaults when only required variables are set', () => {
    expect(validateEnv(required)).toEqual({
      PORT: 3000,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: [],
      MONGODB_URI: 'mongodb://localhost:27017',
      MONGODB_DB: 'roles',
      OPEN_METEO_BASE_URL: 'https://api.open-meteo.com/v1',
      WEATHER_CACHE_TTL_SECONDS: 3600,
      DUPLICATE_RADIUS_METERS: 100,
    });
  });

  it('coerces numeric strings and splits CORS origins', () => {
    const env = validateEnv({
      ...required,
      PORT: '8080',
      WEATHER_CACHE_TTL_SECONDS: '600',
      DUPLICATE_RADIUS_METERS: '250',
      CORS_ORIGINS: ' http://localhost:5173 , https://roles.example.com ',
    });

    expect(env.PORT).toBe(8080);
    expect(env.WEATHER_CACHE_TTL_SECONDS).toBe(600);
    expect(env.DUPLICATE_RADIUS_METERS).toBe(250);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://roles.example.com']);
  });

  it('treats an empty CORS_ORIGINS as CORS disabled', () => {
    expect(validateEnv({ ...required, CORS_ORIGINS: '' }).CORS_ORIGINS).toEqual([]);
  });

  it('accepts an Atlas SRV connection string', () => {
    const uri = 'mongodb+srv://user:pass@cluster0.example.mongodb.net/?retryWrites=true';

    expect(validateEnv({ ...required, MONGODB_URI: uri }).MONGODB_URI).toBe(uri);
  });

  it('ignores unrelated variables from the process environment', () => {
    expect(validateEnv({ ...required, PATH: '/usr/bin' })).not.toHaveProperty('PATH');
  });

  it.each(['MONGODB_URI', 'MONGODB_DB'])('rejects a missing %s', (variable) => {
    const raw = Object.fromEntries(Object.entries(required).filter(([key]) => key !== variable));

    expect(() => validateEnv(raw)).toThrow(`${variable}: is required`);
  });

  it.each([
    ['MONGODB_URI', 'postgres://localhost:5432'],
    ['MONGODB_DB', ''],
    ['PORT', 'abc'],
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', '3000.5'],
    ['LOG_LEVEL', 'verbose'],
    ['CORS_ORIGINS', 'not-a-url'],
    ['OPEN_METEO_BASE_URL', 'api.open-meteo.com'],
    ['WEATHER_CACHE_TTL_SECONDS', '0'],
    ['DUPLICATE_RADIUS_METERS', '-1'],
  ])('rejects an invalid %s (%s)', (variable, value) => {
    expectInvalid({ ...required, [variable]: value }, variable);
  });

  it('reports every invalid variable at once', () => {
    for (const variable of ['MONGODB_URI', 'MONGODB_DB', 'PORT']) {
      expectInvalid({ PORT: 'abc' }, variable);
    }
  });

  it('never echoes the received values, which may hold credentials', () => {
    const secret = 's3cr3t-password';

    const run = (): unknown =>
      validateEnv({ ...required, MONGODB_URI: `postgres://user:${secret}@host` });

    expect(run).toThrow(/MONGODB_URI/);
    expect(run).not.toThrow(secret);
  });
});
