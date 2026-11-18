import { envSchema, type Env } from './env.schema';

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);

  if (result.success) {
    return result.data;
  }

  // Só o nome da variável e a regra entram na mensagem, nunca o valor: valores
  // como o MONGODB_URI podem conter credenciais e acabariam vazando nos logs.
  const problems = result.error.issues
    .map((issue) => `  - ${String(issue.path[0] ?? '(root)')}: ${issue.message}`)
    .sort();

  throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
}
