export interface DomainErrorMapping {
  status: number;
  title: string;
  // Erro genérico: responde com type about:blank, sem entrada no catálogo de erros.
  generic?: true;
}

// Token de DI, para os testes poderem registrar mapeamentos dos próprios códigos.
export const DOMAIN_ERROR_MAPPINGS = Symbol('DOMAIN_ERROR_MAPPINGS');

export type DomainErrorMappings = Readonly<Record<string, DomainErrorMapping>>;

// Todo código de DomainError lançado pelos módulos precisa estar aqui. Código sem mapa vira 500 e vai para o log, então a falta aparece em vez de passar em silêncio.
export const domainErrorMappings: DomainErrorMappings = {
  // Invariantes da RN-01. O Zod já recusa esses casos com 400 antes de chegar ao domínio;
  // o erro de domínio é a segunda barreira e responde com o mesmo status.
  'invalid-location-name': { status: 400, title: 'Invalid location name' },
  'invalid-location-description': { status: 400, title: 'Invalid location description' },
  'invalid-coordinates': { status: 400, title: 'Invalid coordinates' },
  // Só o domínio conhece a tabela categoria × ambiente, por isso este é 422 e não 400.
  'incompatible-environment': { status: 422, title: 'Incompatible environment' },
  'duplicate-location': { status: 409, title: 'Duplicate location' },
  // RN-05: o pedido está certo, mas conflita com o estado atual do local até o dia virar.
  'daily-edit-limit-reached': { status: 409, title: 'Daily edit limit reached' },
  'location-not-found': { status: 404, title: 'Not Found', generic: true },
  // Controle otimista (RN-04): é a resposta HTTP padrão para If-Match desatualizado.
  'stale-location-version': { status: 412, title: 'Precondition Failed', generic: true },
  // Falhas do Open-Meteo (RN-07). São do provedor, não do pedido, por isso 5xx e type genérico.
  'weather-provider-unavailable': { status: 502, title: 'Bad Gateway', generic: true },
  // O 429 do provedor nunca é repassado: para o cliente, a API é que está indisponível por um tempo.
  'weather-provider-rate-limited': { status: 503, title: 'Service Unavailable', generic: true },
  'weather-provider-timeout': { status: 504, title: 'Gateway Timeout', generic: true },
  // Circuito aberto: a API nem chama o provedor. Para o cliente é o mesmo que ele estar fora por um tempo.
  'weather-provider-circuit-open': { status: 503, title: 'Service Unavailable', generic: true },
};
