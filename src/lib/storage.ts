import type { Schema, SavedProject } from './types';

const PROJECTS_KEY = 'schema.projects.v1';
const DRAFT_KEY = 'schema.draft.v1';
const THEME_KEY = 'schema.theme.v1';

export type Theme = 'light' | 'dark';

export interface Draft {
  projectId: string;
  schema: Schema;
  updatedAt: string;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadProjects(): SavedProject[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedProject =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as SavedProject).id === 'string' &&
        typeof (entry as SavedProject).name === 'string' &&
        typeof (entry as SavedProject).schema === 'object',
    );
  } catch {
    return [];
  }
}

export function persistProjects(projects: SavedProject[]): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(PROJECTS_KEY, JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): Draft | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const draft = parsed as Draft;
    if (!draft.schema || !Array.isArray(draft.schema.tables)) return null;
    return draft;
  } catch {
    return null;
  }
}

export function persistDraft(draft: Draft | null): void {
  const store = storage();
  if (!store) return;
  try {
    if (draft === null) store.removeItem(DRAFT_KEY);
    else store.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // A full quota must not break editing; saving the project reports it.
  }
}

export function loadTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore
  }
  const current = document.documentElement.dataset.theme;
  return current === 'light' ? 'light' : 'dark';
}

export function persistTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
    document.documentElement.dataset.theme = theme;
  } catch {
    // ignore
  }
}

export function storageSizeBytes(): number {
  const store = storage();
  if (!store) return 0;
  let total = 0;
  for (const key of [PROJECTS_KEY, DRAFT_KEY]) {
    total += store.getItem(key)?.length ?? 0;
  }
  return total;
}
