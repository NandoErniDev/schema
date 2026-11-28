/**
 * The internal schema model. Everything the editor, the SQL generator and the
 * importer work with is plain data, so a project can be serialised to JSON and
 * restored without any loss.
 */

export type Dialect = 'postgres' | 'mysql';

export interface DialectInfo {
  id: Dialect;
  label: string;
  short: string;
  fileExtension: string;
}

export const DIALECTS: DialectInfo[] = [
  { id: 'postgres', label: 'PostgreSQL', short: 'PG', fileExtension: 'postgresql' },
  { id: 'mysql', label: 'MySQL', short: 'MY', fileExtension: 'mysql' },
];

export type OnDeleteAction = 'no action' | 'cascade' | 'restrict' | 'set null';

export const ON_DELETE_ACTIONS: OnDeleteAction[] = [
  'no action',
  'cascade',
  'restrict',
  'set null',
];

/** A foreign key target, stored on the referencing column. */
export interface ColumnReference {
  tableId: string;
  columnId: string;
}

export interface Column {
  id: string;
  name: string;
  type: string;
  /** False means NOT NULL. Primary keys are never nullable in generated SQL. */
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  autoIncrement: boolean;
  /** Raw SQL default expression, empty when there is none. */
  default: string;
  references: ColumnReference | null;
  onDelete: OnDeleteAction;
}

export interface Table {
  id: string;
  name: string;
  /** Accent colour for the table card, one of TABLE_COLORS. */
  color: string;
  columns: Column[];
  position: { x: number; y: number };
}

export interface Schema {
  name: string;
  dialect: Dialect;
  tables: Table[];
}

export interface SavedProject {
  id: string;
  name: string;
  schema: Schema;
  createdAt: string;
  updatedAt: string;
}

export const TABLE_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#a855f7',
  '#14b8a6',
  '#e879f9',
];

export function dialectInfo(dialect: Dialect): DialectInfo {
  return DIALECTS.find((d) => d.id === dialect) ?? DIALECTS[0]!;
}
