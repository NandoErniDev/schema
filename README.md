# SCHEMA

A visual database schema designer for the browser. Draw tables on a canvas, connect
foreign keys, and get ready-to-run PostgreSQL or MySQL DDL — no account, no backend.

**Live:** https://schema.naerdev.ch

## Features

- **Visual editor** — add tables, edit columns, set primary keys, unique constraints,
  nullability, defaults and auto-increment on a pan/zoom canvas with free table placement.
- **Relationships** — drag from a column's dot onto another table's column to create a
  foreign key. One-to-one (unique foreign key), one-to-many and many-to-many (join tables
  with a composite key of two foreign keys) are detected and drawn automatically.
- **SQL generation** — PostgreSQL and MySQL DDL, including `ALTER TABLE` foreign keys,
  composite primary keys, `ON DELETE` actions and engine-aware type mapping
  (`serial` → `int AUTO_INCREMENT`, `timestamptz` → `timestamp`, …).
- **SQL import** — paste PostgreSQL/MySQL `CREATE TABLE` statements (with table-level
  constraints and `ALTER TABLE … ADD CONSTRAINT`), or load a `.sql` file.
- **SQL preview** — syntax-highlighted, copyable and downloadable.
- **Projects** — stored locally in the browser, exportable/importable as JSON,
  with an unsaved-changes warning and a recovery draft.
- **Export diagrams** — PNG and SVG of the whole diagram.
- **Dark and light themes**, responsive layout, keyboard shortcuts (⌘Z / ⇧⌘Z / ⌘S / ⌘↵).

## Stack

- React 19 + TypeScript + Vite
- [React Flow](https://reactflow.dev) (`@xyflow/react` 12) for the diagram canvas
- `html-to-image` for PNG/SVG export
- Vitest for the schema, relationship, SQL generation and import tests

The schema is a plain, serialisable data model (`src/lib/types.ts`): tables hold ordered
columns, and a foreign key is a `{ tableId, columnId }` reference stored on the column.
The SQL generator, validator and importer all work on that model, which is why projects
round-trip through JSON and generated SQL without losing information.

## Development

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 40 unit tests
npm run build     # typecheck + production build in dist/
```

`scripts/ui-check.mjs` is an optional Playwright smoke test (it is not part of the
dependencies). It loads the app, checks the generated SQL, creates a table, undoes the
change and captures screenshots:

```bash
npm install --no-save playwright && npx playwright install chromium
BASE_URL=http://localhost:5173 node scripts/ui-check.mjs
```

## Project layout

```
src/
  App.tsx                 workspace shell: canvas, toolbar, history, persistence
  components/             table node, sidebar, inspector, SQL drawer, dialogs
  hooks/useSchemaHistory  undo/redo with coalesced edits
  lib/sql.ts              PostgreSQL/MySQL DDL generation
  lib/parse-sql.ts        CREATE TABLE / ALTER TABLE importer
  lib/relationships.ts    relationship cardinality and join-table detection
  lib/validate.ts         schema checks shown in the SQL preview
  lib/project-io.ts       project JSON format
  lib/sample.ts           demo blog schema
```

## License

MIT
