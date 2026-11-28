import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeChange,
  type NodeTypes,
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImportDialog } from './components/ImportDialog';
import { Inspector } from './components/Inspector';
import { JoinDialog } from './components/JoinDialog';
import { Sidebar } from './components/Sidebar';
import { SqlPanel } from './components/SqlPanel';
import { TableNode, type TableNodeData, type TableNodeType } from './components/TableNode';
import { Toasts, type ToastMessage, type ToastTone } from './components/Toasts';
import {
  ChevronDownIcon,
  CodeIcon,
  DatabaseIcon,
  DownloadIcon,
  MoonIcon,
  PlusIcon,
  RedoIcon,
  SaveIcon,
  SlidersIcon,
  SparkleIcon,
  SunIcon,
  TableIcon,
  UndoIcon,
  UploadIcon,
} from './components/Icons';
import { useSchemaHistory } from './hooks/useSchemaHistory';
import { downloadText } from './lib/clipboard';
import { diagramFileName, exportDiagram } from './lib/export-image';
import { uid } from './lib/ids';
import { parseProjectFile, serializeProject } from './lib/project-io';
import {
  getManyToMany,
  getRelationships,
  relationshipLabel,
} from './lib/relationships';
import { createSampleSchema } from './lib/sample';
import {
  addColumn as addColumnToTables,
  createColumn,
  createJoinTable,
  createTable,
  duplicateTable,
  nextPosition,
  removeColumn as removeColumnFromTables,
  removeTable,
  renameTable,
  setReference,
  uniqueColumnName,
  uniqueName,
  updateColumn as updateColumnInTable,
} from './lib/schema-ops';
import { generateSQL, sqlFileName } from './lib/sql';
import { typeFamily } from './lib/type-catalog';
import {
  DIALECTS,
  type Column,
  type Dialect,
  type SavedProject,
  type Schema,
} from './lib/types';
import { validateSchema } from './lib/validate';
import {
  loadDraft,
  loadProjects,
  loadTheme,
  persistDraft,
  persistProjects,
  persistTheme,
  storageSizeBytes,
  type Theme,
} from './lib/storage';

const nodeTypes: NodeTypes = { table: TableNode };

interface Bootstrap {
  schema: Schema;
  projects: SavedProject[];
  projectId: string;
  signature: string;
}

function emptySchema(dialect: Dialect = 'postgres'): Schema {
  return { name: 'Untitled schema', dialect, tables: [] };
}

function bootstrap(): Bootstrap {
  const draft = loadDraft();
  const projects = loadProjects();

  if (draft && Array.isArray(draft.schema?.tables)) {
    const saved = projects.find((project) => project.id === draft.projectId);
    return {
      schema: draft.schema,
      projects,
      projectId: draft.projectId || uid('prj'),
      signature: saved ? JSON.stringify(saved.schema) : '',
    };
  }

  if (projects.length > 0) {
    const project = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]!;
    return {
      schema: project.schema,
      projects,
      projectId: project.id,
      signature: JSON.stringify(project.schema),
    };
  }

  const schema = createSampleSchema();
  const timestamp = new Date().toISOString();
  const project: SavedProject = {
    id: uid('prj'),
    name: schema.name,
    schema,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const seeded = [project];
  persistProjects(seeded);
  return { schema, projects: seeded, projectId: project.id, signature: JSON.stringify(schema) };
}

function projectSlug(schema: Schema): string {
  return (
    (schema.name || 'schema')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'schema'
  );
}

function Workspace() {
  const [boot] = useState<Bootstrap>(bootstrap);
  const { schema, update, undo, redo, pushHistory, reset, canUndo, canRedo } = useSchemaHistory(
    boot.schema,
  );

  const schemaRef = useRef(schema);
  schemaRef.current = schema;

  const [projects, setProjects] = useState<SavedProject[]>(boot.projects);
  const [projectId, setProjectId] = useState(boot.projectId);
  const [savedSignature, setSavedSignature] = useState(boot.signature);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedColumnId, setSelectedColumnId] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const [sqlOpen, setSqlOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'tables' | 'properties' | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastId = useRef(0);

  const { getNode, setCenter, fitView } = useReactFlow();

  const [nodes, setNodes] = useState<TableNodeType[]>(() =>
    boot.schema.tables.map((table) => ({
      id: table.id,
      type: 'table',
      position: table.position,
      data: {
        table,
        selectedColumnId: null,
        issueCount: 0,
        isJunction: false,
        onSelectColumn: () => undefined,
        onAddColumn: () => undefined,
      },
    })),
  );

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3400);
  }, []);

  const issues = useMemo(() => validateSchema(schema), [schema]);
  const relationships = useMemo(() => getRelationships(schema), [schema]);
  const manyToMany = useMemo(() => getManyToMany(schema), [schema]);

  const junctionIds = useMemo(
    () => new Set(manyToMany.map((entry) => entry.tableId)),
    [manyToMany],
  );
  const junctionKey = useMemo(
    () => manyToMany.map((entry) => entry.tableId).sort().join(','),
    [manyToMany],
  );

  const selectedTable = schema.tables.find((table) => table.id === selectedTableId) ?? null;
  const selectedColumn = selectedTable?.columns.find((column) => column.id === selectedColumnId) ?? null;

  const signature = useMemo(() => JSON.stringify(schema), [schema]);
  const dirty = signature !== savedSignature;

  useEffect(() => {
    persistTheme(theme);
  }, [theme]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      persistDraft({ projectId, schema, updatedAt: new Date().toISOString() });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [schema, projectId]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const focusTable = useCallback(
    (tableId: string) => {
      const node = getNode(tableId);
      if (!node) return;
      const width = node.measured?.width ?? 264;
      const height = node.measured?.height ?? 220;
      void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
        zoom: 1,
        duration: 500,
      });
    },
    [getNode, setCenter],
  );

  const selectColumn = useCallback((tableId: string, columnId: string) => {
    setSelectedTableId(tableId);
    setSelectedColumnId(columnId);
    setMobilePanel('properties');
  }, []);

  const addColumnToTable = useCallback(
    (tableId: string) => {
      const current = schemaRef.current;
      const table = current.tables.find((entry) => entry.id === tableId);
      if (!table) return;
      const column = createColumn(
        uniqueColumnName('new_column', table.columns),
        current.dialect,
      );
      update({
        ...current,
        tables: addColumnToTables(current.tables, tableId, column),
      });
      setSelectedTableId(tableId);
      setSelectedColumnId(column.id);
      notify('Column added');
    },
    [update, notify],
  );

  useEffect(() => {
    setNodes((previous) =>
      schema.tables.map((table) => {
        const previousNode = previous.find((node) => node.id === table.id);
        const issueCount = issues.filter((issue) => issue.tableId === table.id).length;
        const data: TableNodeData = {
          table,
          selectedColumnId: table.id === selectedTableId ? selectedColumnId : null,
          issueCount,
          isJunction: junctionIds.has(table.id),
          onSelectColumn: (columnId) => selectColumn(table.id, columnId),
          onAddColumn: () => addColumnToTable(table.id),
        };
        return {
          id: table.id,
          type: 'table',
          position: table.position,
          selected: table.id === selectedTableId,
          data,
          ...(previousNode?.measured ? { measured: previousNode.measured } : {}),
        };
      }),
    );
  }, [
    schema.tables,
    selectedTableId,
    selectedColumnId,
    issues,
    junctionIds,
    junctionKey,
    selectColumn,
    addColumnToTable,
  ]);

  const edgeColor = theme === 'dark' ? '#5f7188' : '#9aa6b8';

  const edges = useMemo<Edge[]>(() => {
    const manyToManyColumns = new Set(
      manyToMany.flatMap((entry) => [entry.leftColumnId, entry.rightColumnId]),
    );
    return relationships.map((relationship) => {
      const isMany = manyToManyColumns.has(relationship.fromColumnId);
      return {
        id: relationship.id,
        source: relationship.fromTableId,
        target: relationship.toTableId,
        sourceHandle: `s-${relationship.fromColumnId}`,
        targetHandle: `t-${relationship.toColumnId}`,
        type: 'default',
        label: isMany ? 'M:N' : relationshipLabel(relationship.cardinality),
        labelShowBg: true,
        labelBgPadding: [5, 2] as [number, number],
        labelBgBorderRadius: 4,
        labelBgStyle: { fill: 'var(--canvas)', fillOpacity: 0.94 },
        labelStyle: {
          fill: 'var(--text-muted)',
          fontSize: 9.5,
          fontWeight: 600,
          fontFamily: 'var(--font-sans)',
        },
        style: {
          stroke: edgeColor,
          strokeWidth: relationship.cardinality === 'one-to-one' ? 1.3 : 1.6,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: edgeColor,
          width: 15,
          height: 15,
        },
        interactionWidth: 20,
      };
    });
  }, [relationships, manyToMany, edgeColor]);

  const handleSave = useCallback(() => {
    const timestamp = new Date().toISOString();
    const existing = projects.find((project) => project.id === projectId);
    const project: SavedProject = existing
      ? { ...existing, name: schema.name, schema, updatedAt: timestamp }
      : {
          id: projectId,
          name: schema.name,
          schema,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
    const next = existing
      ? projects.map((entry) => (entry.id === projectId ? project : entry))
      : [project, ...projects];

    if (!persistProjects(next)) {
      notify('Could not save — browser storage is full or unavailable.', 'error');
      return;
    }
    setProjects(next);
    setSavedSignature(JSON.stringify(schema));
    notify('Project saved locally', 'success');
  }, [projects, projectId, schema, notify]);

  const handleCreateTable = useCallback(() => {
    const current = schemaRef.current;
    const table = createTable(
      uniqueName('new_table', current.tables.map((entry) => entry.name)),
      current.dialect,
      nextPosition(current.tables),
    );
    update({ ...current, tables: [...current.tables, table] });
    setSelectedTableId(table.id);
    setSelectedColumnId(null);
    setMobilePanel('properties');
    notify('Table created');
    window.setTimeout(() => focusTable(table.id), 90);
  }, [update, notify, focusTable]);

  const handleSelectTable = useCallback(
    (tableId: string) => {
      setSelectedTableId(tableId);
      setSelectedColumnId(null);
      setMobilePanel(null);
      focusTable(tableId);
    },
    [focusTable],
  );

  const handleRenameTable = useCallback(
    (name: string) => {
      const current = schemaRef.current;
      if (!selectedTableId) return;
      update(
        { ...current, tables: renameTable(current.tables, selectedTableId, name) },
        { coalesce: `table-name-${selectedTableId}` },
      );
    },
    [selectedTableId, update],
  );

  const handleTableColor = useCallback(
    (color: string) => {
      const current = schemaRef.current;
      if (!selectedTableId) return;
      update({
        ...current,
        tables: current.tables.map((table) =>
          table.id === selectedTableId ? { ...table, color } : table,
        ),
      });
    },
    [selectedTableId, update],
  );

  const handleUpdateColumn = useCallback(
    (patch: Partial<Column>, coalesceKey?: string) => {
      const current = schemaRef.current;
      if (!selectedTableId || !selectedColumnId) return;
      update(
        {
          ...current,
          tables: updateColumnInTable(current.tables, selectedTableId, selectedColumnId, patch),
        },
        { coalesce: coalesceKey ? `${coalesceKey}-${selectedColumnId}` : undefined },
      );
    },
    [selectedTableId, selectedColumnId, update],
  );

  const handleDeleteColumn = useCallback(() => {
    const current = schemaRef.current;
    if (!selectedTableId || !selectedColumnId) return;
    update({
      ...current,
      tables: removeColumnFromTables(current.tables, selectedTableId, selectedColumnId),
    });
    setSelectedColumnId(null);
    notify('Column deleted — undo to restore');
  }, [selectedTableId, selectedColumnId, update, notify]);

  const handleDeleteTable = useCallback(() => {
    const current = schemaRef.current;
    if (!selectedTableId) return;
    update({ ...current, tables: removeTable(current.tables, selectedTableId) });
    setSelectedTableId(null);
    setSelectedColumnId(null);
    notify('Table deleted — undo to restore');
  }, [selectedTableId, update, notify]);

  const handleDuplicateTable = useCallback(() => {
    const current = schemaRef.current;
    if (!selectedTableId) return;
    const result = duplicateTable(current.tables, selectedTableId);
    if (!result.newId) return;
    update({ ...current, tables: result.tables });
    setSelectedTableId(result.newId);
    setSelectedColumnId(null);
    notify('Table duplicated');
    window.setTimeout(() => focusTable(result.newId), 90);
  }, [selectedTableId, update, notify, focusTable]);

  const handleRemoveRelationship = useCallback(
    (relationshipId: string) => {
      const [tableId, columnId] = relationshipId.split(':');
      if (!tableId || !columnId) return;
      const current = schemaRef.current;
      update({ ...current, tables: setReference(current.tables, tableId, columnId, null) });
      notify('Relationship removed');
    },
    [update, notify],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      const current = schemaRef.current;
      const sourceHandle = connection.sourceHandle ?? '';
      const targetHandle = connection.targetHandle ?? '';
      if (!sourceHandle.startsWith('s-') || !targetHandle.startsWith('t-')) return;
      const sourceTable = current.tables.find((table) => table.id === connection.source);
      const targetTable = current.tables.find((table) => table.id === connection.target);
      const fromColumn = sourceTable?.columns.find(
        (column) => column.id === sourceHandle.slice(2),
      );
      const toColumn = targetTable?.columns.find((column) => column.id === targetHandle.slice(2));
      if (!sourceTable || !targetTable || !fromColumn || !toColumn) return;
      if (sourceTable.id === targetTable.id && fromColumn.id === toColumn.id) return;

      update({
        ...current,
        tables: setReference(current.tables, sourceTable.id, fromColumn.id, {
          tableId: targetTable.id,
          columnId: toColumn.id,
        }),
      });
      setSelectedTableId(sourceTable.id);
      setSelectedColumnId(fromColumn.id);
      setMobilePanel('properties');

      if (!toColumn.primaryKey && !toColumn.unique) {
        notify(
          `“${targetTable.name}.${toColumn.name}” is not a primary key or unique — most databases reject that foreign key.`,
          'warning',
        );
      } else if (typeFamily(fromColumn.type) !== typeFamily(toColumn.type)) {
        notify(
          `Type mismatch: ${fromColumn.type} references ${toColumn.type}.`,
          'warning',
        );
      } else {
        notify('Relationship created', 'success');
      }
    },
    [update, notify],
  );

  const handleDialectChange = useCallback(
    (dialect: Dialect) => {
      const current = schemaRef.current;
      if (current.dialect === dialect) return;
      update({ ...current, dialect });
      notify(
        `Generating ${dialect === 'postgres' ? 'PostgreSQL' : 'MySQL'} SQL — review column types if you switched engines.`,
      );
    },
    [update, notify],
  );

  const handleRenameProject = useCallback(
    (name: string) => {
      update({ ...schemaRef.current, name }, { coalesce: 'project-name' });
    },
    [update],
  );

  const handleNewProject = useCallback(() => {
    if (dirty && !window.confirm('Discard unsaved changes and start a new project?')) return;
    reset(emptySchema(schemaRef.current.dialect));
    setProjectId(uid('prj'));
    setSavedSignature('');
    setSelectedTableId(null);
    setSelectedColumnId(null);
    setMobilePanel(null);
    notify('New project started');
  }, [dirty, reset, notify]);

  const handleLoadProject = useCallback(
    (id: string) => {
      const project = projects.find((entry) => entry.id === id);
      if (!project) return;
      if (id === projectId && !dirty) {
        setMobilePanel(null);
        return;
      }
      if (
        dirty &&
        !window.confirm('This project has unsaved changes. Load another project and discard them?')
      ) {
        return;
      }
      reset(project.schema);
      setProjectId(project.id);
      setSavedSignature(JSON.stringify(project.schema));
      setSelectedTableId(null);
      setSelectedColumnId(null);
      setMobilePanel(null);
      notify(`Opened “${project.name}”`);
      window.setTimeout(() => fitView({ padding: 0.2, duration: 400, maxZoom: 1 }), 80);
    },
    [projects, projectId, dirty, reset, notify, fitView],
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      const project = projects.find((entry) => entry.id === id);
      if (!project) return;
      if (!window.confirm(`Delete “${project.name}” from this browser?`)) return;
      const next = projects.filter((entry) => entry.id !== id);
      persistProjects(next);
      setProjects(next);
      if (id === projectId) {
        reset(emptySchema(schemaRef.current.dialect));
        setProjectId(uid('prj'));
        setSavedSignature('');
        setSelectedTableId(null);
        setSelectedColumnId(null);
      }
      notify('Project deleted');
    },
    [projects, projectId, reset, notify],
  );

  const handleLoadSample = useCallback(() => {
    const current = schemaRef.current;
    update({ ...createSampleSchema(), name: current.name });
    setSelectedTableId(null);
    setSelectedColumnId(null);
    notify('Sample schema loaded', 'success');
    window.setTimeout(() => fitView({ padding: 0.2, duration: 500, maxZoom: 1 }), 90);
  }, [update, notify, fitView]);

  const handleImport = useCallback(
    (imported: Schema, warnings: string[]) => {
      const current = schemaRef.current;
      update({ ...imported, name: current.name });
      setImportOpen(false);
      setSelectedTableId(null);
      setSelectedColumnId(null);
      notify(
        `Imported ${imported.tables.length} table${imported.tables.length === 1 ? '' : 's'}${
          warnings.length > 0 ? ` · ${warnings.length} warning${warnings.length === 1 ? '' : 's'}` : ''
        }`,
        warnings.length > 0 ? 'warning' : 'success',
      );
      window.setTimeout(() => fitView({ padding: 0.2, duration: 500, maxZoom: 1 }), 90);
    },
    [update, notify, fitView],
  );

  const handleCreateJoin = useCallback(
    (leftTableId: string, rightTableId: string) => {
      const current = schemaRef.current;
      const result = createJoinTable(current.tables, current.dialect, leftTableId, rightTableId);
      if ('error' in result) {
        notify(result.error, 'error');
        return;
      }
      update({ ...current, tables: result.tables });
      setJoinOpen(false);
      setSelectedTableId(result.newTableId);
      setSelectedColumnId(null);
      notify('Join table created', 'success');
      window.setTimeout(() => focusTable(result.newTableId), 90);
    },
    [update, notify, focusTable],
  );

  const handleExportJson = useCallback(() => {
    const fileName = `${projectSlug(schema)}.schema.json`;
    downloadText(serializeProject(schema), fileName, 'application/json');
    setExportOpen(false);
    notify(`Exported ${fileName}`, 'success');
  }, [schema, notify]);

  const handleDownloadSql = useCallback(() => {
    const { sql } = generateSQL(schema);
    const fileName = sqlFileName(schema);
    downloadText(sql, fileName, 'application/sql');
    setExportOpen(false);
    notify(`Downloaded ${fileName}`, 'success');
  }, [schema, notify]);

  const handleExportImage = useCallback(
    async (format: 'png' | 'svg') => {
      setExportOpen(false);
      try {
        await exportDiagram(nodes, format, {
          background: theme === 'dark' ? '#0d1118' : '#f7f8fb',
          fileName: diagramFileName(schema, format),
        });
        notify(`Diagram exported as ${format.toUpperCase()}`, 'success');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Export failed', 'error');
      }
    },
    [nodes, schema, theme, notify],
  );

  const handleImportProjectFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const project = parseProjectFile(text);
        if (dirty && !window.confirm('Replace the current diagram with this project file?')) return;
        update(project);
        setSavedSignature('');
        setSelectedTableId(null);
        setSelectedColumnId(null);
        notify(`Imported project “${project.name}”`, 'success');
        window.setTimeout(() => fitView({ padding: 0.2, duration: 500, maxZoom: 1 }), 90);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not read that project file.', 'error');
      }
    },
    [dirty, update, notify, fitView],
  );

  const handleFocusIssue = useCallback(
    (tableId: string, columnId?: string) => {
      setSqlOpen(false);
      setSelectedTableId(tableId);
      setSelectedColumnId(columnId ?? null);
      setMobilePanel('properties');
      window.setTimeout(() => focusTable(tableId), 80);
    },
    [focusTable],
  );

  const handleNodesChange = useCallback((changes: NodeChange<TableNodeType>[]) => {
    setNodes((current) => applyNodeChanges(changes, current));
  }, []);

  const handleNodeDragStop = useCallback<OnNodeDrag<TableNodeType>>(
    (_event, _node, dragged) => {
      const current = schemaRef.current;
      const positions = new Map(dragged.map((node) => [node.id, node.position]));
      update(
        {
          ...current,
          tables: current.tables.map((table) => {
            const position = positions.get(table.id);
            return position ? { ...table, position: { x: position.x, y: position.y } } : table;
          }),
        },
        { history: false },
      );
    },
    [update],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target?.closest('input, textarea, select, [contenteditable="true"]'),
      );
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 's') {
        event.preventDefault();
        handleSave();
        return;
      }
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        setSqlOpen((open) => !open);
        return;
      }
      if (mod && key === 'z') {
        if (typing) return;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        if (typing) return;
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSave, undo, redo]);

  const storageKb = useMemo(
    () => Math.max(1, Math.round(storageSizeBytes() / 1024)),
    [signature, projects],
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            S
          </span>
          <span className="brand__text">
            <span className="brand__name">SCHEMA</span>
            <span className="brand__sub">database designer</span>
          </span>
        </div>

        <div className="topbar__project">
          <input
            className="project-input"
            value={schema.name}
            onChange={(event) => handleRenameProject(event.target.value)}
            aria-label="Project name"
            spellCheck={false}
          />
          <span className={`save-state${dirty ? ' is-dirty' : ''}`}>
            <span className="save-state__dot" aria-hidden="true" />
            {dirty ? 'Unsaved' : 'Saved'}
          </span>
        </div>

        <span className="topbar__spacer" />

        <div className="topbar__actions">
          <button
            type="button"
            className="btn btn--icon mobile-only"
            onClick={() => setMobilePanel(mobilePanel === 'tables' ? null : 'tables')}
            aria-label="Tables"
          >
            <TableIcon />
          </button>

          <div className="segmented" role="group" aria-label="SQL dialect">
            {DIALECTS.map((dialect) => (
              <button
                key={dialect.id}
                type="button"
                className={schema.dialect === dialect.id ? 'is-active' : ''}
                onClick={() => handleDialectChange(dialect.id)}
                title={`Generate ${dialect.label}`}
              >
                {dialect.short}
              </button>
            ))}
          </div>

          <div className="icon-group">
            <button
              type="button"
              className="btn btn--icon"
              onClick={undo}
              disabled={!canUndo}
              title="Undo (⌘Z)"
              aria-label="Undo"
            >
              <UndoIcon />
            </button>
            <button
              type="button"
              className="btn btn--icon"
              onClick={redo}
              disabled={!canRedo}
              title="Redo (⇧⌘Z)"
              aria-label="Redo"
            >
              <RedoIcon />
            </button>
          </div>

          <button
            type="button"
            className="btn btn--icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>

          <button
            type="button"
            className="btn"
            onClick={handleSave}
            title="Save project (⌘S)"
          >
            <SaveIcon size={14} />
            <span className="hide-sm">Save</span>
          </button>

          <button
            type="button"
            className="btn hide-md"
            onClick={() => setImportOpen(true)}
            title="Import SQL"
          >
            <UploadIcon size={14} />
            <span className="hide-sm">Import</span>
          </button>

          <div className="menu-wrap">
            <button
              type="button"
              className="btn"
              onClick={() => setExportOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
            >
              <DownloadIcon size={14} />
              <span className="hide-sm">Export</span>
              <ChevronDownIcon size={12} />
            </button>
            {exportOpen && (
              <>
                <button
                  type="button"
                  className="menu-backdrop"
                  aria-label="Close export menu"
                  onClick={() => setExportOpen(false)}
                />
                <div className="menu" role="menu">
                  <button type="button" role="menuitem" onClick={handleDownloadSql}>
                    <CodeIcon size={13} /> SQL file <span className="menu__hint">.sql</span>
                  </button>
                  <button type="button" role="menuitem" onClick={handleExportJson}>
                    <DownloadIcon size={13} /> Project JSON <span className="menu__hint">.json</span>
                  </button>
                  <label className="menu__item">
                    <UploadIcon size={13} /> Import project
                    <input
                      type="file"
                      accept=".json,application/json"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        setExportOpen(false);
                        if (file) void handleImportProjectFile(file);
                      }}
                    />
                  </label>
                  <div className="menu__sep" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportImage('png')}
                  >
                    <DownloadIcon size={13} /> Diagram PNG
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportImage('svg')}
                  >
                    <DownloadIcon size={13} /> Diagram SVG
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setSqlOpen(true)}
            title="Preview SQL (⌘↵)"
          >
            <CodeIcon size={14} /> SQL
          </button>

          <button
            type="button"
            className="btn btn--icon mobile-only"
            onClick={() =>
              setMobilePanel(mobilePanel === 'properties' ? null : 'properties')
            }
            aria-label="Properties"
          >
            <SlidersIcon />
          </button>
        </div>
      </header>

      <div className="workspace">
        <Sidebar
          schema={schema}
          projects={projects}
          activeProjectId={projectId}
          selectedTableId={selectedTableId}
          issues={issues}
          dirty={dirty}
          storageKb={storageKb}
          isOpen={mobilePanel === 'tables'}
          onSelectTable={handleSelectTable}
          onCreateTable={handleCreateTable}
          onOpenJoin={() => setJoinOpen(true)}
          onLoadProject={handleLoadProject}
          onDeleteProject={handleDeleteProject}
          onNewProject={handleNewProject}
          onSave={handleSave}
          onClose={() => setMobilePanel(null)}
        />

        <main className="canvas">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            colorMode={theme}
            onNodesChange={handleNodesChange}
            onConnect={handleConnect}
            onNodeClick={(_event, node) => {
              setSelectedTableId(node.id);
              setSelectedColumnId(null);
            }}
            onPaneClick={() => {
              setSelectedTableId(null);
              setSelectedColumnId(null);
            }}
            onEdgeClick={(_event, edge) => {
              const [tableId, columnId] = edge.id.split(':');
              if (tableId && columnId) selectColumn(tableId, columnId);
            }}
            onNodeDragStart={() => pushHistory()}
            onNodeDragStop={handleNodeDragStop}
            onMoveStart={() => setMobilePanel(null)}
            fitView
            fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
            minZoom={0.2}
            maxZoom={2}
            deleteKeyCode={null}
            panOnScroll
            selectionOnDrag={false}
            zoomOnDoubleClick={false}
            connectionLineStyle={{ stroke: 'var(--accent)', strokeWidth: 1.8 }}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1.4} />
            <Controls position="bottom-left" showInteractive={false} />
          </ReactFlow>

          {schema.tables.length === 0 && (
            <div className="canvas-empty">
              <div className="canvas-empty__card">
                <span className="canvas-empty__icon">
                  <DatabaseIcon size={22} />
                </span>
                <h2>Start your schema</h2>
                <p>
                  Add a table, define columns and connect them. SQL for PostgreSQL or MySQL is
                  generated as you build.
                </p>
                <div className="canvas-empty__actions">
                  <button type="button" className="btn btn--primary" onClick={handleCreateTable}>
                    <PlusIcon size={14} /> New table
                  </button>
                  <button type="button" className="btn" onClick={handleLoadSample}>
                    <SparkleIcon size={14} /> Load sample
                  </button>
                </div>
              </div>
            </div>
          )}

          {mobilePanel && (
            <button
              type="button"
              className="scrim"
              aria-label="Close panel"
              onClick={() => setMobilePanel(null)}
            />
          )}
        </main>

        <Inspector
          schema={schema}
          table={selectedTable}
          column={selectedColumn}
          issues={issues}
          relationships={relationships}
          isOpen={mobilePanel === 'properties'}
          onSelectTable={(id) => {
            setSelectedTableId(id);
            setSelectedColumnId(null);
          }}
          onSelectColumn={setSelectedColumnId}
          onRenameTable={handleRenameTable}
          onTableColor={handleTableColor}
          onAddColumn={() => selectedTableId && addColumnToTable(selectedTableId)}
          onDeleteTable={handleDeleteTable}
          onDuplicateTable={handleDuplicateTable}
          onUpdateColumn={handleUpdateColumn}
          onDeleteColumn={handleDeleteColumn}
          onRemoveRelationship={handleRemoveRelationship}
          onOpenSql={() => setSqlOpen(true)}
          onClose={() => setMobilePanel(null)}
        />
      </div>

      <SqlPanel
        open={sqlOpen}
        schema={schema}
        onClose={() => setSqlOpen(false)}
        onDialectChange={handleDialectChange}
        onFocusIssue={handleFocusIssue}
        notify={notify}
      />

      <ImportDialog
        open={importOpen}
        projectName={schema.name}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />

      <JoinDialog
        open={joinOpen}
        tables={schema.tables}
        onClose={() => setJoinOpen(false)}
        onCreate={handleCreateJoin}
      />

      <Toasts
        toasts={toasts}
        onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
