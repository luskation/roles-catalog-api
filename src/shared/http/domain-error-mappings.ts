export interface DomainErrorMapping {
  status: number;
  title: string;
}

// Token de DI, para os testes poderem registrar mapeamentos dos próprios códigos.
export const DOMAIN_ERROR_MAPPINGS = Symbol('DOMAIN_ERROR_MAPPINGS');

export type DomainErrorMappings = Readonly<Record<string, DomainErrorMapping>>;

// Todo código de DomainError lançado pelos módulos precisa estar aqui. Código sem mapa vira 500 e vai para o log, então a falta aparece em vez de passar em silêncio.
export const domainErrorMappings: DomainErrorMappings = {};
