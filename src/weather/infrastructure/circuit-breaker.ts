import type { Clock } from '../../shared/domain/clock';

export type CircuitState = 'closed' | 'open' | 'half-open';

export interface CircuitBreakerOptions {
  // Falhas seguidas que abrem o circuito.
  failureThreshold: number;
  // Quanto tempo o circuito fica aberto antes de deixar uma chamada de teste passar.
  openDurationMs: number;
}

// Cinco chamadas seguidas falhando já dizem que o provedor caiu: cada uma delas tentou até 3 vezes.
// Trinta segundos é pouco para o usuário e o bastante para não ficarmos martelando quem está fora.
export const DEFAULT_CIRCUIT_BREAKER_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  openDurationMs: 30_000,
};

export class CircuitOpenError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('Circuit is open');
    this.name = 'CircuitOpenError';
  }
}

export interface StateChange {
  from: CircuitState;
  to: CircuitState;
}

// Fechado, tudo passa e as falhas seguidas são contadas. Ao chegar no limite, o circuito abre e
// recusa tudo na hora, sem chamar ninguém. Passado o tempo aberto, ele fica meio-aberto e deixa uma
// única chamada de teste passar: se ela der certo, fecha de novo; se falhar, volta a abrir.
export class CircuitBreaker {
  private current: CircuitState = 'closed';
  private consecutiveFailures = 0;
  private openedAt = 0;
  private trialInFlight = false;

  constructor(
    private readonly clock: Clock,
    private readonly options: CircuitBreakerOptions = DEFAULT_CIRCUIT_BREAKER_OPTIONS,
    private readonly onStateChange: (change: StateChange) => void = () => undefined,
  ) {}

  get state(): CircuitState {
    if (this.current === 'open' && this.remainingOpenMs() === 0) return 'half-open';
    return this.current;
  }

  // isFailure decide o que conta como provedor fora do ar; o resto só passa adiante sem contar.
  async execute<T>(task: () => Promise<T>, isFailure: (error: unknown) => boolean): Promise<T> {
    this.admit();

    try {
      const result = await task();
      this.recordSuccess();
      return result;
    } catch (error) {
      if (isFailure(error)) this.recordFailure();
      else this.releaseTrial();
      throw error;
    }
  }

  private admit(): void {
    const state = this.state;

    if (state === 'open') throw new CircuitOpenError(this.remainingOpenMs());

    if (state === 'half-open') {
      // Só uma chamada de teste por vez. As outras esperam o resultado dela, como se ainda estivesse aberto.
      if (this.trialInFlight) throw new CircuitOpenError(0);
      this.moveTo('half-open');
      this.trialInFlight = true;
    }
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.trialInFlight = false;
    this.moveTo('closed');
  }

  private recordFailure(): void {
    this.trialInFlight = false;
    this.consecutiveFailures += 1;

    if (this.current === 'half-open' || this.consecutiveFailures >= this.options.failureThreshold) {
      this.openedAt = this.clock.now().getTime();
      this.moveTo('open');
    }
  }

  // Um erro que não conta como falha (ex.: 429) não diz se o provedor voltou. A próxima chamada testa de novo.
  private releaseTrial(): void {
    this.trialInFlight = false;
  }

  private remainingOpenMs(): number {
    const elapsed = this.clock.now().getTime() - this.openedAt;
    return Math.max(0, this.options.openDurationMs - elapsed);
  }

  private moveTo(to: CircuitState): void {
    const from = this.current;
    if (from === to) return;

    this.current = to;
    this.onStateChange({ from, to });
  }
}
