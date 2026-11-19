import { METHODS } from 'node:http';

interface RouteLayer {
  route: { methods: Record<string, boolean | undefined> };
  match(path: string): unknown;
}

function isRouteLayer(layer: unknown): layer is RouteLayer {
  if (typeof layer !== 'object' || layer === null) return false;
  const { route, match } = layer as Partial<RouteLayer>;
  return typeof match === 'function' && typeof route?.methods === 'object';
}

function routerStack(app: unknown): unknown[] {
  const stack = (app as { router?: { stack?: unknown } } | null)?.router?.stack;
  return Array.isArray(stack) ? stack : [];
}

function enabledMethods(layer: RouteLayer): string[] {
  return Object.entries(layer.route.methods)
    .filter(([method, enabled]) => enabled === true && method !== '_all')
    .map(([method]) => method.toUpperCase());
}

// Métodos registrados para `path` num app Express 5, em ordem, com HEAD incluído junto com GET. Lista vazia significa que nenhuma rota casa com o caminho: é um 404 de verdade.
export function allowedMethods(app: unknown, path: string): string[] {
  const methods = new Set<string>();

  for (const layer of routerStack(app)) {
    if (!isRouteLayer(layer) || layer.match(path) === false) continue;

    const enabled = enabledMethods(layer);

    // O Nest monta os middlewares do consumer (logger, body-parser) como rotas que aceitam qualquer método; elas não são endpoints e fariam todo verbo parecer permitido.
    if (enabled.length >= METHODS.length) continue;

    for (const method of enabled) methods.add(method);
  }

  // O Express responde HEAD com o handler do GET, então HEAD vale onde GET vale.
  if (methods.has('GET')) methods.add('HEAD');

  return [...methods].sort();
}
