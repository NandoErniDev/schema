import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import type { Table } from '../lib/types';
import { KeyIcon, LinkIcon, PlusIcon, WarningIcon } from './Icons';

export interface TableNodeData extends Record<string, unknown> {
  table: Table;
  selectedColumnId: string | null;
  issueCount: number;
  isJunction: boolean;
  onSelectColumn: (columnId: string) => void;
  onAddColumn: () => void;
}

export type TableNodeType = Node<TableNodeData, 'table'>;

function TableNodeComponent({ data, selected }: NodeProps<TableNodeType>) {
  const { table, selectedColumnId, issueCount, isJunction } = data;

  return (
    <div
      className="table-node"
      data-selected={selected ? 'true' : 'false'}
      style={{ ['--table-accent' as string]: table.color }}
    >
      <div className="table-node__header">
        <span className="table-node__dot" aria-hidden="true" />
        <span className="table-node__name" title={table.name}>
          {table.name}
        </span>
        {isJunction && (
          <span className="table-node__badge" title="Join table — many-to-many">
            M:N
          </span>
        )}
        {issueCount > 0 && (
          <span className="table-node__issue" title={`${issueCount} schema check(s)`}>
            <WarningIcon size={11} />
          </span>
        )}
        <span className="table-node__count">{table.columns.length}</span>
        <button
          type="button"
          className="table-node__add nodrag"
          title="Add column"
          aria-label={`Add column to ${table.name}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            data.onAddColumn();
          }}
        >
          <PlusIcon size={13} />
        </button>
      </div>

      <div className="table-node__body">
        {table.columns.length === 0 && (
          <div className="table-node__empty">No columns — add one to start</div>
        )}
        {table.columns.map((column) => (
          <div
            key={column.id}
            className="col-row nodrag"
            data-selected={column.id === selectedColumnId ? 'true' : 'false'}
            role="button"
            tabIndex={0}
            onClick={(event) => {
              event.stopPropagation();
              data.onSelectColumn(column.id);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                data.onSelectColumn(column.id);
              }
            }}
          >
            <span
              className="col-handle-wrap col-handle-wrap--left"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Handle
                type="target"
                position={Position.Left}
                id={`t-${column.id}`}
                className="col-handle"
              />
            </span>
            <span
              className="col-row__icon"
              title={
                column.primaryKey
                  ? 'Primary key'
                  : column.references
                    ? 'Foreign key'
                    : column.unique
                      ? 'Unique'
                      : undefined
              }
            >
              {column.primaryKey ? (
                <KeyIcon size={11} />
              ) : column.references ? (
                <LinkIcon size={11} />
              ) : column.unique ? (
                <span className="col-row__unique">U</span>
              ) : null}
            </span>
            <span className="col-row__name">{column.name || 'unnamed'}</span>
            <span className="col-row__type">{column.type || '—'}</span>
            {!column.nullable && (
              <span className="col-row__required" title="NOT NULL" aria-label="NOT NULL" />
            )}
            <span
              className="col-handle-wrap col-handle-wrap--right"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Handle
                type="source"
                position={Position.Right}
                id={`s-${column.id}`}
                className="col-handle"
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const TableNode = memo(TableNodeComponent);
