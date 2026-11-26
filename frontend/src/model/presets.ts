import type { Cutout, Drawing, Piece } from './types';

export const newId = () => Math.random().toString(36).slice(2, 10);

/** 24″ base cabinets plus a 1½″ overhang. */
export const KITCHEN_DEPTH = 25.5;
/** 21″ vanity cabinets plus overhang. */
export const VANITY_DEPTH = 22;

export function cutout(type: string, leg: number, offset: number, faucetHoles = 0): Cutout {
  return { id: newId(), type, leg, offset, faucetHoles };
}

export interface ShapePreset {
  id: string;
  name: string;
  description: string;
  make: () => Piece;
}

export const SHAPE_PRESETS: ShapePreset[] = [
  {
    id: 'run',
    name: 'Straight run',
    description: 'Against a wall, open at one end',
    make: () => ({
      id: newId(),
      name: 'Wall run',
      rotation: 0,
      legs: [{ length: 96, depth: KITCHEN_DEPTH, turn: 0 }],
      edges: { 'back-0': 'splash', 'front-0': 'finished', 'end-start': 'wall', 'end-end': 'finished' },
      corners: {},
      cutouts: [],
    }),
  },
  {
    id: 'l',
    name: 'L-shape',
    description: 'Two walls meeting in a corner',
    make: () => ({
      id: newId(),
      name: 'L counter',
      rotation: 0,
      legs: [
        { length: 120, depth: KITCHEN_DEPTH, turn: 90 },
        { length: 96, depth: KITCHEN_DEPTH, turn: 0 },
      ],
      edges: { 'back-0': 'splash', 'back-1': 'splash', 'front-0': 'finished', 'front-1': 'finished', 'end-start': 'wall', 'end-end': 'finished' },
      corners: {},
      cutouts: [],
    }),
  },
  {
    id: 'u',
    name: 'U-shape',
    description: 'Three walls, open toward the room',
    make: () => ({
      id: newId(),
      name: 'U counter',
      rotation: 270,
      legs: [
        { length: 96, depth: KITCHEN_DEPTH, turn: 90 },
        { length: 132, depth: KITCHEN_DEPTH, turn: 90 },
        { length: 96, depth: KITCHEN_DEPTH, turn: 0 },
      ],
      edges: {
        'back-0': 'splash',
        'back-1': 'splash',
        'back-2': 'splash',
        'front-0': 'finished',
        'front-1': 'finished',
        'front-2': 'finished',
        'end-start': 'finished',
        'end-end': 'finished',
      },
      corners: {},
      cutouts: [],
    }),
  },
  {
    id: 'island',
    name: 'Island',
    description: 'Free-standing, every edge finished',
    make: () => ({
      id: newId(),
      name: 'Island',
      rotation: 0,
      legs: [{ length: 84, depth: 42, turn: 0 }],
      edges: { 'back-0': 'finished', 'front-0': 'finished', 'end-start': 'finished', 'end-end': 'finished' },
      corners: {},
      cutouts: [],
    }),
  },
  {
    id: 'vanity',
    name: 'Vanity',
    description: 'Bathroom top between two walls',
    make: () => ({
      id: newId(),
      name: 'Vanity',
      rotation: 0,
      legs: [{ length: 37, depth: VANITY_DEPTH, turn: 0 }],
      edges: { 'back-0': 'splash', 'front-0': 'finished', 'end-start': 'splash', 'end-end': 'splash' },
      corners: {},
      cutouts: [cutout('vanity', 0, 18.5, 1)],
    }),
  },
];

export const emptyDrawing = (): Drawing => ({ version: 1, edgeProfile: 'eased', splashHeight: 4, tearOut: false, pieces: [] });

/** Fills in anything missing from a saved drawing, so older or hand-made data still opens. */
export function normalizeDrawing(raw: unknown): Drawing {
  const base = emptyDrawing();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Partial<Drawing>;
  return {
    version: 1,
    edgeProfile: typeof d.edgeProfile === 'string' ? d.edgeProfile : base.edgeProfile,
    splashHeight: typeof d.splashHeight === 'number' ? d.splashHeight : base.splashHeight,
    tearOut: d.tearOut === true,
    pieces: Array.isArray(d.pieces)
      ? d.pieces.map((p) => ({
          id: p.id ?? newId(),
          name: p.name ?? 'Counter',
          rotation: p.rotation ?? 0,
          ...(typeof p.x === 'number' && typeof p.y === 'number' ? { x: p.x, y: p.y } : {}),
          legs: Array.isArray(p.legs) ? p.legs.map((l) => ({ length: l.length, depth: l.depth, turn: l.turn ?? 0 })) : [],
          edges: p.edges ?? {},
          corners: p.corners ?? {},
          cutouts: Array.isArray(p.cutouts) ? p.cutouts.map((c) => ({ ...c, id: c.id ?? newId(), faucetHoles: c.faucetHoles ?? 0 })) : [],
        }))
      : [],
  };
}
