import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getJob, type Job, updateJob } from '../api';
import { findMaterial } from '../model/priceList';
import { normalizeDrawing } from '../model/presets';
import { priceQuote, takeoff } from '../model/quote';
import type { Drawing, Piece } from '../model/types';

export interface Draft {
  customerName: string;
  material: string;
  drawing: Drawing;
}

interface History {
  jobId: number;
  past: Draft[];
  present: Draft;
  future: Draft[];
}

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error' | 'name-missing';

/**
 * Everything about editing one job: loading it, the undo history, autosave and the derived
 * takeoff and quote. Changes made with the same key in quick succession (a drag, typing) undo
 * as one step.
 */
export function useJobEditor(id: number) {
  const queryClient = useQueryClient();
  const { data: job, error } = useQuery({ queryKey: ['jobs', id], queryFn: () => getJob(id) });

  const [history, setHistory] = useState<History | null>(null);
  const [savedJson, setSavedJson] = useState('');
  const lastChange = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    if (!job || history?.jobId === job.id) return;
    const present: Draft = { customerName: job.customerName, material: findMaterial(job.material).id, drawing: normalizeDrawing(job.drawing) };
    setHistory({ jobId: job.id, past: [], present, future: [] });
    setSavedJson(JSON.stringify(present));
  }, [job, history?.jobId]);

  const save = useMutation({
    mutationFn: (draft: Draft) => updateJob({ ...(job as Job), ...draft }),
    onSuccess: (saved, draft) => {
      setSavedJson(JSON.stringify(draft));
      queryClient.setQueryData(['jobs', id], saved);
      queryClient.invalidateQueries({ queryKey: ['jobs'], exact: true });
    },
  });
  const saveRef = useRef(save);
  saveRef.current = save;

  const apply = useCallback((change: (draft: Draft) => Draft, key = '') => {
    const now = Date.now();
    const merge = key !== '' && lastChange.current?.key === key && now - lastChange.current.at < 1000;
    lastChange.current = { key, at: now };
    if (saveRef.current.isError) saveRef.current.reset();
    setHistory((h) => {
      if (!h) return h;
      const next = change(h.present);
      if (next === h.present) return h;
      return { ...h, past: merge ? h.past : [...h.past.slice(-99), h.present], present: next, future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    lastChange.current = null;
    setHistory((h) => (h && h.past.length ? { ...h, past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h));
  }, []);

  const redo = useCallback(() => {
    lastChange.current = null;
    setHistory((h) => (h && h.future.length ? { ...h, past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h));
  }, []);

  const changeDrawing = useCallback(
    (fn: (d: Drawing) => Drawing, key = '') => apply((draft) => ({ ...draft, drawing: fn(draft.drawing) }), key),
    [apply],
  );

  const changePiece = useCallback(
    (pieceId: string, fn: (p: Piece) => Piece, key = '') =>
      changeDrawing((d) => ({ ...d, pieces: d.pieces.map((p) => (p.id === pieceId ? fn(p) : p)) }), key),
    [changeDrawing],
  );

  const present = history?.present;
  const presentJson = useMemo(() => JSON.stringify(present ?? null), [present]);
  const dirty = !!present && presentJson !== savedJson;
  const nameMissing = !!present && present.customerName.trim() === '';

  // Save a moment after the last change.
  useEffect(() => {
    if (!present || !dirty || nameMissing || save.isPending || save.isError) return;
    const timer = setTimeout(() => save.mutate(present), 800);
    return () => clearTimeout(timer);
  }, [presentJson, dirty, nameMissing, save.isPending, save.isError]);

  // A failed save (dropped connection, API restarting) tries again by itself after a few seconds.
  useEffect(() => {
    if (!save.isError || !present) return;
    const timer = setTimeout(() => save.mutate(present), 4000);
    return () => clearTimeout(timer);
  }, [save.isError, presentJson]);

  useEffect(() => {
    if (!dirty && !save.isPending) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, save.isPending]);

  const material = findMaterial(present?.material ?? '');
  const t = useMemo(() => (present ? takeoff(present.drawing, material) : null), [present, material]);
  const quote = useMemo(() => (present && t ? priceQuote(t, present.drawing, material) : null), [present, t, material]);

  const saveState: SaveState = save.isPending ? 'saving' : save.isError ? 'error' : nameMissing ? 'name-missing' : dirty ? 'unsaved' : 'saved';

  return {
    job,
    error,
    draft: present,
    material,
    takeoff: t,
    quote,
    canUndo: !!history?.past.length,
    canRedo: !!history?.future.length,
    saveState,
    saveError: save.error,
    retrySave: () => present && save.mutate(present),
    apply,
    undo,
    redo,
    changeDrawing,
    changePiece,
  };
}

export type JobEditor = ReturnType<typeof useJobEditor>;
