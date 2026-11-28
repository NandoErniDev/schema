import { useEffect, useMemo, useState } from 'react';
import { copyText, downloadText } from '../lib/clipboard';
import { highlightSQL } from '../lib/highlight';
import { generateSQL, sqlFileName } from '../lib/sql';
import { DIALECTS, type Dialect, type Schema } from '../lib/types';
import { validateSchema } from '../lib/validate';
import type { ToastTone } from './Toasts';
import {
  CheckIcon,
  CodeIcon,
  CopyIcon,
  DownloadIcon,
  WarningIcon,
  XIcon,
} from './Icons';

interface SqlPanelProps {
  open: boolean;
  schema: Schema;
  onClose: () => void;
  onDialectChange: (dialect: Dialect) => void;
  onFocusIssue: (tableId: string, columnId?: string) => void;
  notify: (message: string, tone?: ToastTone) => void;
}

export function SqlPanel({
  open,
  schema,
  onClose,
  onDialectChange,
  onFocusIssue,
  notify,
}: SqlPanelProps) {
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => generateSQL(schema), [schema]);
  const issues = useMemo(() => validateSchema(schema), [schema]);
  const tokens = useMemo(() => highlightSQL(result.sql), [result.sql]);
  const errors = issues.filter((issue) => issue.level === 'error');

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!open) return null;

  const fileName = sqlFileName(schema);

  const handleCopy = async () => {
    const ok = await copyText(result.sql);
    if (ok) {
      setCopied(true);
      notify('SQL copied to clipboard', 'success');
    } else {
      notify('Copying is blocked in this browser.', 'error');
    }
  };

  return (
    <div className="drawer-backdrop" onMouseDown={onClose} role="presentation">
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="SQL preview"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="drawer__head">
          <div className="drawer__title">
            <span className="drawer__icon">
              <CodeIcon size={16} />
            </span>
            <div>
              <h2>SQL preview</h2>
              <p>
                {schema.tables.length} table{schema.tables.length === 1 ? '' : 's'} ·{' '}
                {schema.dialect === 'postgres' ? 'PostgreSQL' : 'MySQL'}
              </p>
            </div>
          </div>
          <div className="drawer__actions">
            <div className="segmented" role="group" aria-label="SQL dialect">
              {DIALECTS.map((dialect) => (
                <button
                  key={dialect.id}
                  type="button"
                  className={schema.dialect === dialect.id ? 'is-active' : ''}
                  onClick={() => onDialectChange(dialect.id)}
                >
                  {dialect.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn" onClick={handleCopy}>
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                downloadText(result.sql, fileName, 'application/sql');
                notify(`Downloaded ${fileName}`, 'success');
              }}
            >
              <DownloadIcon size={14} /> Download
            </button>
            <button
              type="button"
              className="btn btn--icon btn--ghost"
              onClick={onClose}
              aria-label="Close SQL preview"
            >
              <XIcon />
            </button>
          </div>
        </header>

        <div className="drawer__status">
          {errors.length === 0 && result.warnings.length === 0 ? (
            <span className="status-ok">
              <CheckIcon size={13} /> Schema is valid — nothing to fix
            </span>
          ) : (
            <span className="status-bad">
              <WarningIcon size={13} />
              {errors.length} error{errors.length === 1 ? '' : 's'}, {result.warnings.length}{' '}
              generator warning{result.warnings.length === 1 ? '' : 's'}
            </span>
          )}
          {(errors.length > 0 || result.warnings.length > 0) && (
            <ul className="drawer__issues">
              {issues.slice(0, 5).map((issue) => (
                <li key={issue.id} data-level={issue.level}>
                  <button
                    type="button"
                    onClick={() => issue.tableId && onFocusIssue(issue.tableId, issue.columnId)}
                    disabled={!issue.tableId}
                  >
                    {issue.message}
                  </button>
                </li>
              ))}
              {result.warnings.slice(0, 3).map((warning) => (
                <li key={warning} data-level="warning">
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <pre className="sql-code" tabIndex={0} aria-label="Generated SQL">
          <code>
            {tokens.map((token, index) => (
              <span key={index} className={`tok tok-${token.kind}`}>
                {token.text}
              </span>
            ))}
          </code>
        </pre>

        <footer className="drawer__foot">
          <span className="mono">{fileName}</span>
          <span>
            {result.sql.split(';').filter((part) => part.trim()).length} statements ·{' '}
            {result.sql.split('\n').length} lines
          </span>
        </footer>
      </aside>
    </div>
  );
}
