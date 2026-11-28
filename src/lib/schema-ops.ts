import { uid } from './ids';
import { defaultType, idType } from './type-catalog';
import type {
  Column,
  ColumnReference,
  Dialect,
  OnDeleteAction,
  Schema,
  Table,
} from './types';
import { TABLE_COLORS } from './types';

export function createColumn(
  name: string,
  dialect: Dialect,
  overrides: Partial<Column> = {},
): Column {
  return {
    id: uid('col'),
    name,
    type: defaultType(dialect),
    nullable: true,
    primaryKey: false,
    unique: false,
    autoIncrement: false,
    default: '',
    references: null,
    onDelete: 'no action',
    ...overrides,
  };
}

export function createPrimaryKeyColumn(dialect: Dialect, name = 'id'): Column {
  return createColumn(name, dialect, {
    type: idType(dialect),
    nullable: false,
    primaryKey: true,
    autoIncrement: true,
  });
}

export function createTable(
  name: string,
  dialect: Dialect,
  position: { x: number; y: number },
  options: { columns?: Column[]; color?: string; colorIndex?: number } = {},
): Table {
  const colorIndex = options.colorIndex ?? 0;
  return {
    id: uid('tbl'),
    name,
    color: options.color ?? TABLE_COLORS[colorIndex % TABLE_COLORS.length]!,
    columns: options.columns ?? [createPrimaryKeyColumn(dialect)],
    position,
  };
}

export function uniqueName(base: string, taken: string[]): string {
  const cleaned = base.trim() || 'table';
  if (!taken.some((name) => name.toLowerCase() === cleaned.toLowerCase())) return cleaned;
  let index = 2;
  while (taken.some((name) => name.toLowerCase() === `${cleaned}_${index}`.toLowerCase())) {
    index += 1;
  }
  return `${cleaned}_${index}`;
}

export function uniqueColumnName(base: string, columns: Column[]): string {
  const cleaned = base.trim() || 'column';
  if (!columns.some((column) => column.name.toLowerCase() === cleaned.toLowerCase())) {
    return cleaned;
  }
  let index = 2;
  while (
    columns.some((column) => column.name.toLowerCase() === `${cleaned}_${index}`.toLowerCase())
  ) {
    index += 1;
  }
  return `${cleaned}_${index}`;
}

export function nextPosition(tables: Table[]): { x: number; y: number } {
  if (tables.length === 0) return { x: 80, y: 80 };
  const columns = 3;
  const index = tables.length;
  return {
    x: 80 + (index % columns) * 300,
    y: 80 + Math.floor(index / columns) * 260,
  };
}

export function findTable(tables: Table[], tableId: string | null): Table | undefined {
  if (!tableId) return undefined;
  return tables.find((table) => table.id === tableId);
}

export function findColumn(
  tables: Table[],
  tableId: string | null,
  columnId: string | null,
): { table: Table; column: Column } | undefined {
  const table = findTable(tables, tableId);
  if (!table || !columnId) return undefined;
  const column = table.columns.find((entry) => entry.id === columnId);
  return column ? { table, column } : undefined;
}

export function renameTable(tables: Table[], tableId: string, name: string): Table[] {
  return tables.map((table) => (table.id === tableId ? { ...table, name } : table));
}

export function moveTable(
  tables: Table[],
  tableId: string,
  position: { x: number; y: number },
): Table[] {
  return tables.map((table) => (table.id === tableId ? { ...table, position } : table));
}

export function updateColumn(
  tables: Table[],
  tableId: string,
  columnId: string,
  patch: Partial<Column>,
): Table[] {
  return tables.map((table) =>
    table.id === tableId
      ? {
          ...table,
          columns: table.columns.map((column) =>
            column.id === columnId ? { ...column, ...patch } : column,
          ),
        }
      : table,
  );
}

export function addColumn(tables: Table[], tableId: string, column: Column): Table[] {
  return tables.map((table) =>
    table.id === tableId ? { ...table, columns: [...table.columns, column] } : table,
  );
}

export function removeColumn(tables: Table[], tableId: string, columnId: string): Table[] {
  return tables.map((table) => {
    if (table.id === tableId) {
      return { ...table, columns: table.columns.filter((column) => column.id !== columnId) };
    }
    // Drop foreign keys that pointed at the removed column.
    const columns = table.columns.map((column) =>
      column.references &&
      column.references.tableId === tableId &&
      column.references.columnId === columnId
        ? { ...column, references: null }
        : column,
    );
    return columns === table.columns ? table : { ...table, columns };
  });
}

export function removeTable(tables: Table[], tableId: string): Table[] {
  return tables
    .filter((table) => table.id !== tableId)
    .map((table) => ({
      ...table,
      columns: table.columns.map((column) =>
        column.references && column.references.tableId === tableId
          ? { ...column, references: null }
          : column,
      ),
    }));
}

export function duplicateTable(tables: Table[], tableId: string): { tables: Table[]; newId: string } {
  const table = findTable(tables, tableId);
  if (!table) return { tables, newId: '' };
  const newId = uid('tbl');
  const copy: Table = {
    ...table,
    id: newId,
    name: uniqueName(
      `${table.name}_copy`,
      tables.map((entry) => entry.name),
    ),
    position: { x: table.position.x + 40, y: table.position.y + 40 },
    columns: table.columns.map((column) => ({
      ...column,
      id: uid('col'),
      // Keep foreign keys, they still point at the same target columns.
    })),
  };
  return { tables: [...tables, copy], newId };
}

export function setReference(
  tables: Table[],
  tableId: string,
  columnId: string,
  reference: ColumnReference | null,
): Table[] {
  return updateColumn(tables, tableId, columnId, { references: reference });
}

export function addTableToSchema(schema: Schema, table: Table): Schema {
  return { ...schema, tables: [...schema.tables, table] };
}

export function singularize(name: string): string {
  if (/ies$/i.test(name)) return name.replace(/ies$/i, 'y');
  if (/(ses|xes|zes|ches|shes)$/i.test(name)) return name.replace(/es$/i, '');
  if (/s$/i.test(name) && !/ss$/i.test(name)) return name.replace(/s$/i, '');
  return name;
}

/**
 * Builds a classic join table with a composite primary key made of two foreign
 * keys. This is how a many-to-many relationship is represented in SQL.
 */
export function createJoinTable(
  tables: Table[],
  dialect: Dialect,
  leftTableId: string,
  rightTableId: string,
): { tables: Table[]; newTableId: string } | { error: string } {
  const left = findTable(tables, leftTableId);
  const right = findTable(tables, rightTableId);
  if (!left || !right) return { error: 'Pick two tables first.' };
  if (left.id === right.id) return { error: 'Pick two different tables.' };
  if (left.columns.length === 0 || right.columns.length === 0) {
    return { error: 'Both tables need at least one column.' };
  }

  const leftKey = left.columns.find((column) => column.primaryKey) ?? left.columns[0]!;
  const rightKey = right.columns.find((column) => column.primaryKey) ?? right.columns[0]!;

  const target = findTable(tables, rightTableId)!;
  const name = uniqueName(
    `${singularize(left.name)}_${singularize(right.name)}`,
    tables.map((table) => table.name),
  );

  const newId = uid('tbl');
  const leftColumnName = uniqueColumnName(`${singularize(left.name)}_id`, []);
  const rightColumnName = uniqueColumnName(`${singularize(target.name)}_id`, [
    { ...createColumn(leftColumnName, dialect) },
  ]);
  const table: Table = {
    id: newId,
    name,
    color: TABLE_COLORS[tables.length % TABLE_COLORS.length]!,
    position: {
      x: Math.round((left.position.x + right.position.x) / 2),
      y: Math.max(left.position.y, right.position.y) + 280,
    },
    columns: [
      {
        ...createColumn(leftColumnName, dialect),
        type: leftKey.type,
        nullable: false,
        primaryKey: true,
        references: { tableId: left.id, columnId: leftKey.id },
      },
      {
        ...createColumn(rightColumnName, dialect),
        type: rightKey.type,
        nullable: false,
        primaryKey: true,
        references: { tableId: target.id, columnId: rightKey.id },
      },
    ],
  };

  return { tables: [...tables, table], newTableId: newId };
}

export function updateOnDelete(
  tables: Table[],
  tableId: string,
  columnId: string,
  onDelete: OnDeleteAction,
): Table[] {
  return updateColumn(tables, tableId, columnId, { onDelete });
}
