import { uid } from './ids';
import type { Column, Dialect, OnDeleteAction, Schema, Table } from './types';
import { ON_DELETE_ACTIONS, TABLE_COLORS } from './types';

const FORMAT = 'naerdev-schema';
const VERSION = 1;

export const PROJECT_FILE_FORMAT = FORMAT;

export function serializeProject(schema: Schema): string {
  return `${JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      exportedAt: new Date().toISOString(),
      schema,
    },
    null,
    2,
  )}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asDialect(value: unknown): Dialect {
  return value === 'mysql' ? 'mysql' : 'postgres';
}

function asOnDelete(value: unknown): OnDeleteAction {
  return ON_DELETE_ACTIONS.includes(value as OnDeleteAction)
    ? (value as OnDeleteAction)
    : 'no action';
}

/**
 * Reads a project file (or an older bare schema object) and rebuilds a valid
 * schema. Anything structurally wrong throws a readable error instead of
 * rendering a half-broken diagram.
 */
export function parseProjectFile(text: string): Schema {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!isRecord(data)) throw new Error('The file does not contain a project object.');

  const candidate = isRecord(data.schema) ? data.schema : data;
  if (!Array.isArray(candidate.tables)) {
    throw new Error('The project file has no “tables” array.');
  }

  const dialect = asDialect(candidate.dialect);
  const usedTableIds = new Set<string>();
  const tables: Table[] = candidate.tables.map((rawTable, tableIndex) => {
    if (!isRecord(rawTable)) throw new Error(`Table ${tableIndex + 1} is not an object.`);
    let tableId = asString(rawTable.id) || uid('tbl');
    while (usedTableIds.has(tableId)) tableId = uid('tbl');
    usedTableIds.add(tableId);

    const rawColumns = Array.isArray(rawTable.columns) ? rawTable.columns : [];
    const usedColumnIds = new Set<string>();
    const columns: Column[] = rawColumns.map((rawColumn) => {
      if (!isRecord(rawColumn)) throw new Error('A column in the project file is not an object.');
      let columnId = asString(rawColumn.id) || uid('col');
      while (usedColumnIds.has(columnId)) columnId = uid('col');
      usedColumnIds.add(columnId);

      const reference = isRecord(rawColumn.references) ? rawColumn.references : null;
      const referenceTableId = reference ? asString(reference.tableId) : '';
      const referenceColumnId = reference ? asString(reference.columnId) : '';

      return {
        id: columnId,
        name: asString(rawColumn.name),
        type: asString(rawColumn.type, dialect === 'postgres' ? 'text' : 'varchar(255)'),
        nullable: rawColumn.nullable !== false,
        primaryKey: rawColumn.primaryKey === true,
        unique: rawColumn.unique === true,
        autoIncrement: rawColumn.autoIncrement === true,
        default:
          typeof rawColumn.default === 'number'
            ? String(rawColumn.default)
            : asString(rawColumn.default),
        onDelete: asOnDelete(rawColumn.onDelete),
        references:
          referenceTableId && referenceColumnId
            ? { tableId: referenceTableId, columnId: referenceColumnId }
            : null,
      };
    });

    if (columns.length === 0) {
      throw new Error(`Table “${asString(rawTable.name, 'unnamed')}” has no columns.`);
    }

    const position = isRecord(rawTable.position) ? rawTable.position : {};

    return {
      id: tableId,
      name: asString(rawTable.name, 'table'),
      color: TABLE_COLORS.includes(asString(rawTable.color))
        ? asString(rawTable.color)
        : TABLE_COLORS[tableIndex % TABLE_COLORS.length]!,
      columns,
      position: {
        x: asNumber(position.x, 60 + (tableIndex % 3) * 320),
        y: asNumber(position.y, 60 + Math.floor(tableIndex / 3) * 300),
      },
    };
  });

  return {
    name: asString(candidate.name, 'Imported schema') || 'Imported schema',
    dialect,
    tables,
  };
}
