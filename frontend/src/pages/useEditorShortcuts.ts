import { useEffect } from 'react';
import type { Selection } from '../components/DrawingCanvas';
import type { CornerKind, EdgeKind, Piece } from '../model/types';

const EDGE_KEYS: Record<string, EdgeKind> = { f: 'finished', w: 'wall', b: 'splash' };
const CORNER_KEYS: Record<string, CornerKind> = { s: 'square', r: 'radius', c: 'clip' };

interface Options {
  selection: Selection | null;
  setSelection: (s: Selection | null) => void;
  undo: () => void;
  redo: () => void;
  changePiece: (pieceId: string, fn: (p: Piece) => Piece, key?: string) => void;
  /** Moves the selected counter in the room. */
  nudgePiece?: (pieceId: string, dx: number, dy: number) => void;
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Ctrl+Z / Ctrl+Y, Esc, arrows on a counter, F/W/B on an edge, S/R/C on a corner, Delete on a cutout. Ignored while typing. */
export function useEditorShortcuts({ selection, setSelection, undo, redo, changePiece, nudgePiece }: Options) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest('input, select, textarea');
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
        if (typing) return;
        e.preventDefault();
        if (key === 'y' || e.shiftKey) redo();
        else undo();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') setSelection(null);
      if (!selection) return;
      // Arrow keys move a selected counter around the room: 1″, or 1 ft with Shift.
      if (selection.type === 'piece') {
        const arrow = ARROWS[e.key];
        if (arrow && nudgePiece && !e.defaultPrevented) {
          e.preventDefault();
          const step = e.shiftKey ? 12 : 1;
          nudgePiece(selection.pieceId, arrow[0] * step, arrow[1] * step);
        }
        return;
      }
      const target = selection;
      if (target.type === 'edge' && EDGE_KEYS[key])
        changePiece(target.pieceId, (p) => ({ ...p, edges: { ...p.edges, [target.id]: EDGE_KEYS[key] } }));
      if (target.type === 'corner' && CORNER_KEYS[key])
        changePiece(target.pieceId, (p) => ({ ...p, corners: { ...p.corners, [target.id]: CORNER_KEYS[key] } }));
      if (target.type === 'cutout' && (e.key === 'Delete' || e.key === 'Backspace')) {
        changePiece(target.pieceId, (p) => ({ ...p, cutouts: p.cutouts.filter((c) => c.id !== target.id) }));
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection, setSelection, undo, redo, changePiece, nudgePiece]);
}
