/**
 * The saved drawing for a job. Everything is in inches.
 *
 * A counter piece is drawn the way a shop measures it: as a run of legs along the wall.
 * Each leg has a length (measured along the wall/back edge, corner included), a depth
 * (wall to front edge) and the turn to the next leg. One leg is a rectangle, two an L,
 * three a U, and any angle or number of legs works the same way.
 */
export interface Drawing {
  version: 1;
  /** Profile applied to every finished (exposed) edge. Id from EDGE_PROFILES. */
  edgeProfile: string;
  /** Backsplash height in inches, applied to every edge marked "splash". */
  splashHeight: number;
  /** Remove and haul away the old tops. */
  tearOut: boolean;
  pieces: Piece[];
}

/** What sits against an edge, which decides how it's finished and charged. */
export type EdgeKind =
  | 'finished' // exposed: polished and profiled, charged per linear foot
  | 'wall' // against a wall or appliance: sawn, not charged
  | 'splash'; // against a wall with a backsplash on it

export type CornerKind = 'square' | 'radius' | 'clip';

export interface Leg {
  /** Along the back (wall) edge, including any corner it shares with the next leg. */
  length: number;
  /** From the wall to the front edge. */
  depth: number;
  /** Degrees to turn before the next leg: 90 = a normal inside corner, -90 = around an outside corner. Ignored on the last leg. */
  turn: number;
}

export interface Cutout {
  id: string;
  /** Id from CUTOUT_TYPES. */
  type: string;
  /** Which leg it sits in. */
  leg: number;
  /** Centre of the cutout, measured along the wall from the start of its leg. */
  offset: number;
  /**
   * From the front edge to the near side of the cutout, inches. Optional: sinks default to 3″
   * (leaving room for faucet holes behind), cooktops are centred. Not used for apron-front sinks.
   */
  setback?: number;
  faucetHoles: number;
}

export interface Piece {
  id: string;
  name: string;
  /** Direction of the first leg, in degrees clockwise from pointing right. */
  rotation: number;
  /**
   * Where the piece sits in the room: the start of its first leg's wall line, in inches.
   * Optional so older drawings still open; pieces without it are laid out side by side.
   */
  x?: number;
  y?: number;
  legs: Leg[];
  /** Keyed by edge id (back-0, front-0, end-start, end-end…). Missing edges use defaultEdgeKind. */
  edges: Record<string, EdgeKind>;
  /** Keyed by corner id (start-front, joint-0-back…). Missing corners are square. */
  corners: Record<string, CornerKind>;
  cutouts: Cutout[];
}
