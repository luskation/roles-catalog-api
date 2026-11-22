import type { ThrottlerStorage } from '@nestjs/throttler';

// O pacote não exporta o tipo do registro, só a interface do storage.
type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

// Para suítes que fazem dezenas de requisições à mesma rota em segundos: o limite é testado em rate-limit.e2e-spec.ts e aqui só atrapalharia o que a suíte quer verificar.
export class UnlimitedThrottlerStorage implements ThrottlerStorage {
  increment(): Promise<ThrottlerStorageRecord> {
    return Promise.resolve({
      totalHits: 1,
      timeToExpire: 0,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  }
}
