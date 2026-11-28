import { useMemo, useState } from 'react';
import type { Issue } from '../lib/validate';
import type { SavedProject, Schema } from '../lib/types';
import {
  DatabaseIcon,
  FolderIcon,
  LinkIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from './Icons';

interface SidebarProps {
  schema: Schema;
  projects: SavedProject[];
  activeProjectId: string;
  selectedTableId: string | null;
  issues: Issue[];
  dirty: boolean;
  storageKb: number;
  isOpen: boolean;
  onSelectTable: (tableId: string) => void;
  onCreateTable: () => void;
  onOpenJoin: () => void;
  onLoadProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNewProject: () => void;
  onSave: () => void;
  onClose: () => void;
}

function relativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return 'unknown';
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function Sidebar({
  schema,
  projects,
  activeProjectId,
  selectedTableId,
  issues,
  dirty,
  storageKb,
  isOpen,
  onSelectTable,
  onCreateTable,
  onOpenJoin,
  onLoadProject,
  onDeleteProject,
  onNewProject,
  onSave,
  onClose,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();

  const tables = useMemo(
    () =>
      schema.tables.filter((table) =>
        normalized ? table.name.toLowerCase().includes(normalized) : true,
      ),
    [schema.tables, normalized],
  );

  const orderedProjects = useMemo(
    () => [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [projects],
  );

  const errorsFor = (tableId: string) =>
    issues.filter((issue) => issue.tableId === tableId && issue.level === 'error').length;

  return (
    <aside className={`sidebar${isOpen ? ' is-open' : ''}`} aria-label="Tables and projects">
      <div className="sidebar__top">
        <div className="sidebar__head">
          <h2>
            Tables <span className="sidebar__count">{schema.tables.length}</span>
          </h2>
          <div className="sidebar__head-actions">
            <button
              type="button"
              className="btn btn--icon btn--ghost"
              onClick={onCreateTable}
              title="New table"
              aria-label="New table"
            >
              <PlusIcon />
            </button>
            <button
              type="button"
              className="btn btn--icon btn--ghost mobile-only"
              onClick={onClose}
              aria-label="Close tables"
            >
              <XIcon />
            </button>
          </div>
        </div>

        <label className="search">
          <SearchIcon size={14} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tables"
            aria-label="Search tables"
            spellCheck={false}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <XIcon size={12} />
            </button>
          )}
        </label>

        <ul className="table-list">
          {tables.map((table) => {
            const errorCount = errorsFor(table.id);
            return (
              <li key={table.id}>
                <button
                  type="button"
                  className={`table-item${table.id === selectedTableId ? ' is-active' : ''}`}
                  onClick={() => onSelectTable(table.id)}
                >
                  <span
                    className="table-item__dot"
                    style={{ background: table.color }}
                    aria-hidden="true"
                  />
                  <span className="table-item__name">{table.name || 'unnamed'}</span>
                  {errorCount > 0 && (
                    <span className="table-item__error" title={`${errorCount} error(s)`}>
                      {errorCount}
                    </span>
                  )}
                  <span className="table-item__meta">{table.columns.length}</span>
                </button>
              </li>
            );
          })}
          {tables.length === 0 && (
            <li className="table-list__empty">
              {schema.tables.length === 0 ? 'No tables yet.' : 'No table matches your search.'}
            </li>
          )}
        </ul>

        <div className="sidebar__actions">
          <button type="button" className="btn btn--soft" onClick={onCreateTable}>
            <PlusIcon size={14} /> New table
          </button>
          <button
            type="button"
            className="btn"
            onClick={onOpenJoin}
            title="Create a join table for a many-to-many relationship"
          >
            <LinkIcon size={14} /> Join table
          </button>
        </div>
      </div>

      <div className="sidebar__scroll">
        <div className="sidebar__head sidebar__head--projects">
          <h2>
            <FolderIcon size={13} /> Projects
          </h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onNewProject}>
            New
          </button>
        </div>
        <ul className="project-list">
          {orderedProjects.map((project) => {
            const active = project.id === activeProjectId;
            return (
              <li key={project.id} className={active ? 'is-active' : ''}>
                <button
                  type="button"
                  className="project-item"
                  onClick={() => onLoadProject(project.id)}
                >
                  <span className="project-item__name">
                    {project.name || 'Untitled'}
                    {active && dirty && <span className="project-item__dot" />}
                  </span>
                  <span className="project-item__meta">
                    {active ? 'Open' : relativeTime(project.updatedAt)}
                  </span>
                </button>
                <button
                  type="button"
                  className="project-item__delete"
                  onClick={() => onDeleteProject(project.id)}
                  aria-label={`Delete ${project.name}`}
                  title="Delete project"
                >
                  <TrashIcon size={13} />
                </button>
              </li>
            );
          })}
          {orderedProjects.length === 0 && (
            <li className="project-list__empty">Projects you save appear here.</li>
          )}
        </ul>

        <button type="button" className="btn btn--soft btn--full" onClick={onSave}>
          <DatabaseIcon size={14} /> Save project
        </button>

        <p className="sidebar__note">
          Everything is stored in this browser ({storageKb} KB). Export a JSON file to keep or move
          a project.
        </p>
      </div>
    </aside>
  );
}
