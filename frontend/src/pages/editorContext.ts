import { createContext, useContext } from 'react';
import type { Selection } from '../components/DrawingCanvas';
import type { Issue } from '../model/issues';
import type { Material } from '../model/priceList';
import type { ShapePreset } from '../model/presets';
import type { Quote, Takeoff } from '../model/quote';
import type { Drawing, Piece } from '../model/types';

/** Something the inspector is pointing at, drawn highlighted on the plan (hovering a leg or edge row). */
export interface Highlight {
  pieceId: string;
  leg?: number;
  edgeId?: string;
}

/** What the editor's panels share: the current design, the selection, and the actions on it. */
export interface EditorApi {
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  highlight: Highlight | null;
  setHighlight: (highlight: Highlight | null) => void;
  takeoff: Takeoff;
  drawing: Drawing;
  material: Material;
  quote: Quote;
  issues: Issue[];
  changePiece: (pieceId: string, change: (piece: Piece) => Piece, key?: string) => void;
  changeDrawing: (change: (drawing: Drawing) => Drawing, key?: string) => void;
  setMaterial: (id: string) => void;
  addPiece: (preset: ShapePreset) => void;
  removePiece: (pieceId: string) => void;
  /** Turns a counter 90° about its centre, so it stays where it is. */
  rotatePiece: (pieceId: string) => void;
  /** Moves a counter in the room by dx, dy inches. */
  nudgePiece: (pieceId: string, dx: number, dy: number) => void;
  removeCutout: (pieceId: string, cutoutId: string) => void;
  applyFix: (issue: Issue) => void;
  showIssue: (issue: Issue) => void;
  printBill: () => void;
  showQuote: () => void;
}

export const EditorContext = createContext<EditorApi | null>(null);

export function useEditor(): EditorApi {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error('useEditor must be used inside the job editor.');
  return editor;
}
