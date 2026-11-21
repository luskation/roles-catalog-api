import { Injectable } from '@nestjs/common';

@Injectable()
export class KeyedLock {
  // Fim da fila de cada chave: a promise que a próxima tarefa precisa esperar.
  private readonly tails = new Map<string, Promise<void>>();

  get size(): number {
    return this.tails.size;
  }

  async run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release = (): void => undefined;
    const done = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => done);
    this.tails.set(key, tail);

    await previous;
    try {
      return await task();
    } finally {
      release();
      // Ninguém entrou na fila depois desta tarefa: a chave pode sair do mapa.
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
