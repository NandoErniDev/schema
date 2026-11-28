import { findTable } from './schema-ops';
import type { Column, Schema, Table } from './types';

export type Cardinality = 'one-to-one' | 'one-to-many';

export interface Relationship {
  id: string;
  fromTableId: string;
  fromColumnId: string;
  toTableId: string;
  toColumnId: string;
  cardinality: Cardinality;
  onDelete: string;
}

/** A join table that turns two one-to-many relationships into a many-to-many. */
export interface ManyToMany {
  tableId: string;
  leftTableId: string;
  rightTableId: string;
  leftColumnId: string;
  rightColumnId: string;
}

export function isJunctionTable(table: Table): boolean {
  const foreignKeys = table.columns.filter((column) => column.references);
  if (foreignKeys.length < 2) return false;
  if (table.columns.length < 2) return false;
  // Every column must be either a foreign key or part of the primary key, and
  // the foreign keys must make up the whole primary key.
  const allColumnsRelevant = table.columns.every(
    (column) => column.references !== null || column.primaryKey,
  );
  if (!allColumnsRelevant) return false;
  return foreignKeys.every((column) => column.primaryKey);
}

export function getRelationships(schema: Pick<Schema, 'tables'>): Relationship[] {
  const relationships: Relationship[] = [];
  for (const table of schema.tables) {
    for (const column of table.columns) {
      if (!column.references) continue;
      const targetTable = findTable(schema.tables, column.references.tableId);
      if (!targetTable) continue;
      if (!targetTable.columns.some((entry) => entry.id === column.references?.columnId)) {
        continue;
      }
      relationships.push({
        id: `${table.id}:${column.id}`,
        fromTableId: table.id,
        fromColumnId: column.id,
        toTableId: targetTable.id,
        toColumnId: column.references.columnId,
        cardinality: isOneToOne(column) ? 'one-to-one' : 'one-to-many',
        onDelete: column.onDelete,
      });
    }
  }
  return relationships;
}

/**
 * A foreign key that is unique (or itself the primary key) can only point at a
 * single row, which makes the relationship one-to-one.
 */
export function isOneToOne(column: Column): boolean {
  return column.unique || column.primaryKey;
}

export function getManyToMany(schema: Pick<Schema, 'tables'>): ManyToMany[] {
  const result: ManyToMany[] = [];
  for (const table of schema.tables) {
    if (!isJunctionTable(table)) continue;
    const foreignKeys = table.columns.filter((column) => column.references);
    const [first, second] = foreignKeys;
    if (!first?.references || !second?.references) continue;
    if (first.references.tableId === second.references.tableId) continue;
    result.push({
      tableId: table.id,
      leftTableId: first.references.tableId,
      leftColumnId: first.id,
      rightTableId: second.references.tableId,
      rightColumnId: second.id,
    });
  }
  return result;
}

export function relationshipsForTable(
  relationships: Relationship[],
  tableId: string,
): Relationship[] {
  return relationships.filter(
    (relationship) =>
      relationship.fromTableId === tableId || relationship.toTableId === tableId,
  );
}

export function relationshipLabel(cardinality: Cardinality): string {
  return cardinality === 'one-to-one' ? '1:1' : '1:N';
}

/** Human readable summary, used in the inspector. */
export function describeRelationship(
  relationship: Relationship,
  tables: Table[],
): string {
  const from = findTable(tables, relationship.fromTableId);
  const to = findTable(tables, relationship.toTableId);
  const fromColumn = from?.columns.find((column) => column.id === relationship.fromColumnId);
  const toColumn = to?.columns.find((column) => column.id === relationship.toColumnId);
  if (!from || !to || !fromColumn || !toColumn) return 'Relationship';
  return `${from.name}.${fromColumn.name} → ${to.name}.${toColumn.name}`;
}
