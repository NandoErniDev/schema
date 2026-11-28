import type { Dialect } from './types';

export interface TypeGroup {
  label: string;
  types: string[];
}

export const POSTGRES_TYPES: TypeGroup[] = [
  {
    label: 'Integer',
    types: ['serial', 'bigserial', 'smallserial', 'integer', 'bigint', 'smallint'],
  },
  { label: 'Numeric', types: ['numeric(10,2)', 'real', 'double precision', 'money'] },
  { label: 'Text', types: ['text', 'varchar(255)', 'char(1)', 'citext'] },
  { label: 'Boolean', types: ['boolean'] },
  {
    label: 'Date & time',
    types: ['timestamp', 'timestamptz', 'date', 'time', 'interval'],
  },
  { label: 'Other', types: ['uuid', 'json', 'jsonb', 'bytea', 'inet'] },
];

export const MYSQL_TYPES: TypeGroup[] = [
  { label: 'Integer', types: ['int', 'bigint', 'smallint', 'tinyint'] },
  {
    label: 'Numeric',
    types: ['decimal(10,2)', 'float', 'double', 'bit(1)'],
  },
  { label: 'Text', types: ['varchar(255)', 'char(1)', 'text', 'mediumtext', 'longtext'] },
  { label: 'Boolean', types: ['boolean'] },
  { label: 'Date & time', types: ['datetime', 'timestamp', 'date', 'time'] },
  { label: 'Other', types: ['json', 'blob', 'varbinary(255)'] },
];

export function typeGroups(dialect: Dialect): TypeGroup[] {
  return dialect === 'postgres' ? POSTGRES_TYPES : MYSQL_TYPES;
}

export function defaultType(dialect: Dialect): string {
  return dialect === 'postgres' ? 'integer' : 'int';
}

export function idType(dialect: Dialect): string {
  return dialect === 'postgres' ? 'serial' : 'int';
}

/**
 * Maps dialect specific type spellings onto a common family so foreign keys
 * between `integer` and `int`, or `serial` and `int`, are not flagged.
 */
const TYPE_FAMILIES: Record<string, string> = {
  int: 'integer',
  int4: 'integer',
  integer: 'integer',
  serial: 'integer',
  serial4: 'integer',
  mediumint: 'integer',
  int8: 'bigint',
  bigint: 'bigint',
  bigserial: 'bigint',
  serial8: 'bigint',
  int2: 'smallint',
  smallint: 'smallint',
  smallserial: 'smallint',
  serial2: 'smallint',
  tinyint: 'tinyint',
  bool: 'boolean',
  boolean: 'boolean',
  bit: 'boolean',
  varchar: 'string',
  'character varying': 'string',
  char: 'string',
  character: 'string',
  nvarchar: 'string',
  text: 'string',
  tinytext: 'string',
  mediumtext: 'string',
  longtext: 'string',
  citext: 'string',
  uuid: 'uuid',
  json: 'json',
  jsonb: 'json',
  datetime: 'timestamp',
  timestamp: 'timestamp',
  timestamptz: 'timestamp',
  'timestamp with time zone': 'timestamp',
  'timestamp without time zone': 'timestamp',
  date: 'date',
  time: 'time',
  timetz: 'time',
  'time with time zone': 'time',
  numeric: 'numeric',
  decimal: 'numeric',
  dec: 'numeric',
  real: 'numeric',
  double: 'numeric',
  'double precision': 'numeric',
  float: 'numeric',
};

export function baseTypeName(type: string): string {
  return type
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\bunsigned\b|\bzerofill\b|\bzerofill\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function typeFamily(type: string): string {
  const base = baseTypeName(type);
  return TYPE_FAMILIES[base] ?? base;
}

export function typesCompatible(a: string, b: string): boolean {
  return typeFamily(a) === typeFamily(b);
}
