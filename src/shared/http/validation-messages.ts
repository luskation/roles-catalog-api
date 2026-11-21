import { z } from 'zod';

type Issue = z.core.$ZodIssue;
type SizeIssue = z.core.$ZodIssueTooSmall | z.core.$ZodIssueTooBig;
type JsonSchema = z.core.JSONSchema.JSONSchema;

interface Bounds {
  min?: number | undefined;
  max?: number | undefined;
}

export const UNKNOWN_FIELD = 'Unknown field.';

// Regras próprias que um schema pode declarar numa issue custom (`params: { rule }`). O schema só diz qual regra quebrou; o texto continua saindo daqui.
export const NON_EMPTY_RULE = 'non-empty';
const RULE_MESSAGES: Partial<Record<string, string>> = {
  [NON_EMPTY_RULE]: 'must contain at least one field',
};
const REQUIRED = 'is required';
const INVALID = 'is invalid';

// Tipos com nome público. Um `expected` fora desta lista (ex.: never) cai no genérico.
const TYPE_NAMES: Partial<Record<string, string>> = {
  string: 'a string',
  number: 'a number',
  int: 'an integer',
  boolean: 'a boolean',
  object: 'an object',
  array: 'an array',
  date: 'a date',
};

// Regex fica de fora de propósito: a mensagem não deve revelar o padrão.
const FORMAT_NAMES: Partial<Record<string, string>> = {
  uuid: 'UUID',
  guid: 'UUID',
  email: 'email address',
  url: 'URL',
  datetime: 'date-time',
  date: 'date',
  time: 'time',
};

const NUMERIC_ORIGINS = new Set(['number', 'int', 'bigint']);

interface SizeUnit {
  verb: 'be' | 'have';
  singular: string;
  plural: string;
}

const SIZE_UNITS: Partial<Record<string, SizeUnit>> = {
  string: { verb: 'be', singular: 'character', plural: 'characters' },
  array: { verb: 'have', singular: 'item', plural: 'items' },
  set: { verb: 'have', singular: 'item', plural: 'items' },
};

// Traduz uma issue do Zod numa mensagem nossa, estável e em inglês. O `issue.message` nunca é usado:é texto interno do Zod, muda entre versões e pode citar o valor recebido.
// Espera issues de um parse com `reportInput: true`, que é o que permite distinguir campo ausente de tipo errado.
export function describeIssue(issue: Issue, schema: z.ZodType): string {
  if (issue.code === 'unrecognized_keys') {
    return UNKNOWN_FIELD;
  }

  // Campo ausente chega como invalid_type (string, number...) ou invalid_value (enum), sempre com input undefined.
  if ('input' in issue && issue.input === undefined) {
    return REQUIRED;
  }

  switch (issue.code) {
    case 'invalid_type': {
      const type = TYPE_NAMES[issue.expected];
      return type ? `must be ${type}` : INVALID;
    }
    case 'invalid_value':
      return `must be one of: ${issue.values.map(String).join(', ')}`;
    case 'too_small':
    case 'too_big':
      return describeSize(issue, schemaBounds(schema, issue));
    case 'custom': {
      const rule: unknown = issue.params?.rule;
      return (typeof rule === 'string' ? RULE_MESSAGES[rule] : undefined) ?? INVALID;
    }
    case 'invalid_format': {
      const format = FORMAT_NAMES[issue.format];
      return format ? `must be a valid ${format}` : INVALID;
    }
    default:
      return INVALID;
  }
}

function describeSize(issue: SizeIssue, bounds: Bounds): string {
  const unit = SIZE_UNITS[issue.origin];
  if (!unit && !NUMERIC_ORIGINS.has(issue.origin)) {
    return INVALID;
  }

  const tooSmall = issue.code === 'too_small';
  const limit = Number(tooSmall ? issue.minimum : issue.maximum);
  const amount = (value: number): string =>
    unit ? `${String(value)} ${value === 1 ? unit.singular : unit.plural}` : String(value);
  const must = `must ${unit?.verb ?? 'be'}`;

  if (issue.exact) {
    return `${must} exactly ${amount(limit)}`;
  }

  // A issue só traz o limite que foi violado; o outro vem do schema. Com limite exclusivo, "between" seria enganoso, então só o lado violado é descrito.
  const min = tooSmall ? limit : bounds.min;
  const max = tooSmall ? bounds.max : limit;
  if (issue.inclusive !== false && min !== undefined && max !== undefined) {
    return unit
      ? `${must} between ${String(min)} and ${amount(max)}`
      : `${must} between ${String(min)} and ${String(max)}`;
  }

  if (unit) {
    return `${must} ${tooSmall ? 'at least' : 'at most'} ${amount(limit)}`;
  }
  const operator = tooSmall ? '>' : '<';
  return `${must} ${operator}${issue.inclusive === false ? '' : '='} ${String(limit)}`;
}

const jsonSchemas = new WeakMap<z.ZodType, JsonSchema | null>();

// Lê os limites pelo JSON Schema (API pública do Zod), que reúne os checks (.min/.max) e a meta (minLength/maxLength declarados pelos campos que contam grafemas).
function schemaBounds(schema: z.ZodType, issue: SizeIssue): Bounds {
  const node = nodeAt(jsonSchemaOf(schema), issue.path);
  if (!node) {
    return {};
  }

  if (issue.origin === 'string') {
    return { min: node.minLength, max: node.maxLength };
  }
  if (issue.origin === 'array' || issue.origin === 'set') {
    return { min: node.minItems, max: node.maxItems };
  }
  return { min: explicit(node.minimum), max: explicit(node.maximum) };
}

// O .int() do Zod põe ±Number.MAX_SAFE_INTEGER no JSON Schema mesmo sem .min()/.max().
// Esse limite implícito não é regra do campo e não deve aparecer na mensagem.
function explicit(bound: number | undefined): number | undefined {
  return bound !== undefined && Math.abs(bound) >= Number.MAX_SAFE_INTEGER ? undefined : bound;
}

function jsonSchemaOf(schema: z.ZodType): JsonSchema | null {
  if (!jsonSchemas.has(schema)) {
    let converted: JsonSchema | null;
    try {
      converted = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
    } catch {
      // Só afeta a mensagem: sem o JSON Schema, a resposta descreve apenas o limite violado.
      converted = null;
    }
    jsonSchemas.set(schema, converted);
  }
  return jsonSchemas.get(schema) ?? null;
}

function nodeAt(root: JsonSchema | null, path: readonly PropertyKey[]): JsonSchema | undefined {
  let node = root ? unwrapNullable(root) : undefined;

  for (const segment of path) {
    if (!node) {
      return undefined;
    }
    const next =
      typeof segment === 'number'
        ? Array.isArray(node.items)
          ? undefined
          : node.items
        : node.properties?.[String(segment)];
    node = typeof next === 'object' ? unwrapNullable(next) : undefined;
  }

  return node;
}

// `.nullable()` vira anyOf [schema, { type: 'null' }]; o que interessa é o ramo não nulo.
function unwrapNullable(node: JsonSchema): JsonSchema {
  const branches = node.anyOf?.filter((branch) => branch.type !== 'null');
  return branches?.length === 1 && branches[0] ? branches[0] : node;
}
