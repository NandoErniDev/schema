import { describe, expect, it } from 'vitest';
import { parseSQL, stripSqlComments } from './parse-sql';
import { createSampleSchema } from './sample';
import { formatDefault, generateSQL } from './sql';
import type { Schema } from './types';

function normalized(schema: Schema) {
  return schema.tables
    .map((table) => ({
      name: table.name,
      columns: table.columns
        .map((column) => {
          const targetTable = column.references
            ? schema.tables.find((entry) => entry.id === column.references?.tableId)
            : undefined;
          const targetColumn = targetTable?.columns.find(
            (entry) => entry.id === column.references?.columnId,
          );
          return {
            name: column.name,
            type: column.type.toLowerCase(),
            nullable: column.nullable,
            primaryKey: column.primaryKey,
            unique: column.unique,
            autoIncrement: column.autoIncrement,
            default: formatDefault(column.default),
            onDelete: column.onDelete,
            references:
              targetTable && targetColumn
                ? `${targetTable.name}.${targetColumn.name}`
                : null,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

describe('SQL import', () => {
  it('reads a PostgreSQL table with inline constraints', () => {
    const result = parseSQL(`
      -- the user accounts
      CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        role VARCHAR(20) NOT NULL DEFAULT 'member',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE posts (
        id BIGSERIAL PRIMARY KEY,
        author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        published BOOLEAN DEFAULT false
      );
    `);

    expect(result.errors).toEqual([]);
    expect(result.schema.dialect).toBe('postgres');
    expect(result.schema.tables).toHaveLength(2);

    const users = result.schema.tables[0]!;
    expect(users.name).toBe('users');
    expect(users.columns.map((column) => column.name)).toEqual([
      'id',
      'email',
      'role',
      'created_at',
    ]);
    expect(users.columns[0]).toMatchObject({
      type: 'SERIAL',
      primaryKey: true,
      nullable: false,
      autoIncrement: true,
    });
    expect(users.columns[1]).toMatchObject({ nullable: false, unique: true });
    expect(users.columns[2]!.default).toBe("'member'");
    expect(users.columns[3]!.default).toBe('now()');

    const posts = result.schema.tables[1]!;
    const author = posts.columns.find((column) => column.name === 'author_id')!;
    expect(author.references).toEqual({
      tableId: users.id,
      columnId: users.columns[0]!.id,
    });
    expect(author.onDelete).toBe('cascade');
  });

  it('reads MySQL backticks, AUTO_INCREMENT and ALTER TABLE keys', () => {
    const result = parseSQL(`
      CREATE TABLE \`customers\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`email\` varchar(255) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

      CREATE TABLE \`orders\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`customer_id\` int NOT NULL,
        \`total\` decimal(10,2) NOT NULL DEFAULT '0.00',
        PRIMARY KEY (\`id\`)
      );

      ALTER TABLE \`orders\`
        ADD CONSTRAINT \`orders_customer_id_fkey\`
        FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\` (\`id\`) ON DELETE RESTRICT;
    `);

    expect(result.errors).toEqual([]);
    expect(result.schema.dialect).toBe('mysql');
    const customers = result.schema.tables[0]!;
    expect(customers.columns[0]).toMatchObject({
      name: 'id',
      primaryKey: true,
      autoIncrement: true,
    });
    expect(customers.columns[1]!.unique).toBe(true);

    const orders = result.schema.tables[1]!;
    const customer = orders.columns.find((column) => column.name === 'customer_id')!;
    expect(customer.references?.tableId).toBe(customers.id);
    expect(customer.onDelete).toBe('restrict');
  });

  it('round-trips the sample schema through PostgreSQL SQL', () => {
    const original = createSampleSchema();
    const { sql } = generateSQL(original);
    const imported = parseSQL(sql, { name: original.name });
    expect(imported.errors).toEqual([]);
    expect(normalized(imported.schema)).toEqual(normalized(original));
  });

  it('round-trips composite primary keys and quoted identifiers', () => {
    const original = createSampleSchema();
    const imported = parseSQL(generateSQL(original).sql);
    const postTags = imported.schema.tables.find((table) => table.name === 'post_tags')!;
    expect(postTags.columns.filter((column) => column.primaryKey)).toHaveLength(2);
    expect(postTags.columns.every((column) => column.references)).toBe(true);
  });

  it('keeps quoted and reserved identifiers intact', () => {
    const result = parseSQL(`
      CREATE TABLE "order items" (
        "id" uuid PRIMARY KEY,
        "order id" uuid,
        "note" text
      );
    `);
    expect(result.errors).toEqual([]);
    expect(result.schema.tables[0]!.name).toBe('order items');
    expect(result.schema.tables[0]!.columns.map((column) => column.name)).toEqual([
      'id',
      'order id',
      'note',
    ]);
  });

  it('warns about references to unknown tables but imports the rest', () => {
    const result = parseSQL(`
      CREATE TABLE posts (
        id SERIAL PRIMARY KEY,
        author_id INTEGER REFERENCES users(id)
      );
    `);
    expect(result.errors).toEqual([]);
    expect(result.schema.tables).toHaveLength(1);
    expect(result.schema.tables[0]!.columns[1]!.references).toBeNull();
    expect(result.warnings.join(' ')).toContain('unknown table “users”');
  });

  it('reports files without CREATE TABLE', () => {
    const result = parseSQL('SELECT 1;');
    expect(result.errors).toContain('No CREATE TABLE statement was found.');
  });

  it('strips comments without touching string literals', () => {
    const sql = stripSqlComments(
      "CREATE TABLE t (a text DEFAULT '-- not a comment'); -- trailing\n/* block */ SELECT 1;",
    );
    expect(sql).toContain("'-- not a comment'");
    expect(sql).not.toContain('trailing');
    expect(sql).not.toContain('block');
  });

  it('handles inline references with quoted names', () => {
    const result = parseSQL(`
      CREATE TABLE "accounts" ("id" uuid PRIMARY KEY);
      CREATE TABLE "sessions" (
        "id" uuid PRIMARY KEY,
        "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE SET NULL
      );
    `);
    expect(result.errors).toEqual([]);
    const sessions = result.schema.tables[1]!;
    expect(sessions.columns[1]!.references?.tableId).toBe(result.schema.tables[0]!.id);
    expect(sessions.columns[1]!.onDelete).toBe('set null');
  });
});
