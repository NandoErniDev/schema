import type { Column, Schema, Table } from '../lib/types';
import { ON_DELETE_ACTIONS, TABLE_COLORS } from '../lib/types';
import { typeGroups } from '../lib/type-catalog';
import type { Issue } from '../lib/validate';
import {
  describeRelationship,
  relationshipLabel,
  relationshipsForTable,
  type Relationship,
} from '../lib/relationships';
import {
  ArrowRightIcon,
  CodeIcon,
  CopyIcon,
  KeyIcon,
  LinkIcon,
  PlusIcon,
  TrashIcon,
  WarningIcon,
  XIcon,
} from './Icons';

interface InspectorProps {
  schema: Schema;
  table: Table | null;
  column: Column | null;
  issues: Issue[];
  relationships: Relationship[];
  isOpen: boolean;
  onSelectTable: (tableId: string | null) => void;
  onSelectColumn: (columnId: string | null) => void;
  onRenameTable: (name: string) => void;
  onTableColor: (color: string) => void;
  onAddColumn: () => void;
  onDeleteTable: () => void;
  onDuplicateTable: () => void;
  onUpdateColumn: (patch: Partial<Column>, coalesceKey?: string) => void;
  onDeleteColumn: () => void;
  onRemoveRelationship: (relationshipId: string) => void;
  onOpenSql: () => void;
  onClose: () => void;
}

function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`switch-row${disabled ? ' is-disabled' : ''}`}>
      <span className="switch-row__text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <span className="switch">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switch__track" aria-hidden="true">
          <span className="switch__thumb" />
        </span>
      </span>
    </label>
  );
}

function IssueList({
  issues,
  onSelectTable,
  limit = 6,
}: {
  issues: Issue[];
  onSelectTable: (tableId: string | null) => void;
  limit?: number;
}) {
  if (issues.length === 0) {
    return <p className="muted small">No schema problems detected.</p>;
  }
  return (
    <ul className="issue-list">
      {issues.slice(0, limit).map((issue) => (
        <li key={issue.id} data-level={issue.level}>
          <WarningIcon size={12} />
          <button
            type="button"
            className="issue-list__text"
            onClick={() => issue.tableId && onSelectTable(issue.tableId)}
            disabled={!issue.tableId}
          >
            {issue.message}
          </button>
        </li>
      ))}
      {issues.length > limit && (
        <li className="issue-list__more">+{issues.length - limit} more check(s)</li>
      )}
    </ul>
  );
}

export function Inspector({
  schema,
  table,
  column,
  issues,
  relationships,
  isOpen,
  onSelectTable,
  onSelectColumn,
  onRenameTable,
  onTableColor,
  onAddColumn,
  onDeleteTable,
  onDuplicateTable,
  onUpdateColumn,
  onDeleteColumn,
  onRemoveRelationship,
  onOpenSql,
  onClose,
}: InspectorProps) {
  const tableIssues = table
    ? issues.filter((issue) => issue.tableId === table.id && !issue.columnId)
    : [];
  const columnIssues = column ? issues.filter((issue) => issue.columnId === column.id) : [];

  const totalColumns = schema.tables.reduce((sum, entry) => sum + entry.columns.length, 0);

  const fkTableId = column?.references?.tableId ?? '';
  const fkTable = schema.tables.find((entry) => entry.id === fkTableId);
  const fkColumns = fkTable?.columns ?? [];
  const tableRelationships = table
    ? relationshipsForTable(relationships, table.id).filter(
        (relationship) => relationship.fromTableId === table.id,
      )
    : [];

  return (
    <aside className={`inspector${isOpen ? ' is-open' : ''}`} aria-label="Properties">
      <div className="inspector__head">
        <h2>Properties</h2>
        <button
          type="button"
          className="btn btn--icon btn--ghost mobile-only"
          onClick={onClose}
          aria-label="Close properties"
        >
          <XIcon />
        </button>
      </div>

      <div className="inspector__body">
        {!table && (
          <>
            <section className="section">
              <h3 className="section__title">Diagram</h3>
              <div className="stat-grid">
                <div className="stat">
                  <span className="stat__value">{schema.tables.length}</span>
                  <span className="stat__label">tables</span>
                </div>
                <div className="stat">
                  <span className="stat__value">{totalColumns}</span>
                  <span className="stat__label">columns</span>
                </div>
                <div className="stat">
                  <span className="stat__value">{relationships.length}</span>
                  <span className="stat__label">relations</span>
                </div>
              </div>
            </section>

            <section className="section">
              <h3 className="section__title">Schema checks</h3>
              <IssueList issues={issues} onSelectTable={onSelectTable} />
              <button type="button" className="btn btn--soft btn--full mt-8" onClick={onOpenSql}>
                <CodeIcon size={14} /> Open SQL preview
              </button>
            </section>

            <section className="section">
              <h3 className="section__title">How it works</h3>
              <ul className="hint-list">
                <li>
                  Click a column to edit its type, keys and default value.
                </li>
                <li>
                  Drag from a column’s right dot onto another table’s left dot to create a foreign
                  key.
                </li>
                <li>
                  A join table with two foreign keys in its primary key is rendered as a
                  many-to-many relationship.
                </li>
              </ul>
            </section>

            <section className="section">
              <h3 className="section__title">Shortcuts</h3>
              <dl className="shortcuts">
                <div>
                  <dt>Undo</dt>
                  <dd>
                    <kbd>⌘</kbd>
                    <kbd>Z</kbd>
                  </dd>
                </div>
                <div>
                  <dt>Redo</dt>
                  <dd>
                    <kbd>⇧</kbd>
                    <kbd>⌘</kbd>
                    <kbd>Z</kbd>
                  </dd>
                </div>
                <div>
                  <dt>Preview SQL</dt>
                  <dd>
                    <kbd>⌘</kbd>
                    <kbd>↵</kbd>
                  </dd>
                </div>
                <div>
                  <dt>Save project</dt>
                  <dd>
                    <kbd>⌘</kbd>
                    <kbd>S</kbd>
                  </dd>
                </div>
              </dl>
            </section>
          </>
        )}

        {table && (
          <>
            <div className="breadcrumb">
              <button type="button" onClick={() => onSelectColumn(null)}>
                {table.name}
              </button>
              {column && (
                <>
                  <span>/</span>
                  <span>{column.name || 'column'}</span>
                </>
              )}
            </div>

            {!column && (
              <>
                <section className="section">
                  <h3 className="section__title">Table</h3>
                  <div className="field">
                    <label className="field__label" htmlFor="table-name">
                      Name
                    </label>
                    <input
                      id="table-name"
                      className="input"
                      value={table.name}
                      spellCheck={false}
                      onChange={(event) => onRenameTable(event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <span className="field__label">Accent</span>
                    <div className="swatches">
                      {TABLE_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch${table.color === color ? ' is-active' : ''}`}
                          style={{ background: color }}
                          onClick={() => onTableColor(color)}
                          aria-label={`Use colour ${color}`}
                        />
                      ))}
                    </div>
                  </div>
                </section>

                <section className="section">
                  <div className="section__head">
                    <h3 className="section__title">Columns</h3>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={onAddColumn}>
                      <PlusIcon size={12} /> Add
                    </button>
                  </div>
                  <ul className="column-list">
                    {table.columns.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          className="column-item"
                          onClick={() => onSelectColumn(entry.id)}
                        >
                          <span className="column-item__icon">
                            {entry.primaryKey ? (
                              <KeyIcon size={11} />
                            ) : entry.references ? (
                              <LinkIcon size={11} />
                            ) : (
                              <span className="column-item__bar" />
                            )}
                          </span>
                          <span className="column-item__name">{entry.name || 'unnamed'}</span>
                          <span className="column-item__type">{entry.type}</span>
                        </button>
                      </li>
                    ))}
                    {table.columns.length === 0 && (
                      <li className="muted small">This table has no columns yet.</li>
                    )}
                  </ul>
                </section>

                {tableIssues.length > 0 && (
                  <section className="section">
                    <h3 className="section__title">Checks</h3>
                    <IssueList issues={tableIssues} onSelectTable={onSelectTable} limit={4} />
                  </section>
                )}

                <section className="section">
                  <h3 className="section__title">
                    Relationships <span className="section__count">{tableRelationships.length}</span>
                  </h3>
                  {tableRelationships.length === 0 && (
                    <p className="muted small">
                      No outgoing keys. Drag from a column dot to another table to connect them.
                    </p>
                  )}
                  <ul className="relationship-list">
                    {tableRelationships.map((relationship) => (
                      <li key={relationship.id}>
                        <button
                          type="button"
                          className="relationship-item"
                          onClick={() => onSelectColumn(relationship.fromColumnId)}
                        >
                          <span className="relationship-item__label">
                            {relationshipLabel(relationship.cardinality)}
                          </span>
                          <span className="relationship-item__text">
                            {describeRelationship(relationship, schema.tables)}
                          </span>
                          <ArrowRightIcon size={12} />
                        </button>
                        <button
                          type="button"
                          className="relationship-item__remove"
                          onClick={() => onRemoveRelationship(relationship.id)}
                          aria-label="Remove relationship"
                          title="Remove relationship"
                        >
                          <TrashIcon size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="section section--actions">
                  <button type="button" className="btn btn--full" onClick={onDuplicateTable}>
                    <CopyIcon size={13} /> Duplicate table
                  </button>
                  <button type="button" className="btn btn--danger btn--full" onClick={onDeleteTable}>
                    <TrashIcon size={13} /> Delete table
                  </button>
                </section>
              </>
            )}

            {column && (
              <>
                <section className="section">
                  <div className="section__head">
                    <h3 className="section__title">Column</h3>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => onSelectColumn(null)}
                    >
                      Back
                    </button>
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="column-name">
                      Name
                    </label>
                    <input
                      id="column-name"
                      className="input"
                      value={column.name}
                      spellCheck={false}
                      onChange={(event) =>
                        onUpdateColumn({ name: event.target.value }, 'column-name')
                      }
                    />
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="column-type">
                      Data type
                    </label>
                    <input
                      id="column-type"
                      className="input input--mono"
                      value={column.type}
                      list="column-types"
                      spellCheck={false}
                      onChange={(event) =>
                        onUpdateColumn({ type: event.target.value }, 'column-type')
                      }
                    />
                    <datalist id="column-types">
                      {typeGroups(schema.dialect).flatMap((group) =>
                        group.types.map((type) => <option key={type} value={type} />),
                      )}
                    </datalist>
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="column-default">
                      Default value
                    </label>
                    <input
                      id="column-default"
                      className="input input--mono"
                      value={column.default}
                      placeholder="none"
                      spellCheck={false}
                      onChange={(event) =>
                        onUpdateColumn({ default: event.target.value }, 'column-default')
                      }
                    />
                    <span className="field__hint">
                      Plain text becomes a quoted string. Use <code>now()</code>, <code>0</code> or{' '}
                      <code>true</code> for expressions.
                    </span>
                  </div>
                </section>

                <section className="section">
                  <h3 className="section__title">Constraints</h3>
                  <Switch
                    label="Primary key"
                    hint="Unique and never null"
                    checked={column.primaryKey}
                    onChange={(checked) =>
                      onUpdateColumn({
                        primaryKey: checked,
                        ...(checked ? { nullable: false } : {}),
                      })
                    }
                  />
                  <Switch
                    label="Unique"
                    checked={column.unique}
                    onChange={(checked) => onUpdateColumn({ unique: checked })}
                  />
                  <Switch
                    label="Not null"
                    hint={column.nullable ? 'NULL allowed' : 'Value required'}
                    checked={!column.nullable}
                    onChange={(checked) => onUpdateColumn({ nullable: !checked })}
                  />
                  <Switch
                    label="Auto increment"
                    hint={schema.dialect === 'postgres' ? 'Serial / identity' : 'AUTO_INCREMENT'}
                    checked={column.autoIncrement}
                    onChange={(checked) => onUpdateColumn({ autoIncrement: checked })}
                  />
                </section>

                <section className="section">
                  <h3 className="section__title">Foreign key</h3>
                  <div className="field">
                    <label className="field__label" htmlFor="fk-table">
                      References table
                    </label>
                    <select
                      id="fk-table"
                      className="select"
                      value={fkTableId}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (!value) {
                          onUpdateColumn({ references: null });
                          return;
                        }
                        const target = schema.tables.find((entry) => entry.id === value);
                        const preferred =
                          target?.columns.find((entry) => entry.primaryKey) ??
                          target?.columns.find((entry) => entry.unique) ??
                          target?.columns[0];
                        onUpdateColumn({
                          references: preferred
                            ? { tableId: target!.id, columnId: preferred.id }
                            : null,
                        });
                      }}
                    >
                      <option value="">None</option>
                      {schema.tables.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="fk-column">
                      References column
                    </label>
                    <select
                      id="fk-column"
                      className="select"
                      value={column.references?.columnId ?? ''}
                      disabled={!fkTable}
                      onChange={(event) => {
                        if (!fkTable) return;
                        const value = event.target.value;
                        onUpdateColumn({
                          references: value
                            ? { tableId: fkTable.id, columnId: value }
                            : null,
                        });
                      }}
                    >
                      <option value="">{fkTable ? 'Choose a column' : 'No table selected'}</option>
                      {fkColumns.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name} · {entry.type}
                          {entry.primaryKey ? ' (PK)' : entry.unique ? ' (UQ)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field__label" htmlFor="fk-delete">
                      On delete
                    </label>
                    <select
                      id="fk-delete"
                      className="select"
                      value={column.onDelete}
                      disabled={!column.references}
                      onChange={(event) =>
                        onUpdateColumn({
                          onDelete: event.target.value as Column['onDelete'],
                        })
                      }
                    >
                      {ON_DELETE_ACTIONS.map((action) => (
                        <option key={action} value={action}>
                          {action.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  {column.references && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => onUpdateColumn({ references: null })}
                    >
                      <XIcon size={12} /> Remove relationship
                    </button>
                  )}
                </section>

                {columnIssues.length > 0 && (
                  <section className="section">
                    <h3 className="section__title">Checks</h3>
                    <IssueList issues={columnIssues} onSelectTable={onSelectTable} limit={4} />
                  </section>
                )}

                <section className="section section--actions">
                  <button
                    type="button"
                    className="btn btn--danger btn--full"
                    onClick={onDeleteColumn}
                  >
                    <TrashIcon size={13} /> Delete column
                  </button>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
