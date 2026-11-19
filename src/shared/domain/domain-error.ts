export abstract class DomainError extends Error {
  // Identificador estável, usado também como âncora no catálogo de erros
  abstract readonly code: string;

  // Campos extras expostos ao cliente, ex.: `{ conflictingLocationId }`.
  readonly details: Readonly<Record<string, unknown>>;

  protected constructor(message: string, details: Readonly<Record<string, unknown>> = {}) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}
