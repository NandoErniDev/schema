import { useCallback, useRef, useState } from 'react';
import type { Schema } from '../lib/types';

interface HistoryState {
  past: Schema[];
  present: Schema;
  future: Schema[];
}

interface UpdateOptions {
  /** Set to false for continuous updates such as dragging a table. */
  history?: boolean;
  /** Consecutive edits with the same key collapse into one undo step. */
  coalesce?: string;
}

const HISTORY_LIMIT = 80;
const COALESCE_WINDOW = 900;

export interface SchemaHistory {
  schema: Schema;
  update: (updater: Schema | ((schema: Schema) => Schema), options?: UpdateOptions) => void;
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;
  reset: (schema: Schema) => void;
  canUndo: boolean;
  canRedo: boolean;
  undoDepth: number;
}

/**
 * Undo/redo around the whole schema document. Coalescing keeps typing in a
 * field to a single undo step while structural edits stay individual.
 */
export function useSchemaHistory(initial: Schema): SchemaHistory {
  const [state, setState] = useState<HistoryState>({
    past: [],
    present: initial,
    future: [],
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastCoalesce = useRef<{ key: string; at: number } | null>(null);

  const commit = useCallback((next: HistoryState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const update = useCallback<SchemaHistory['update']>(
    (updater, options = {}) => {
      const current = stateRef.current;
      const next =
        typeof updater === 'function'
          ? (updater as (schema: Schema) => Schema)(current.present)
          : updater;
      if (next === current.present) return;

      if (options.history === false) {
        lastCoalesce.current = null;
        commit({ past: current.past, present: next, future: [] });
        return;
      }

      const now = Date.now();
      const previous = lastCoalesce.current;
      const canCoalesce =
        options.coalesce !== undefined &&
        previous?.key === options.coalesce &&
        now - previous.at < COALESCE_WINDOW &&
        current.past.length > 0;

      lastCoalesce.current =
        options.coalesce !== undefined ? { key: options.coalesce, at: now } : null;

      commit({
        past: canCoalesce
          ? current.past
          : [...current.past, current.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
      });
    },
    [commit],
  );

  const undo = useCallback(() => {
    const current = stateRef.current;
    const previous = current.past[current.past.length - 1];
    if (!previous) return;
    lastCoalesce.current = null;
    commit({
      past: current.past.slice(0, -1),
      present: previous,
      future: [current.present, ...current.future].slice(0, HISTORY_LIMIT),
    });
  }, [commit]);

  const redo = useCallback(() => {
    const current = stateRef.current;
    const next = current.future[0];
    if (!next) return;
    lastCoalesce.current = null;
    commit({
      past: [...current.past, current.present].slice(-HISTORY_LIMIT),
      present: next,
      future: current.future.slice(1),
    });
  }, [commit]);

  const pushHistory = useCallback(() => {
    const current = stateRef.current;
    lastCoalesce.current = null;
    commit({
      past: [...current.past, current.present].slice(-HISTORY_LIMIT),
      present: current.present,
      future: [],
    });
  }, [commit]);

  const reset = useCallback(
    (schema: Schema) => {
      lastCoalesce.current = null;
      commit({ past: [], present: schema, future: [] });
    },
    [commit],
  );

  return {
    schema: state.present,
    update,
    undo,
    redo,
    pushHistory,
    reset,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undoDepth: state.past.length,
  };
}
