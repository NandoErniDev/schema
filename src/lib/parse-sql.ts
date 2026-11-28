import { uid } from './ids';
import type { Column, Dialect, OnDeleteAction, Schema, Table } from './types';
import { TABLE_COLORS } from './types';

export interface ParsedSql {
  schema: Schema;
  warnings: string[];
  errors: string[];
}

interface PendingForeignKey {
  tableName: string;
  columns: string[];
  refTable: string;
  refColumns: string[];
  onDelete: OnDeleteAction;
}

const CONSTRAINT_PREFIX =
  '(?:constraint\\s+(?:"(?:[^"]|"")*"|`(?:[^`]|``)*`|\\[[^\\]]+\\]|[a-z_][\\w$]*)\\s+)?';

const NAME_TOKEN = '(?:"(?:[^"]|"")*"|`(?:[^`]|``)*`|\\[[^\\]]+\\]|[A-Za-z_][\\w$]*)';

export function detectDialect(sql: string): Dialect {
  if (/`/.test(sql) || /\bauto_increment\b/i.test(sql) || /\bENGINE\s*=/i.test(sql)) {
    return 'mysql';
  }
  return 'postgres';
}

function unquoteSingle(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed.slice(1, -1).replace(/""/g, '"');
    }
    if (trimmed.startsWith('`') && trimmed.endsWith('`')) {
      return trimmed.slice(1, -1).replace(/``/g, '`');
    }
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

/** Splits `public."users"` into its identifier parts, respecting quotes. */
function splitQualified(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]!;
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === '`' || char === '[') {
      quote = char === '[' ? ']' : char;
      current += char;
      continue;
    }
    if (char === '.') {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts.filter((part) => part.trim() !== '');
}

function unquoteIdent(value: string): string {
  const parts = splitQualified(value);
  return unquoteSingle(parts[parts.length - 1] ?? value);
}

function splitTopLevel(input: string, separator = ','): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]!;
    if (quote) {
      current += char;
      if (char === quote) {
        if (input[index + 1] === quote) {
          current += input[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === separator && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function stripSqlComments(sql: string): string {
  let output = '';
  let quote: string | null = null;

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index]!;
    if (quote) {
      output += char;
      if (char === quote) {
        if (sql[index + 1] === quote) {
          output += sql[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      output += char;
      continue;
    }
    if (char === '-' && sql[index + 1] === '-') {
      while (index < sql.length && sql[index] !== '\n') index += 1;
      output += '\n';
      continue;
    }
    if (char === '/' && sql[index + 1] === '*') {
      index += 2;
      while (index < sql.length && !(sql[index] === '*' && sql[index + 1] === '/')) index += 1;
      index += 1;
      continue;
    }
    output += char;
  }
  return output;
}

function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index]!;
    if (quote) {
      current += char;
      if (char === quote) {
        if (sql[index + 1] === quote) {
          current += sql[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ';' && depth === 0) {
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function parseOnDelete(text: string): OnDeleteAction {
  const match = /\bon\s+delete\s+(cascade|set\s+null|restrict|no\s+action)/i.exec(text);
  if (!match) return 'no action';
  const value = match[1]!.toLowerCase().replace(/\s+/g, ' ');
  if (value === 'cascade' || value === 'set null' || value === 'restrict') return value;
  return 'no action';
}

function splitTypeAndOptions(rest: string): { typeText: string; options: string } {
  const optionStart =
    /\s+(?=(?:not\s+null\b|null\b|primary\s+key\b|unique\b|default\b|references\b|auto_increment\b|autoincrement\b|generated\b|check\b|collate\b|comment\b|constraint\b))/i;
  const match = optionStart.exec(rest);
  if (!match) return { typeText: rest.trim(), options: '' };
  return {
    typeText: rest.slice(0, match.index).trim(),
    options: rest.slice(match.index).trim(),
  };
}

function extractDefault(options: string): { defaultValue: string; rest: string } {
  const match =
    /\bdefault\s+('(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.)*"|\([^)]*\)|[A-Za-z_][\w$]*(?:\s*\([^)]*\))?|[+-]?\d+(?:\.\d+)?)/i.exec(
      options,
    );
  if (!match) return { defaultValue: '', rest: options };
  const rest = `${options.slice(0, match.index)} ${options.slice(match.index + match[0].length)}`;
  return { defaultValue: match[1]!.trim(), rest: rest.trim() };
}

function shorten(value: string, length = 48): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
}

function parseColumnList(raw: string): string[] {
  return splitTopLevel(raw)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      // "user_id(10)" or "user_id ASC" → "user_id"
      const match = new RegExp(`^(${NAME_TOKEN})`).exec(entry);
      return match ? unquoteIdent(match[1]!) : unquoteIdent(entry);
    })
    .filter(Boolean);
}

export function parseSQL(
  sql: string,
  options: { name?: string; dialect?: Dialect } = {},
): ParsedSql {
  const warnings: string[] = [];
  const errors: string[] = [];
  const dialect = options.dialect ?? detectDialect(sql);
  const projectName = options.name?.trim() || 'Imported schema';
  const statements = splitStatements(stripSqlComments(sql));
  const tables: Table[] = [];
  const pendingForeignKeys: PendingForeignKey[] = [];
  let createdTableCount = 0;

  for (const statement of statements) {
    const createMatch = new RegExp(
      `^create\\s+(?:temporary\\s+|unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?([\\s\\S]*?)\\s*\\(([\\s\\S]*)\\)([\\s\\S]*)$`,
      'i',
    ).exec(statement);

    if (createMatch) {
      createdTableCount += 1;
      const tableName = unquoteIdent(createMatch[1]!);
      const body = createMatch[2]!;
      if (!tableName) {
        errors.push('Found a CREATE TABLE statement without a table name.');
        continue;
      }
      const table: Table = {
        id: uid('tbl'),
        name: tableName,
        color: TABLE_COLORS[(tables.length + 1) % TABLE_COLORS.length]!,
        columns: [],
        position: { x: 0, y: 0 },
      };

      for (const definition of splitTopLevel(body)) {
        const part = definition.trim();
        if (!part) continue;

        const constraintMatch = new RegExp(
          `^(${CONSTRAINT_PREFIX})?(primary\\s+key|unique|foreign\\s+key|check|key|index|fulltext|spatial)\\b([\\s\\S]*)$`,
          'i',
        ).exec(part);

        if (constraintMatch) {
          const kind = constraintMatch[2]!.toLowerCase().replace(/\s+/g, ' ');
          const remainder = constraintMatch[3] ?? '';
          if (kind === 'primary key') {
            const listMatch = /\(([\s\S]*)\)/.exec(remainder);
            if (!listMatch) {
              warnings.push(`Could not read the primary key of “${tableName}”.`);
              continue;
            }
            for (const name of parseColumnList(listMatch[1]!)) {
              const column = table.columns.find(
                (entry) => entry.name.toLowerCase() === name.toLowerCase(),
              );
              if (column) {
                column.primaryKey = true;
                column.nullable = false;
              } else {
                warnings.push(
                  `Primary key column “${name}” was not found in table “${tableName}”.`,
                );
              }
            }
          } else if (kind === 'unique') {
            const listMatch = /\(([\s\S]*)\)/.exec(remainder);
            if (!listMatch) continue;
            const names = parseColumnList(listMatch[1]!);
            if (names.length === 1) {
              const column = table.columns.find(
                (entry) => entry.name.toLowerCase() === names[0]!.toLowerCase(),
              );
              if (column) column.unique = true;
            } else if (names.length > 1) {
              warnings.push(
                `Composite unique constraint on “${tableName}” (${names.join(', ')}) was imported as individual unique columns.`,
              );
              for (const name of names) {
                const column = table.columns.find(
                  (entry) => entry.name.toLowerCase() === name.toLowerCase(),
                );
                if (column) column.unique = true;
              }
            }
          } else if (kind === 'foreign key') {
            const fkMatch = /\(([\s\S]*?)\)\s*references\s+([\s\S]+?)\s*\(([\s\S]*?)\)/i.exec(
              remainder,
            );
            if (!fkMatch) {
              warnings.push(`Could not read a foreign key in table “${tableName}”.`);
              continue;
            }
            pendingForeignKeys.push({
              tableName,
              columns: parseColumnList(fkMatch[1]!),
              refTable: unquoteIdent(fkMatch[2]!),
              refColumns: parseColumnList(fkMatch[3]!),
              onDelete: parseOnDelete(remainder.slice(fkMatch.index + fkMatch[0].length)),
            });
          }
          continue;
        }

        const column = parseColumnDefinition(part, tableName, warnings);
        if (!column) continue;
        if (
          table.columns.some(
            (entry) => entry.name.toLowerCase() === column.column.name.toLowerCase(),
          )
        ) {
          warnings.push(
            `Duplicate column “${column.column.name}” in table “${tableName}” was skipped.`,
          );
          continue;
        }
        table.columns.push(column.column);
        if (column.references) {
          pendingForeignKeys.push({
            tableName,
            columns: [column.column.name],
            refTable: column.references.table,
            refColumns: [column.references.column],
            onDelete: column.column.onDelete,
          });
        }
      }

      if (table.columns.length === 0) {
        warnings.push(`Table “${tableName}” has no columns.`);
      }
      tables.push(table);
      continue;
    }

    const alterMatch = new RegExp(
      `^alter\\s+table\\s+(?:only\\s+)?(?:if\\s+exists\\s+)?(${NAME_TOKEN}(?:\\.${NAME_TOKEN})?)\\s+([\\s\\S]+)$`,
      'i',
    ).exec(statement);

    if (alterMatch) {
      const tableName = unquoteIdent(alterMatch[1]!);
      const actions = splitTopLevel(alterMatch[2]!, ',');
      for (const action of actions) {
        const normalized = action.replace(/^add\s+/i, '');
        const fkMatch = new RegExp(
          `^${CONSTRAINT_PREFIX}foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+(${NAME_TOKEN}(?:\\.${NAME_TOKEN})?)\\s*\\(([^)]*)\\)([\\s\\S]*)$`,
          'i',
        ).exec(normalized);
        if (fkMatch) {
          pendingForeignKeys.push({
            tableName,
            columns: parseColumnList(fkMatch[1]!),
            refTable: unquoteIdent(fkMatch[2]!),
            refColumns: parseColumnList(fkMatch[3]!),
            onDelete: parseOnDelete(fkMatch[4] ?? ''),
          });
          continue;
        }
        const pkMatch = new RegExp(
          `^${CONSTRAINT_PREFIX}primary\\s+key\\s*\\(([^)]*)\\)`,
          'i',
        ).exec(normalized);
        if (pkMatch) {
          const table = tables.find(
            (entry) => entry.name.toLowerCase() === tableName.toLowerCase(),
          );
          if (!table) continue;
          for (const name of parseColumnList(pkMatch[1]!)) {
            const column = table.columns.find(
              (entry) => entry.name.toLowerCase() === name.toLowerCase(),
            );
            if (column) {
              column.primaryKey = true;
              column.nullable = false;
            }
          }
        }
      }
      continue;
    }

    if (/^create\s+(unique\s+)?index\b/i.test(statement)) {
      warnings.push('CREATE INDEX statements were ignored; the schema stores keys only.');
      continue;
    }

    if (/^(insert|update|delete|drop|grant|revoke|comment|set|begin|commit)\b/i.test(statement)) {
      // Not part of a schema definition, ignore silently.
      continue;
    }

    warnings.push(`Ignored an unsupported statement: ${shorten(statement)}`);
  }

  if (createdTableCount === 0) {
    errors.push('No CREATE TABLE statement was found.');
  }

  const tablesByName = new Map<string, Table>();
  for (const table of tables) {
    tablesByName.set(table.name.toLowerCase(), table);
  }

  for (const foreignKey of pendingForeignKeys) {
    const table = tablesByName.get(foreignKey.tableName.toLowerCase());
    if (!table) {
      warnings.push(
        `Foreign key on unknown table “${foreignKey.tableName}” was skipped.`,
      );
      continue;
    }
    const targetTable = tablesByName.get(foreignKey.refTable.toLowerCase());
    if (!targetTable) {
      warnings.push(
        `Foreign key in “${foreignKey.tableName}” references unknown table “${foreignKey.refTable}”.`,
      );
      continue;
    }
    if (foreignKey.columns.length !== foreignKey.refColumns.length) {
      warnings.push(
        `Foreign key in “${foreignKey.tableName}” has mismatched columns and was skipped.`,
      );
      continue;
    }
    if (foreignKey.columns.length > 1) {
      warnings.push(
        `Composite foreign key in “${foreignKey.tableName}” was imported as separate keys.`,
      );
    }
    foreignKey.columns.forEach((columnName, index) => {
      const column = table.columns.find(
        (entry) => entry.name.toLowerCase() === columnName.toLowerCase(),
      );
      const referencedColumn = targetTable.columns.find(
        (entry) =>
          entry.name.toLowerCase() === (foreignKey.refColumns[index] ?? '').toLowerCase(),
      );
      if (!column) {
        warnings.push(
          `Foreign key column “${columnName}” was not found in “${foreignKey.tableName}”.`,
        );
        return;
      }
      if (!referencedColumn) {
        warnings.push(
          `Referenced column “${foreignKey.refColumns[index]}” was not found in “${foreignKey.refTable}”.`,
        );
        return;
      }
      column.references = { tableId: targetTable.id, columnId: referencedColumn.id };
      column.onDelete = foreignKey.onDelete;
    });
  }

  tables.forEach((table, index) => {
    table.position = {
      x: 60 + (index % 3) * 320,
      y: 60 + Math.floor(index / 3) * 300,
    };
  });

  return {
    schema: { name: projectName, dialect, tables },
    warnings,
    errors,
  };
}

function parseColumnDefinition(
  part: string,
  tableName: string,
  warnings: string[],
): { column: Column; references: { table: string; column: string } | null } | null {
  const nameMatch = new RegExp(`^(${NAME_TOKEN})([\\s\\S]*)$`).exec(part.trim());
  if (!nameMatch) {
    warnings.push(`Could not read column definition “${shorten(part)}” in “${tableName}”.`);
    return null;
  }
  const name = unquoteSingle(nameMatch[1]!);
  const rest = (nameMatch[2] ?? '').trim();
  if (!rest) {
    warnings.push(`Column “${name}” in table “${tableName}” has no type and was skipped.`);
    return null;
  }

  const { typeText, options } = splitTypeAndOptions(rest);
  let type = typeText.replace(/\s+/g, ' ').trim();
  if (!type) {
    warnings.push(`Column “${name}” in table “${tableName}” has no type and was skipped.`);
    return null;
  }

  const extractedDefault = extractDefault(options);
  const flags = extractedDefault.rest;

  const isSerial = /^(serial|bigserial|smallserial)\b/i.test(type);
  const isIdentity = /\bgenerated\b[\s\S]*\bidentity\b/i.test(flags);
  const primaryKey = /\bprimary\s+key\b/i.test(flags);
  const nullable = !/\bnot\s+null\b/i.test(flags) && !primaryKey;

  const referenceMatch = new RegExp(
    `\\breferences\\s+(${NAME_TOKEN}(?:\\.${NAME_TOKEN})?)\\s*\\(\\s*(${NAME_TOKEN})\\s*\\)`,
    'i',
  ).exec(flags);

  const column: Column = {
    id: uid('col'),
    name,
    type,
    nullable,
    primaryKey,
    unique: /\bunique\b/i.test(flags),
    autoIncrement: /\bauto_increment\b|\bautoincrement\b/i.test(flags) || isSerial || isIdentity,
    default: extractedDefault.defaultValue,
    references: null,
    onDelete: parseOnDelete(flags),
  };

  return {
    column,
    references: referenceMatch
      ? { table: unquoteIdent(referenceMatch[1]!), column: unquoteSingle(referenceMatch[2]!) }
      : null,
  };
}
