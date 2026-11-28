import { useEffect, useRef, useState } from 'react';
import { parseSQL } from '../lib/parse-sql';
import type { Schema } from '../lib/types';
import { Modal } from './Modal';
import { SparkleIcon, UploadIcon } from './Icons';

const EXAMPLE = `CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE tasks (
  id BIGSERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL,
  assignee_id INTEGER,
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE tasks ADD CONSTRAINT tasks_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE tasks ADD CONSTRAINT tasks_assignee_id_fkey
  FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL;`;

interface ImportDialogProps {
  open: boolean;
  projectName: string;
  onClose: () => void;
  onImport: (schema: Schema, warnings: string[]) => void;
}

export function ImportDialog({ open, projectName, onClose, onImport }: ImportDialogProps) {
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setText('');
      setErrors([]);
    }
  }, [open]);

  const handleImport = () => {
    if (!text.trim()) {
      setErrors(['Paste a CREATE TABLE statement or choose a .sql file first.']);
      return;
    }
    const result = parseSQL(text, { name: projectName });
    if (result.errors.length > 0) {
      setErrors(result.errors);
      return;
    }
    if (result.schema.tables.length === 0) {
      setErrors(['No table could be imported.']);
      return;
    }
    setErrors([]);
    onImport(result.schema, result.warnings);
  };

  return (
    <Modal
      open={open}
      title="Import SQL"
      description="Paste CREATE TABLE statements. Primary keys, unique constraints, defaults and foreign keys are read."
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn--soft" onClick={() => setText(EXAMPLE)}>
            <SparkleIcon size={14} /> Use example
          </button>
          <span className="modal__spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={handleImport}>
            <UploadIcon size={14} /> Import tables
          </button>
        </>
      }
    >
      <div className="import-toolbar">
        <label className="btn btn--soft">
          <UploadIcon size={14} /> Choose .sql file
          <input
            ref={fileInput}
            type="file"
            accept=".sql,.txt,text/plain"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setText(await file.text());
              setErrors([]);
              event.target.value = '';
            }}
          />
        </label>
        <span className="muted small">PostgreSQL and MySQL syntax</span>
      </div>
      <textarea
        className="input import-textarea input--mono"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setErrors([]);
        }}
        placeholder="CREATE TABLE customers (&#10;  id serial PRIMARY KEY,&#10;  email varchar(255) NOT NULL UNIQUE&#10;);"
        spellCheck={false}
        aria-label="SQL to import"
      />
      {errors.length > 0 && (
        <ul className="form-errors">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
      <p className="muted small">
        Importing replaces the tables in the current project. Undo brings them back.
      </p>
    </Modal>
  );
}
