import { describe, expect, it } from 'vitest';
import { parseProjectFile, serializeProject } from './project-io';
import { createSampleSchema } from './sample';
import { highlightSQL, tokenText } from './highlight';

describe('project files', () => {
  it('round-trips a schema without losing anything', () => {
    const schema = createSampleSchema();
    const restored = parseProjectFile(serializeProject(schema));
    expect(restored).toEqual(schema);
  });

  it('accepts a bare schema object', () => {
    const schema = createSampleSchema();
    const restored = parseProjectFile(JSON.stringify(schema));
    expect(restored.tables).toHaveLength(schema.tables.length);
  });

  it('rejects broken files with a readable message', () => {
    expect(() => parseProjectFile('not json')).toThrow('not valid JSON');
    expect(() => parseProjectFile('{"tables": 3}')).toThrow('no “tables” array');
    expect(() =>
      parseProjectFile(
        JSON.stringify({ tables: [{ name: 'empty', columns: [], position: { x: 0, y: 0 } }] }),
      ),
    ).toThrow('has no columns');
  });

  it('fills missing fields instead of crashing', () => {
    const restored = parseProjectFile(
      JSON.stringify({
        dialect: 'sqlite',
        tables: [{ name: 'things', columns: [{ name: 'id' }] }],
      }),
    );
    expect(restored.dialect).toBe('postgres');
    expect(restored.tables[0]!.columns[0]).toMatchObject({
      name: 'id',
      type: 'text',
      nullable: true,
      primaryKey: false,
    });
    expect(restored.tables[0]!.position).toEqual({ x: 60, y: 60 });
  });
});

describe('SQL highlighting', () => {
  it('keeps every character of the input', () => {
    const sql = `-- schema\nCREATE TABLE "users" (\n  id serial PRIMARY KEY,\n  email varchar(255) NOT NULL DEFAULT 'a@b.c'\n);\nALTER TABLE posts ADD CONSTRAINT fk FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE;`;
    expect(tokenText(highlightSQL(sql))).toBe(sql);
  });

  it('classifies keywords, types, strings and comments', () => {
    const tokens = highlightSQL("CREATE TABLE t (id serial, name text DEFAULT 'x'); -- done");
    expect(tokens.find((token) => token.text === 'CREATE')?.kind).toBe('keyword');
    expect(tokens.find((token) => token.text === 'serial')?.kind).toBe('type');
    expect(tokens.find((token) => token.text === "'x'")?.kind).toBe('string');
    expect(tokens.find((token) => token.text === '-- done')?.kind).toBe('comment');
  });
});
