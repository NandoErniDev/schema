import { findTable } from './schema-ops';
import type { Column, Dialect, Schema, Table } from './types';

export interface GeneratedSql {
  sql: string;
  warnings: string[];
}

const PG_RESERVED = new Set(
  `all analyse analyze and any array as asc asymmetric authorization binary both case cast check collate collation column concurrently constraint create cross current_catalog current_date current_role current_schema current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign freeze from full grant group having ilike in initially inner inout intersect into is isnull join lateral leading left like limit localtime localtimestamp natural not notnull null offset on only or order outer overlaps placing primary references returning right select session_user similar some symmetric table tablesample then to trailing true union unique user using variadic verbose when where window with`.split(
    /\s+/,
  ),
);

const MYSQL_RESERVED = new Set(
  `add all alter analyze and as asc asensitive before between bigint binary blob both by call cascade case change char character check collate column condition constraint continue convert create cross current_date current_time current_timestamp current_user cursor database databases day_hour day_microsecond day_minute day_second dec decimal declare default delayed delete desc describe deterministic distinct distinctrow div double drop dual each else elseif enclosed escaped exists exit explain false fetch float float4 float8 for force foreign from fulltext generated get grant group having high_priority hour_microsecond hour_minute hour_second if ignore in index infile inner inout insensitive insert int int1 int2 int3 int4 int8 integer interval into io_after_gtids io_before_gtids is iterate join key keys kill leading leave left like limit linear lines load localtime localtimestamp lock long longblob longtext loop low_priority master_bind match maxvalue mediumblob mediumint mediumtext middleint minute_microsecond minute_second mod modifies natural not no_write_to_binlog null numeric on optimize optimizer_costs option optionally or order out outer outfile partition precision primary procedure purge range read reads read_write real references regexp release rename repeat replace require resignal restrict return revoke right rlike schema schemas second_microsecond select sensitive separator set show signal smallint spatial specific sql sqlexception sqlstate sqlwarning sql_big_result sql_calc_found_rows sql_small_result ssl starting stored straight_join table terminated then tinyblob tinyint tinytext to trailing trigger true undo union unique unlock unsigned update usage use using utc_date utc_time utc_timestamp values varbinary varchar varcharacter varying virtual when where while with write xor year_month zerofill`.split(
    /\s+/,
  ),
);

const PG_SERIAL: Record<string, string> = {
  serial: 'serial',
  serial4: 'serial',
  bigserial: 'bigserial',
  serial8: 'bigserial',
  smallserial: 'smallserial',
  serial2: 'smallserial',
  integer: 'serial',
  int: 'serial',
  int4: 'serial',
  bigint: 'bigserial',
  int8: 'bigserial',
  smallint: 'smallserial',
  int2: 'smallserial',
};

const DEFAULT_KEYWORDS = new Set([
  'null',
  'true',
  'false',
  'current_timestamp',
  'current_date',
  'current_time',
  'current_user',
  'localtime',
  'localtimestamp',
  'now()',
  'gen_random_uuid()',
  'uuid_generate_v4()',
  'uuid()',
]);

const MYSQL_TYPE_MAP: Record<string, string> = {
  serial: 'int',
  serial4: 'int',
  bigserial: 'bigint',
  serial8: 'bigint',
  smallserial: 'smallint',
  serial2: 'smallint',
  timestamptz: 'timestamp',
  'timestamp with time zone': 'timestamp',
  'timestamp without time zone': 'timestamp',
  'time with time zone': 'time',
  timetz: 'time',
  interval: 'varchar(64)',
  jsonb: 'json',
  uuid: 'char(36)',
  inet: 'varchar(45)',
  cidr: 'varchar(64)',
  macaddr: 'varchar(32)',
  bytea: 'blob',
  citext: 'varchar(255)',
  money: 'decimal(19,4)',
  'double precision': 'double',
};

const POSTGRES_TYPE_MAP: Record<string, string> = {
  int: 'integer',
  int4: 'integer',
  int8: 'bigint',
  int2: 'smallint',
  tinyint: 'smallint',
  mediumint: 'integer',
  datetime: 'timestamp',
  longtext: 'text',
  mediumtext: 'text',
  tinytext: 'text',
  blob: 'bytea',
  longblob: 'bytea',
  mediumblob: 'bytea',
  tinyblob: 'bytea',
  double: 'double precision',
  float: 'real',
  varbinary: 'bytea',
  enum: 'text',
  set: 'text',
};

/**
 * Converts a type from one engine to the other so switching the dialect does
 * not emit Postgres-only types (serial, jsonb, …) into a MySQL script.
 */
export function typeForDialect(type: string, dialect: Dialect): string {
  const trimmed = type.trim().replace(/\s+/g, ' ');
  if (!trimmed) return trimmed;
  const match = /^([A-Za-z_][A-Za-z_0-9 ]*?)(\s*\([^)]*\))?$/.exec(trimmed);
  if (!match) return trimmed;
  const base = (match[1] ?? '').trim().toLowerCase();
  const args = match[2] ?? '';
  const normalizedBase = base.replace(/\b(unsigned|zerofill)\b/g, '').trim();
  const map = dialect === 'mysql' ? MYSQL_TYPE_MAP : POSTGRES_TYPE_MAP;
  const mapped = map[normalizedBase];
  if (!mapped) return trimmed;

  // Mapped types that carry their own precision or take no arguments must not
  // keep the old size (`varbinary(255)` → `bytea`, not `bytea(255)`).
  if (!args || /[()]/.test(mapped)) return mapped;
  const argless = new Set([
    'text',
    'bytea',
    'blob',
    'json',
    'jsonb',
    'uuid',
    'boolean',
    'integer',
    'bigint',
    'smallint',
    'double precision',
    'real',
    'timestamp',
    'date',
    'time',
  ]);
  if (argless.has(mapped)) return mapped;
  return `${mapped}${args}`;
}

export function quoteIdent(name: string, dialect: Dialect): string {
  const reserved = dialect === 'postgres' ? PG_RESERVED : MYSQL_RESERVED;
  const simple = /^[a-z_][a-z0-9_]*$/.test(name);
  if (simple && !reserved.has(name)) return name;
  if (dialect === 'postgres') return `"${name.replace(/"/g, '""')}"`;
  return `\`${name.replace(/`/g, '``')}\``;
}

/**
 * Turns the value the user typed into a valid SQL default expression. Plain
 * words become string literals (`draft` → `'draft'`); numbers, keywords and
 * expressions such as `now()` or `'a'::text` stay untouched.
 */
export function formatDefault(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (/^'(?:[^'\\]|\\.|'')*'$/s.test(value)) return value;
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return value;
  if (DEFAULT_KEYWORDS.has(value.toLowerCase())) return value;
  if (/[()]/.test(value) || value.includes('::')) return value;
  if (/^[a-z_][a-z0-9_]*$/i.test(value) || value.includes("'")) {
    return `'${value.replace(/'/g, "''")}'`;
  }
  return value;
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function constraintName(base: string, dialect: Dialect, used: Set<string>): string {
  const maxLength = dialect === 'postgres' ? 63 : 64;
  const sanitized = base
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let candidate = sanitized.slice(0, maxLength - 4) || 'constraint';
  let index = 2;
  while (used.has(candidate)) {
    const suffix = `_${index}`;
    candidate = `${sanitized.slice(0, maxLength - suffix.length - 1) || 'constraint'}${suffix}`;
    index += 1;
  }
  used.add(candidate);
  return candidate;
}

export function generateSQL(schema: Schema): GeneratedSql {
  const { dialect, tables } = schema;
  const warnings: string[] = [];
  const statements: string[] = [];
  const usedConstraintNames = new Set<string>();
  const projectName = schema.name.trim() || 'Untitled schema';
  const dialectLabel = dialect === 'postgres' ? 'PostgreSQL' : 'MySQL';

  statements.push(`-- ${projectName} · ${dialectLabel}`);
  statements.push('-- Generated with SCHEMA · schema.naerdev.ch');

  if (tables.length === 0) {
    statements.push('-- No tables yet. Add a table to generate statements.');
    return { sql: `${statements.join('\n')}\n`, warnings };
  }

  for (const table of tables) {
    statements.push(createTableStatement(table, dialect, warnings));
  }

  for (const table of tables) {
    for (const column of table.columns) {
      if (!column.references) continue;
      const target = findTable(tables, column.references.tableId);
      if (!target) {
        warnings.push(
          `Skipped foreign key ${table.name}.${column.name}: the referenced table does not exist.`,
        );
        continue;
      }
      const targetColumn = target.columns.find(
        (entry) => entry.id === column.references?.columnId,
      );
      if (!targetColumn) {
        warnings.push(
          `Skipped foreign key ${table.name}.${column.name}: the referenced column does not exist.`,
        );
        continue;
      }
      const name = constraintName(`${table.name}_${column.name}_fkey`, dialect, usedConstraintNames);
      const onDelete =
        column.onDelete && column.onDelete !== 'no action'
          ? `\n  ON DELETE ${column.onDelete.toUpperCase()}`
          : '';
      statements.push(
        `ALTER TABLE ${quoteIdent(table.name, dialect)}\n` +
          `  ADD CONSTRAINT ${quoteIdent(name, dialect)} FOREIGN KEY (${quoteIdent(column.name, dialect)}) ` +
          `REFERENCES ${quoteIdent(target.name, dialect)} (${quoteIdent(targetColumn.name, dialect)})${onDelete};`,
      );
    }
  }

  return { sql: `${statements.join('\n\n')}\n`, warnings };
}

export function createTableStatement(
  table: Table,
  dialect: Dialect,
  warnings: string[] = [],
): string {
  const primaryKeys = table.columns.filter((column) => column.primaryKey);
  const singlePrimaryKey = primaryKeys.length === 1 ? primaryKeys[0]!.id : null;
  const lines: string[] = [];

  for (const column of table.columns) {
    if (!column.name.trim()) {
      warnings.push(`Skipped an unnamed column in table “${table.name}”.`);
      continue;
    }
    lines.push(`  ${columnDefinition(column, dialect, singlePrimaryKey === column.id, warnings)}`);
  }

  if (primaryKeys.length > 1) {
    lines.push(
      `  PRIMARY KEY (${primaryKeys
        .map((column) => quoteIdent(column.name, dialect))
        .join(', ')})`,
    );
  }

  if (lines.length === 0) {
    warnings.push(`Table “${table.name}” has no columns and was skipped.`);
    return `-- Table ${table.name} has no columns and was skipped.`;
  }

  return `CREATE TABLE ${quoteIdent(table.name, dialect)} (\n${lines.join(',\n')}\n);`;
}

function columnDefinition(
  column: Column,
  dialect: Dialect,
  inlinePrimaryKey: boolean,
  warnings: string[],
): string {
  const parts: string[] = [quoteIdent(column.name, dialect)];
  let type = column.type.trim();
  if (!type) {
    type = dialect === 'postgres' ? 'text' : 'varchar(255)';
    warnings.push(`Column “${column.name}” had no type; used ${type}.`);
  }
  type = typeForDialect(type, dialect);

  let usesSerial = false;
  if (column.autoIncrement && dialect === 'postgres') {
    const serial = PG_SERIAL[type.toLowerCase()];
    if (serial) {
      type = serial;
      usesSerial = true;
    }
  }

  parts.push(type);

  if (column.autoIncrement && dialect === 'postgres' && !usesSerial) {
    parts.push('GENERATED BY DEFAULT AS IDENTITY');
  }

  if (inlinePrimaryKey || !column.nullable) {
    parts.push('NOT NULL');
  }

  if (column.default.trim() && !column.autoIncrement) {
    parts.push(`DEFAULT ${formatDefault(column.default)}`);
  }

  if (column.unique && !inlinePrimaryKey) {
    parts.push('UNIQUE');
  }

  if (column.autoIncrement && dialect === 'mysql') {
    parts.push('AUTO_INCREMENT');
  }

  if (inlinePrimaryKey) {
    parts.push('PRIMARY KEY');
  }

  return parts.join(' ');
}

/** Suggested file name for downloads. */
export function sqlFileName(schema: Schema): string {
  const slug = (schema.name || 'schema')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'schema'}.${schema.dialect === 'postgres' ? 'postgresql' : 'mysql'}.sql`;
}

export { quoteLiteral };
