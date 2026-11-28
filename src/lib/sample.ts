import { uid } from './ids';
import type { Column, Schema, Table } from './types';

interface ColumnSpec {
  name: string;
  type: string;
  pk?: boolean;
  nullable?: boolean;
  unique?: boolean;
  default?: string;
  autoIncrement?: boolean;
  references?: { table: string; column: string };
  onDelete?: 'cascade' | 'restrict' | 'set null';
}

const TABLES: {
  key: string;
  name: string;
  color: string;
  position: { x: number; y: number };
  columns: ColumnSpec[];
}[] = [
  {
    key: 'users',
    name: 'users',
    color: '#6366f1',
    position: { x: 40, y: 40 },
    columns: [
      { name: 'id', type: 'serial', pk: true, autoIncrement: true, nullable: false },
      { name: 'email', type: 'varchar(255)', nullable: false, unique: true },
      { name: 'name', type: 'varchar(120)', nullable: false },
      { name: 'role', type: 'varchar(20)', nullable: false, default: 'member' },
      { name: 'created_at', type: 'timestamptz', nullable: false, default: 'now()' },
    ],
  },
  {
    key: 'profiles',
    name: 'profiles',
    color: '#0ea5e9',
    position: { x: 400, y: 40 },
    columns: [
      { name: 'id', type: 'serial', pk: true, autoIncrement: true, nullable: false },
      {
        name: 'user_id',
        type: 'integer',
        nullable: false,
        unique: true,
        references: { table: 'users', column: 'id' },
        onDelete: 'cascade',
      },
      { name: 'bio', type: 'text', nullable: true },
      { name: 'website', type: 'varchar(255)', nullable: true },
    ],
  },
  {
    key: 'posts',
    name: 'posts',
    color: '#10b981',
    position: { x: 40, y: 420 },
    columns: [
      { name: 'id', type: 'serial', pk: true, autoIncrement: true, nullable: false },
      {
        name: 'author_id',
        type: 'integer',
        nullable: false,
        references: { table: 'users', column: 'id' },
      },
      { name: 'title', type: 'varchar(200)', nullable: false },
      { name: 'slug', type: 'varchar(200)', nullable: false, unique: true },
      { name: 'body', type: 'text', nullable: true },
      { name: 'status', type: 'varchar(20)', nullable: false, default: 'draft' },
      { name: 'created_at', type: 'timestamptz', nullable: false, default: 'now()' },
    ],
  },
  {
    key: 'comments',
    name: 'comments',
    color: '#f59e0b',
    position: { x: 400, y: 420 },
    columns: [
      { name: 'id', type: 'serial', pk: true, autoIncrement: true, nullable: false },
      {
        name: 'post_id',
        type: 'integer',
        nullable: false,
        references: { table: 'posts', column: 'id' },
        onDelete: 'cascade',
      },
      {
        name: 'author_id',
        type: 'integer',
        nullable: true,
        references: { table: 'users', column: 'id' },
        onDelete: 'set null',
      },
      { name: 'body', type: 'text', nullable: false },
      { name: 'created_at', type: 'timestamptz', nullable: false, default: 'now()' },
    ],
  },
  {
    key: 'tags',
    name: 'tags',
    color: '#a855f7',
    position: { x: 760, y: 40 },
    columns: [
      { name: 'id', type: 'serial', pk: true, autoIncrement: true, nullable: false },
      { name: 'name', type: 'varchar(60)', nullable: false, unique: true },
    ],
  },
  {
    key: 'post_tags',
    name: 'post_tags',
    color: '#14b8a6',
    position: { x: 760, y: 420 },
    columns: [
      {
        name: 'post_id',
        type: 'integer',
        pk: true,
        nullable: false,
        references: { table: 'posts', column: 'id' },
        onDelete: 'cascade',
      },
      {
        name: 'tag_id',
        type: 'integer',
        pk: true,
        nullable: false,
        references: { table: 'tags', column: 'id' },
        onDelete: 'cascade',
      },
    ],
  },
];

/**
 * A small but complete blog schema: it demonstrates one-to-one (profiles),
 * one-to-many (posts, comments) and many-to-many (post_tags) relationships.
 */
export function createSampleSchema(): Schema {
  const ids = new Map<string, string>(TABLES.map((table) => [table.key, uid('tbl')]));

  const tables: Table[] = TABLES.map((definition) => ({
    id: ids.get(definition.key)!,
    name: definition.name,
    color: definition.color,
    position: { ...definition.position },
    columns: definition.columns.map<Column>((spec) => ({
      id: uid('col'),
      name: spec.name,
      type: spec.type,
      nullable: spec.nullable ?? false,
      primaryKey: spec.pk ?? false,
      unique: spec.unique ?? false,
      autoIncrement: spec.autoIncrement ?? false,
      default: spec.default ?? '',
      references: null,
      onDelete: spec.onDelete ?? 'no action',
    })),
  }));

  // Resolve reference names into ids now that every table exists.
  TABLES.forEach((definition, tableIndex) => {
    definition.columns.forEach((spec, columnIndex) => {
      if (!spec.references) return;
      const targetTable = TABLES.find((entry) => entry.key === spec.references?.table);
      const targetId = targetTable ? ids.get(targetTable.key) : undefined;
      const targetTableNode = tables.find((table) => table.id === targetId);
      const targetColumn = targetTableNode?.columns.find(
        (column) => column.name === spec.references?.column,
      );
      const column = tables[tableIndex]?.columns[columnIndex];
      if (!targetTableNode || !targetColumn || !column) return;
      column.references = { tableId: targetTableNode.id, columnId: targetColumn.id };
    });
  });

  return { name: 'Blog schema', dialect: 'postgres', tables };
}
