import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const httpUrl = z.url({ protocol: /^https?$/, error: 'must be an http(s) URL' });

const positiveInt = z.coerce.number().int().positive();

const requiredString = z.string({
  error: (issue) => (issue.input === undefined ? 'is required' : undefined),
});

export const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  // Lista separada por vírgula. Vazio vira [] e o CORS fica desligado.
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(httpUrl)),
  // As outras variáveis têm .default, mas MONGODB_URI e MONGODB_DB não, porque são obrigatórias. Se faltar alguma delas, o app não inicia.
  MONGODB_URI: requiredString.regex(
    /^mongodb(\+srv)?:\/\//,
    'must start with mongodb:// or mongodb+srv://',
  ),
  MONGODB_DB: requiredString.trim().min(1),
  OPEN_METEO_BASE_URL: httpUrl.default('https://api.open-meteo.com/v1'),
  WEATHER_CACHE_TTL_SECONDS: positiveInt.default(3600),
  DUPLICATE_RADIUS_METERS: positiveInt.default(100),
});

export type Env = z.infer<typeof envSchema>;
