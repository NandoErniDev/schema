import { useEffect, useState } from 'react';
import type { Table } from '../lib/types';
import { Modal } from './Modal';
import { LinkIcon } from './Icons';

interface JoinDialogProps {
  open: boolean;
  tables: Table[];
  onClose: () => void;
  onCreate: (leftTableId: string, rightTableId: string) => void;
}

export function JoinDialog({ open, tables, onClose, onCreate }: JoinDialogProps) {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');

  useEffect(() => {
    if (open) {
      setLeft(tables[0]?.id ?? '');
      setRight(tables[1]?.id ?? '');
    }
  }, [open, tables]);

  const valid = left && right && left !== right;

  return (
    <Modal
      open={open}
      title="Create a join table"
      description="A join table holds two foreign keys as its primary key — the standard way to model a many-to-many relationship."
      onClose={onClose}
      footer={
        <>
          <span className="modal__spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!valid}
            onClick={() => valid && onCreate(left, right)}
          >
            <LinkIcon size={14} /> Create join table
          </button>
        </>
      }
    >
      {tables.length < 2 ? (
        <p className="muted">
          Add at least two tables with primary keys before creating a join table.
        </p>
      ) : (
        <div className="join-form">
          <div className="field">
            <label className="field__label" htmlFor="join-left">
              Left table
            </label>
            <select
              id="join-left"
              className="select"
              value={left}
              onChange={(event) => setLeft(event.target.value)}
            >
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </div>
          <div className="join-form__arrow" aria-hidden="true">
            ↔
          </div>
          <div className="field">
            <label className="field__label" htmlFor="join-right">
              Right table
            </label>
            <select
              id="join-right"
              className="select"
              value={right}
              onChange={(event) => setRight(event.target.value)}
            >
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      <p className="muted small">
        Both keys become part of the composite primary key. The diagram shows the new table as
        “M:N”.
      </p>
    </Modal>
  );
}
