import { findTable } from './schema-ops';
import { baseTypeName, typesCompatible } from './type-catalog';
import type { Dialect, Schema, Table } from './types';

export type IssueLevel = 'error' | 'warning';

export interface Issue {
  id: string;
  level: IssueLevel;
  message: string;
  tableId?: string;
  columnId?: string;
}

const isIntegerAutoIncrementType = (type: string): boolean => {
  const base = baseTypeName(type);
  return ['int', 'integer', 'bigint', 'smallint', 'tinyint', 'int2', 'int4', 'int8', 'serial', 'bigserial', 'smallserial', 'mediumint'].includes(
    base,
  );
};

/**
 * Collects everything that would make the diagram invalid or the generated SQL
 * fail. Errors block nothing (the user can keep designing), but the SQL panel
 * shows them so broken foreign keys never go unnoticed.
 */
export function validateSchema(schema: Pick<Schema, 'tables' | 'dialect'>): Issue[] {
  const issues: Issue[] = [];
  const { tables, dialect } = schema;
  const seenTableNames = new Map<string, Table>();

  for (const table of tables) {
    const key = table.name.trim().toLowerCase();
    if (!key) {
      issues.push({
        id: `${table.id}:name`,
        level: 'error',
        message: 'A table has no name.',
        tableId: table.id,
      });
    } else if (seenTableNames.has(key)) {
      issues.push({
        id: `${table.id}:duplicate`,
        level: 'error',
        message: `Two tables are called “${table.name}”. Table names must be unique.`,
        tableId: table.id,
      });
    } else {
      seenTableNames.set(key, table);
    }

    if (table.columns.length === 0) {
      issues.push({
        id: `${table.id}:empty`,
        level: 'error',
        message: `Table “${table.name}” has no columns.`,
        tableId: table.id,
      });
    }

    const seenColumnNames = new Map<string, string>();
    let autoIncrementCount = 0;

    for (const column of table.columns) {
      const columnKey = column.name.trim().toLowerCase();
      if (!columnKey) {
        issues.push({
          id: `${table.id}:${column.id}:name`,
          level: 'error',
          message: `Table “${table.name}” has a column without a name.`,
          tableId: table.id,
          columnId: column.id,
        });
      } else if (seenColumnNames.has(columnKey)) {
        issues.push({
          id: `${table.id}:${column.id}:duplicate`,
          level: 'error',
          message: `Column “${column.name}” appears twice in “${table.name}”.`,
          tableId: table.id,
          columnId: column.id,
        });
      } else {
        seenColumnNames.set(columnKey, column.id);
      }

      if (column.autoIncrement) {
        autoIncrementCount += 1;
        if (!isIntegerAutoIncrementType(column.type)) {
          issues.push({
            id: `${table.id}:${column.id}:autoinc`,
            level: 'warning',
            message: `“${table.name}.${column.name}” is auto-incrementing but its type is ${column.type}. Use an integer type.`,
            tableId: table.id,
            columnId: column.id,
          });
        }
      }

      if (column.primaryKey && column.nullable) {
        issues.push({
          id: `${table.id}:${column.id}:pknull`,
          level: 'warning',
          message: `Primary key “${table.name}.${column.name}” is set to nullable; generated SQL makes it NOT NULL.`,
          tableId: table.id,
          columnId: column.id,
        });
      }

      if (column.type.trim() === '') {
        issues.push({
          id: `${table.id}:${column.id}:type`,
          level: 'error',
          message: `Column “${table.name}.${column.name}” has no data type.`,
          tableId: table.id,
          columnId: column.id,
        });
      }

      if (!column.references) continue;
      const target = findTable(tables, column.references.tableId);
      if (!target) {
        issues.push({
          id: `${table.id}:${column.id}:fk`,
          level: 'error',
          message: `“${table.name}.${column.name}” references a table that no longer exists.`,
          tableId: table.id,
          columnId: column.id,
        });
        continue;
      }
      const targetColumn = target.columns.find(
        (entry) => entry.id === column.references?.columnId,
      );
      if (!targetColumn) {
        issues.push({
          id: `${table.id}:${column.id}:fk`,
          level: 'error',
          message: `“${table.name}.${column.name}” references a column that no longer exists in “${target.name}”.`,
          tableId: table.id,
          columnId: column.id,
        });
        continue;
      }
      if (!targetColumn.primaryKey && !targetColumn.unique) {
        issues.push({
          id: `${table.id}:${column.id}:fktarget`,
          level: 'warning',
          message: `“${table.name}.${column.name}” references “${target.name}.${targetColumn.name}”, which is neither a primary key nor unique.`,
          tableId: table.id,
          columnId: column.id,
        });
      }
      if (!typesCompatible(column.type, targetColumn.type)) {
        issues.push({
          id: `${table.id}:${column.id}:fktype`,
          level: 'warning',
          message: `Foreign key type mismatch: “${table.name}.${column.name}” is ${column.type} but “${target.name}.${targetColumn.name}” is ${targetColumn.type}.`,
          tableId: table.id,
          columnId: column.id,
        });
      }
    }

    if (autoIncrementCount > 1 && dialect === 'mysql') {
      issues.push({
        id: `${table.id}:autoinc-multi`,
        level: 'error',
        message: `MySQL allows only one auto-increment column per table, but “${table.name}” has ${autoIncrementCount}.`,
        tableId: table.id,
      });
    }

    if (table.columns.length > 0 && !table.columns.some((column) => column.primaryKey)) {
      issues.push({
        id: `${table.id}:nopk`,
        level: 'warning',
        message: `Table “${table.name}” has no primary key.`,
        tableId: table.id,
      });
    }
  }

  return issues;
}

export function issueCounts(issues: Issue[]): { errors: number; warnings: number } {
  return {
    errors: issues.filter((issue) => issue.level === 'error').length,
    warnings: issues.filter((issue) => issue.level === 'warning').length,
  };
}

export function issuesForTable(issues: Issue[], tableId: string): Issue[] {
  return issues.filter((issue) => issue.tableId === tableId);
}

export function dialectAllowsMultipleAutoIncrement(dialect: Dialect): boolean {
  return dialect !== 'mysql';
}
