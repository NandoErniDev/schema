import { describe, expect, it } from 'vitest';
import {
  getManyToMany,
  getRelationships,
  isJunctionTable,
  isOneToOne,
  relationshipLabel,
} from './relationships';
import { createSampleSchema } from './sample';
import { validateSchema } from './validate';
import type { Schema, Table } from './types';

function sample(): Schema {
  return createSampleSchema();
}

function tableByName(schema: Schema, name: string): Table {
  const table = schema.tables.find((entry) => entry.name === name);
  if (!table) throw new Error(`Missing table ${name}`);
  return table;
}

describe('relationships', () => {
  it('derives every foreign key as a relationship', () => {
    const relationships = getRelationships(sample());
    expect(relationships).toHaveLength(6);
    expect(relationships.map((relationship) => relationship.onDelete)).toContain('cascade');
    expect(relationships.map((relationship) => relationship.onDelete)).toContain('set null');
  });

  it('detects one-to-one relationships from unique foreign keys', () => {
    const schema = sample();
    const profiles = tableByName(schema, 'profiles');
    const userFk = profiles.columns.find((column) => column.name === 'user_id')!;
    expect(isOneToOne(userFk)).toBe(true);

    const relationship = getRelationships(schema).find(
      (entry) => entry.fromTableId === profiles.id,
    )!;
    expect(relationship.cardinality).toBe('one-to-one');
    expect(relationshipLabel(relationship.cardinality)).toBe('1:1');
  });

  it('keeps nullable foreign keys one-to-many', () => {
    const schema = sample();
    const comments = tableByName(schema, 'comments');
    const relationships = getRelationships(schema).filter(
      (entry) => entry.fromTableId === comments.id,
    );
    expect(relationships).toHaveLength(2);
    expect(relationships.every((entry) => entry.cardinality === 'one-to-many')).toBe(true);
  });

  it('recognises the many-to-many join table', () => {
    const schema = sample();
    const postTags = tableByName(schema, 'post_tags');
    expect(isJunctionTable(postTags)).toBe(true);
    expect(isJunctionTable(tableByName(schema, 'posts'))).toBe(false);

    const manyToMany = getManyToMany(schema);
    expect(manyToMany).toHaveLength(1);
    expect(manyToMany[0]?.tableId).toBe(postTags.id);
    const names = [manyToMany[0]?.leftTableId, manyToMany[0]?.rightTableId].map(
      (id) => schema.tables.find((table) => table.id === id)?.name,
    );
    expect(names.sort()).toEqual(['posts', 'tags']);
  });

  it('ignores references to removed tables instead of throwing', () => {
    const schema = sample();
    schema.tables = schema.tables.filter((table) => table.name !== 'users');
    expect(() => getRelationships(schema)).not.toThrow();
    expect(getRelationships(schema)).toHaveLength(3);
  });
});

describe('validation', () => {
  it('accepts the sample schema', () => {
    expect(validateSchema(sample())).toEqual([]);
  });

  it('reports duplicate names', () => {
    const schema = sample();
    schema.tables[1]!.name = 'users';
    const issues = validateSchema(schema);
    expect(issues.some((issue) => issue.message.includes('Table names must be unique'))).toBe(true);
  });

  it('warns about missing primary keys and non-unique foreign key targets', () => {
    const schema = sample();
    const tags = tableByName(schema, 'tags');
    tags.columns[0]!.primaryKey = false;
    const issues = validateSchema(schema);
    expect(issues.some((issue) => issue.message.includes('has no primary key'))).toBe(true);
    expect(
      issues.some((issue) => issue.message.includes('neither a primary key nor unique')),
    ).toBe(true);
  });

  it('reports type mismatches and missing reference targets', () => {
    const schema = sample();
    const posts = tableByName(schema, 'posts');
    const author = posts.columns.find((column) => column.name === 'author_id')!;
    author.type = 'uuid';
    const issues = validateSchema(schema);
    expect(issues.some((issue) => issue.message.includes('Foreign key type mismatch'))).toBe(true);

    author.type = 'integer';
    author.references = { tableId: 'gone', columnId: 'gone' };
    const broken = validateSchema(schema);
    expect(broken.some((issue) => issue.message.includes('no longer exists'))).toBe(true);
  });

  it('reports empty columns and tables', () => {
    const schema = sample();
    tableByName(schema, 'tags').columns = [];
    const issues = validateSchema(schema);
    expect(issues.some((issue) => issue.message.includes('has no columns'))).toBe(true);
  });

  it('counts only one auto-increment column per MySQL table', () => {
    const schema = sample();
    schema.dialect = 'mysql';
    const users = tableByName(schema, 'users');
    users.columns[1]!.autoIncrement = true;
    users.columns[1]!.type = 'int';
    const issues = validateSchema(schema);
    expect(
      issues.some((issue) => issue.message.includes('only one auto-increment column')),
    ).toBe(true);
  });
});
