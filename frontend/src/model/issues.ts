import { CUTOUT_CLEARANCE, polygonsOverlap } from './geometry';
import { formatInches } from './format';
import { roomOutline, type Takeoff } from './quote';
import type { Piece } from './types';

/**
 * Problems with a drawing, phrased so the user can act on them: what's wrong, how to fix it,
 * what to select to get there, and a one-click fix where one is safe. Derived from the takeoff;
 * nothing here affects the price.
 */
export interface Issue {
  id: string;
  pieceId: string;
  pieceName: string;
  /** Select this to land on the problem. */
  target: { type: 'piece' } | { type: 'cutout'; id: string };
  message: string;
  hint: string;
  /** `done` confirms what happened, for the toast. */
  fix?: { label: string; done: string; apply: (piece: Piece) => Piece };
}

function shapeHint(error: string): string {
  if (error.includes('too short')) return 'A leg has to be longer than the depth of the counter it meets at the corner. Make that leg longer, or the other leg shallower.';
  if (error.includes('overlaps')) return 'Two legs cross each other. Check the corner angles (90° is a normal corner) and the leg lengths.';
  if (error.includes('turn between')) return 'Set the corner angle between 30° and 179°.';
  return 'Check the leg lengths and depths for this counter.';
}

export function findIssues(t: Takeoff): Issue[] {
  const issues: Issue[] = [];

  // Counters drawn on top of each other in the room
  const ok = t.pieces.filter((p) => !p.geometry.error);
  ok.forEach((a, i) =>
    ok.slice(i + 1).forEach((b) => {
      if (!polygonsOverlap(roomOutline(a), roomOutline(b))) return;
      issues.push({
        id: `${b.piece.id}:overlap:${a.piece.id}`,
        pieceId: b.piece.id,
        pieceName: b.piece.name,
        target: { type: 'piece' },
        message: `${b.piece.name || 'A counter'} overlaps ${a.piece.name || 'another counter'}.`,
        hint: 'Drag it clear on the drawing, or select it and nudge it with the arrow keys (Shift moves 1 ft).',
      });
    }),
  );

  for (const placed of t.pieces) {
    const { piece, geometry: g } = placed;
    const base = { pieceId: piece.id, pieceName: piece.name };

    if (g.error) {
      issues.push({ ...base, id: `${piece.id}:shape`, target: { type: 'piece' }, message: g.error, hint: shapeHint(g.error) });
      continue;
    }

    for (const c of placed.cutouts) {
      if (!c.warning) continue;
      const legNo = c.cutout.leg + 1;
      const frame = g.legs[c.cutout.leg];
      const target = { type: 'cutout' as const, id: c.cutout.id };

      if (c.warning.includes('too deep')) {
        const need = Math.ceil(c.type.depth + (c.type.frontOpen ? 1 : 4));
        issues.push({
          ...base,
          id: `${c.cutout.id}:depth`,
          target,
          message: `The ${c.type.name.toLowerCase()} doesn't fit the ${formatInches(frame.depth)} depth of ${piece.legs.length > 1 ? `leg ${legNo}` : 'this counter'}.`,
          hint: `It needs at least ${formatInches(need)} of depth. Make the counter deeper, or choose a smaller sink.`,
          fix: {
            label: `Make it ${formatInches(need)} deep`,
            done: `Made ${piece.legs.length > 1 ? `leg ${legNo}` : piece.name} ${formatInches(need)} deep`,
            apply: (p) => ({ ...p, legs: p.legs.map((l, i) => (i === c.cutout.leg ? { ...l, depth: need } : l)) }),
          },
        });
      } else if (c.warning.includes('front or back')) {
        const fits = c.minSetback <= c.maxSetback;
        issues.push({
          ...base,
          id: `${c.cutout.id}:setback`,
          target,
          message: `The ${c.type.name.toLowerCase()} is too close to the ${c.setback < c.minSetback ? 'front' : 'back'} edge.`,
          hint: fits
            ? `Stone needs about ${CUTOUT_CLEARANCE}″ around a cutout or it can crack. Drag it toward the middle of the counter, or move it clear automatically.`
            : `The counter is too shallow for this ${c.type.name.toLowerCase()} with ${CUTOUT_CLEARANCE}″ of stone on both sides. Make it deeper, or choose a smaller one.`,
          fix: fits
            ? {
                label: 'Move it clear',
                done: `Moved the ${c.type.name.toLowerCase()} clear of the edge`,
                apply: (p) => ({
                  ...p,
                  cutouts: p.cutouts.map((x) => (x.id === c.cutout.id ? { ...x, setback: Math.min(c.maxSetback, Math.max(c.minSetback, c.setback)) } : x)),
                }),
              }
            : undefined,
        });
      } else {
        const fits = c.minOffset <= c.maxOffset;
        issues.push({
          ...base,
          id: `${c.cutout.id}:clearance`,
          target,
          message: `The ${c.type.name.toLowerCase()} is too close to a corner or the end of ${piece.legs.length > 1 ? `leg ${legNo}` : 'the counter'}.`,
          hint: fits
            ? `Stone needs about ${CUTOUT_CLEARANCE}″ around a cutout or it can crack. Drag it along the counter, or move it clear automatically.`
            : `This stretch of counter is too short for a ${formatInches(c.type.width)} wide ${c.type.name.toLowerCase()}. Make the leg longer, or choose a smaller one.`,
          fix: fits
            ? {
                label: 'Move it clear',
                done: `Moved the ${c.type.name.toLowerCase()} clear of the corner`,
                apply: (p) => ({
                  ...p,
                  cutouts: p.cutouts.map((x) => (x.id === c.cutout.id ? { ...x, offset: Math.min(c.maxOffset, Math.max(c.minOffset, x.offset)) } : x)),
                }),
              }
            : undefined,
        });
      }
    }

    for (const w of placed.warnings) {
      if (w.includes('more than the slab'))
        issues.push({
          ...base,
          id: `${piece.id}:slab`,
          target: { type: 'piece' },
          message: w.replace(`${piece.name}: `, ''),
          hint: 'It will need a seam along its length. Reduce the depth, or choose a material that comes in jumbo slabs.',
        });
      else if (w.includes('seam runs through'))
        issues.push({
          ...base,
          id: `${piece.id}:seam`,
          target: { type: 'piece' },
          message: w.replace(`${piece.name}: `, ''),
          hint: 'Move the sink or cooktop along the counter so the seam can sit beside it.',
        });
    }
  }
  return issues;
}
