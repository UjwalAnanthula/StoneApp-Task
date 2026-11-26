import { describe, expect, it } from 'vitest';
import { apronNotches, buildPiece, estimateSeams, nearestLeg, placeCutout } from './geometry';
import { formatInches, parseInches } from './format';
import { findMaterial } from './priceList';
import { cutout, emptyDrawing, SHAPE_PRESETS } from './presets';
import { priceQuote, takeoff } from './quote';
import { groupQuote } from './quoteGroups';
import { findIssues } from './issues';
import { nearestCounter, pinAll, placeNew, rotateInPlace } from './placement';
import { scaleBarLength, zoomBox } from '../components/canvas/viewport';
import type { Drawing, Piece } from './types';

const preset = (id: string): Piece => SHAPE_PRESETS.find((p) => p.id === id)!.make();
const quartz = findMaterial('quartz-2'); // $75/sq ft, 119″ x 54″ slab

const rect = (length: number, depth: number, extra: Partial<Piece> = {}): Piece => ({
  ...preset('run'),
  legs: [{ length, depth, turn: 0 }],
  ...extra,
});

const edgeLength = (piece: Piece, id: string) => buildPiece(piece).edges.find((e) => e.id === id)!.length;

describe('shapes', () => {
  it('measures a rectangle', () => {
    const g = buildPiece(rect(96, 25.5));
    expect(g.error).toBeNull();
    expect(g.area).toBeCloseTo(96 * 25.5);
    expect(g.edges.map((e) => e.id)).toEqual(['back-0', 'end-end', 'front-0', 'end-start']);
  });

  it('counts the corner of an L once', () => {
    const l = preset('l'); // 120 and 96 along the walls, 25.5 deep
    const g = buildPiece(l);
    expect(g.error).toBeNull();
    expect(g.area).toBeCloseTo(120 * 25.5 + (96 - 25.5) * 25.5);
    expect(edgeLength(l, 'front-0')).toBeCloseTo(120 - 25.5);
    expect(edgeLength(l, 'front-1')).toBeCloseTo(96 - 25.5);
  });

  it('counts both corners of a U once', () => {
    const g = buildPiece(preset('u')); // 96, 132, 96
    expect(g.area).toBeCloseTo((96 + 132 + 96) * 25.5 - 2 * 25.5 * 25.5);
  });

  it('handles legs that meet at 135° and different depths', () => {
    const angled: Piece = { ...preset('l'), legs: [{ length: 100, depth: 25.5, turn: 45 }, { length: 80, depth: 25.5, turn: 0 }] };
    const g = buildPiece(angled);
    expect(g.error).toBeNull();
    // Offsetting the wall by d loses d² · tan(turn / 2) at the corner.
    expect(g.area).toBeCloseTo(25.5 * 180 - 25.5 ** 2 * Math.tan(Math.PI / 8));

    const deeper: Piece = { ...preset('l'), legs: [{ length: 120, depth: 25.5, turn: 90 }, { length: 96, depth: 36, turn: 0 }] };
    expect(buildPiece(deeper).area).toBeCloseTo(120 * 25.5 + (96 - 25.5) * 36);
  });

  it('rejects a leg too short for the corner it meets', () => {
    const l: Piece = { ...preset('l'), legs: [{ length: 120, depth: 25.5, turn: 90 }, { length: 20, depth: 25.5, turn: 0 }] };
    expect(buildPiece(l).error).toMatch(/too short/);
  });

  it('rejects a shape that overlaps itself', () => {
    const spiral: Piece = {
      ...preset('u'),
      legs: [
        { length: 100, depth: 25.5, turn: 90 },
        { length: 100, depth: 25.5, turn: 90 },
        { length: 100, depth: 25.5, turn: 90 },
        { length: 120, depth: 25.5, turn: 0 },
      ],
    };
    expect(buildPiece(spiral).error).toMatch(/overlaps/);
  });

  it('only rounds exposed outside corners', () => {
    const l: Piece = { ...preset('l'), corners: { 'end-front': 'radius', 'joint-0-front': 'radius', 'start-front': 'radius' } };
    const corners = Object.fromEntries(buildPiece(l).corners.map((c) => [c.id, c]));
    expect(corners['end-front'].kind).toBe('radius'); // front edge meets the open end
    expect(corners['joint-0-front'].convex).toBe(false); // inside corner
    expect(corners['joint-0-front'].kind).toBe('square');
    expect(corners['start-front'].kind).toBe('square'); // that end is against a wall
  });
});

describe('nearest leg', () => {
  it('finds the leg under a point, for dragging a sink around an L', () => {
    const g = buildPiece(preset('l')); // leg 1 runs right along y = 0, leg 2 runs down along x = 120
    expect(nearestLeg(g, { x: 50, y: 12 })).toEqual({ leg: 0, along: 50 });
    const onLeg2 = nearestLeg(g, { x: 108, y: 60 })!;
    expect(onLeg2.leg).toBe(1);
    expect(onLeg2.along).toBeCloseTo(60);
    expect(nearestLeg(g, { x: 108, y: 200 })!.leg).toBe(1); // past the end: still the nearest leg
  });
});

describe('cutouts', () => {
  it('warns when a sink runs into the corner', () => {
    const l = preset('l');
    const g = buildPiece(l);
    expect(placeCutout(cutout('undermount', 0, 60), g)!.warning).toBeNull();
    expect(placeCutout(cutout('undermount', 0, 90), g)!.warning).toMatch(/corner/);
    expect(placeCutout(cutout('undermount', 1, 30), g)!.warning).toMatch(/corner/); // leg 2 starts inside the corner square
  });

  it('sits a sink 3″ from the front by default, and moves it toward the wall when asked', () => {
    const g = buildPiece(rect(96, 25.5)); // wall along y = 0, front edge at y = 25.5
    const standard = placeCutout(cutout('undermount', 0, 48, 1), g)!; // 30 × 18
    expect(standard.setback).toBe(3);
    expect(standard.center.y).toBeCloseTo(25.5 - 3 - 9);
    const moved = placeCutout({ ...cutout('undermount', 0, 48, 1), setback: 5 }, g)!;
    expect(moved.center.y).toBeCloseTo(25.5 - 5 - 9);
    expect(moved.warning).toBeNull();
    expect([moved.minSetback, moved.maxSetback]).toEqual([2, 25.5 - 18 - 2]);
    expect(moved.holes[0].y).toBeCloseTo((25.5 - 5 - 18) / 2); // faucet hole stays centred in the stone behind
  });

  it('keeps a cooktop centred and an apron sink flush with the front', () => {
    const g = buildPiece(rect(96, 25.5));
    expect(placeCutout(cutout('cooktop', 0, 48), g)!.center.y).toBeCloseTo(25.5 / 2);
    const apron = placeCutout({ ...cutout('farmhouse', 0, 48), setback: 6 }, g)!;
    expect(apron.setback).toBe(0);
    expect(apron.warning).toBeNull();
  });

  it('flags a sink pushed against the back edge, and the fix moves it clear', () => {
    const p = rect(96, 25.5, { cutouts: [{ ...cutout('undermount', 0, 48, 1), setback: 7 }] });
    const [issue] = findIssues(takeoff({ ...emptyDrawing(), pieces: [p] }, quartz));
    expect(issue.message).toBe('The undermount sink is too close to the back edge.');
    const fixed = issue.fix!.apply(p);
    expect(fixed.cutouts[0].setback).toBeCloseTo(5.5);
    expect(findIssues(takeoff({ ...emptyDrawing(), pieces: [fixed] }, quartz))).toEqual([]);
  });

  it('notches the stone outline around a farmhouse sink', () => {
    const g = buildPiece(rect(96, 25.5));
    const sink = placeCutout(cutout('farmhouse', 0, 48), g)!; // 33″ wide, 20″ deep
    const notch = apronNotches(g, [sink])['front-0'];
    expect(notch).toHaveLength(4);
    // Runs right to left along the front (y = 25.5), stepping back to 5.5″ from the wall
    expect(notch.map((p) => [p.x, p.y])).toEqual([
      [64.5, 25.5],
      [64.5, 5.5],
      [31.5, 5.5],
      [31.5, 25.5],
    ]);
    expect(apronNotches(g, [placeCutout(cutout('undermount', 0, 48), g)!])).toEqual({});
  });

  it('warns when a cutout is deeper than the counter', () => {
    const g = buildPiece(rect(60, 16));
    expect(placeCutout(cutout('undermount', 0, 30), g)!.warning).toMatch(/too deep/);
  });
});

describe('seams', () => {
  it('needs none when the piece fits one slab', () => {
    const p = rect(96, 25.5);
    expect(estimateSeams(p, buildPiece(p), quartz.slab).seams).toHaveLength(0);
  });

  it('splits an L at the corner', () => {
    const l = preset('l');
    expect(estimateSeams(l, buildPiece(l), quartz.slab).seams).toHaveLength(1);
  });

  it('cuts square across the leg at an angled corner, clear of a sink', () => {
    const angled: Piece = {
      ...preset('l'),
      legs: [
        { length: 96, depth: 25.5, turn: 45 },
        { length: 60, depth: 25.5, turn: 45 },
        { length: 84, depth: 25.5, turn: 0 },
      ],
      cutouts: [cutout('undermount', 1, 30)],
    };
    const g = buildPiece(angled);
    const { seams } = estimateSeams(angled, g, quartz.slab);
    const leg = g.legs[1];
    const along = (p: { x: number; y: number }) => (p.x - leg.origin.x) * leg.u.x + (p.y - leg.origin.y) * leg.u.y;
    // Both ends of the first corner seam sit at the start of leg 2's full-depth part, before the sink (15″ to 45″).
    expect(along(seams[0].a)).toBeCloseTo(leg.usableStart);
    expect(along(seams[0].b)).toBeCloseTo(leg.usableStart);
    expect(leg.usableStart).toBeLessThan(15);
    expect(placeCutout(angled.cutouts[0], g)!.warning).toBeNull();
  });

  it('splits a run longer than the slab, away from the sink', () => {
    const p = rect(150, 25.5, { cutouts: [cutout('undermount', 0, 75)] });
    const { seams } = estimateSeams(p, buildPiece(p), quartz.slab);
    expect(seams).toHaveLength(1);
    const x = seams[0].a.x;
    expect(x <= 75 - 17 || x >= 75 + 17).toBe(true);
  });

  it('flags an island deeper than the slab', () => {
    const p = rect(96, 60);
    const result = estimateSeams(p, buildPiece(p), quartz.slab);
    expect(result.seams).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/deep/);
  });
});

describe('price', () => {
  const drawing = (pieces: Piece[], extra: Partial<Drawing> = {}): Drawing => ({ ...emptyDrawing(), pieces, ...extra });
  const quote = (d: Drawing, material = quartz) => priceQuote(takeoff(d, material), d, material);

  it('prices an L with backsplash and a corner seam', () => {
    const q = quote(drawing([preset('l')]));
    const amounts = Object.fromEntries(q.lines.map((l) => [l.key, l.amount]));
    expect(q.sqft).toBe(34); // 33.7 sq ft rounds up
    expect(amounts.material).toBe(34 * 75);
    expect(amounts.splash).toBe(6 * 75); // 18 lin ft x 4″ = 6 sq ft
    expect(amounts.edge).toBe(0); // eased edge is included
    expect(amounts.seams).toBe(100);
    expect(q.total).toBe(2550 + 450 + 100);
  });

  it('charges the edge profile only on finished edges', () => {
    const q = quote(drawing([preset('l')], { edgeProfile: 'ogee' }));
    // Front edges 94.5″ + 70.5″ and the open end 25.5″ = 190.5″ = 16 lin ft
    expect(q.lines.find((l) => l.key === 'edge')!.amount).toBe(16 * 25);
  });

  it('adds cutouts, faucet holes, corners and tear-out', () => {
    const island: Piece = { ...preset('island'), corners: { 'start-back': 'radius', 'end-front': 'clip' }, cutouts: [cutout('prep', 0, 42, 1)] };
    const q = quote(drawing([island], { tearOut: true }));
    const amounts = Object.fromEntries(q.lines.map((l) => [l.key, l.amount]));
    expect(amounts['cutout-prep']).toBe(175);
    expect(amounts.holes).toBe(40);
    expect(amounts.radius).toBe(75);
    expect(amounts.clip).toBe(40);
    expect(amounts.tearout).toBe(q.sqft * 10);
  });

  it('does not charge edge where a farmhouse sink replaces the front edge', () => {
    const plain = rect(96, 25.5);
    const withApron = rect(96, 25.5, { cutouts: [cutout('farmhouse', 0, 48, 1)] });
    const edge = (p: Piece) => quote(drawing([p], { edgeProfile: 'ogee' })).lines.find((l) => l.key === 'edge')!.amount;
    // 96″ front + 25½″ open end = 10.1 → 11 lin ft; less the 33″ apron = 88½″ → 8 lin ft
    expect(edge(plain)).toBe(11 * 25);
    expect(edge(withApron)).toBe(8 * 25);
  });

  it('brings small jobs up to the minimum', () => {
    const q = quote(drawing([rect(30, 22)])); // 5 sq ft plus a little splash
    expect(q.subtotal).toBe(5 * 75 + 1 * 75);
    expect(q.total).toBe(750);
  });

  it('charges nothing for an empty drawing', () => {
    expect(quote(drawing([])).total).toBe(0);
  });
});

describe('quote groups', () => {
  const quote = (d: Drawing) => priceQuote(takeoff(d, quartz), d, quartz);

  it('groups every line without changing any amount', () => {
    const island: Piece = { ...preset('island'), corners: { 'start-back': 'radius' }, cutouts: [cutout('prep', 0, 42, 1)] };
    const q = quote({ ...emptyDrawing(), pieces: [preset('l'), island], edgeProfile: 'ogee', tearOut: true });
    const groups = groupQuote(q);
    const lines = groups.flatMap((g) => g.lines);
    expect(lines.map((l) => l.key).sort()).toEqual(q.lines.map((l) => l.key).sort());
    expect(lines.reduce((s, l) => s + l.amount, 0)).toBe(q.total);
    expect(groups.map((g) => g.title)).toEqual(['Stone', 'Fabrication', 'Sinks and cutouts', 'Services']);
  });

  it('shows the minimum job charge under services', () => {
    const q = quote({ ...emptyDrawing(), pieces: [rect(30, 22)] });
    const services = groupQuote(q).find((g) => g.title === 'Services')!;
    expect(services.lines.at(-1)).toMatchObject({ key: 'minimum', amount: q.minimumAdjustment });
    expect(groupQuote(q).flatMap((g) => g.lines).reduce((s, l) => s + l.amount, 0)).toBe(q.total);
  });
});

describe('issues', () => {
  const issuesFor = (pieces: Piece[]) => findIssues(takeoff({ ...emptyDrawing(), pieces }, quartz));

  it('has none for a good drawing', () => {
    expect(issuesFor([preset('l'), preset('island')])).toEqual([]);
  });

  it('points at a sink too close to a corner, and the fix moves it clear', () => {
    const l = { ...preset('l'), cutouts: [cutout('undermount', 0, 90)] };
    const [issue] = issuesFor([l]);
    expect(issue.target).toEqual({ type: 'cutout', id: l.cutouts[0].id });
    expect(issue.message).toMatch(/too close/);
    const fixed = issue.fix!.apply(l);
    expect(issuesFor([fixed])).toEqual([]);
    expect(fixed.cutouts[0].offset).toBeLessThan(90);
  });

  it('offers to deepen a counter that is too shallow for its sink', () => {
    const shallow = rect(60, 16, { cutouts: [cutout('undermount', 0, 30)] });
    const [issue] = issuesFor([shallow]);
    expect(issue.message).toMatch(/doesn't fit/);
    expect(issuesFor([issue.fix!.apply(shallow)])).toEqual([]);
  });

  it('explains a broken shape and selects the counter', () => {
    const broken: Piece = { ...preset('l'), legs: [{ length: 120, depth: 25.5, turn: 90 }, { length: 20, depth: 25.5, turn: 0 }] };
    const [issue] = issuesFor([broken]);
    expect(issue.target).toEqual({ type: 'piece' });
    expect(issue.hint).toMatch(/longer/);
  });

  it('flags an island deeper than the slab', () => {
    expect(issuesFor([rect(96, 60)])[0].hint).toMatch(/jumbo/);
  });
});

describe('placement in the room', () => {
  const d = (pieces: Piece[]): Drawing => ({ ...emptyDrawing(), pieces });

  it('puts a placed counter where it was put, and lays the rest out to its right', () => {
    const run = { ...rect(96, 25.5), id: 'run', x: 0, y: 0 };
    const island = { ...preset('island'), id: 'island', x: 6, y: 67.5 };
    const loose = { ...rect(60, 25.5), id: 'loose' };
    const t = takeoff(d([run, island, loose]), quartz);
    expect(t.pieces[1].offset).toEqual({ x: 6, y: 67.5 });
    expect(t.pieces[2].offset.x).toBeGreaterThanOrEqual(96 + 36);
    expect(t.bounds).toEqual({ minX: 0, minY: 0, maxX: t.pieces[2].offset.x + 60, maxY: 67.5 + 42 });
  });

  it('measures the aisle between counters, edge to edge', () => {
    const run = { ...rect(96, 25.5), id: 'run', x: 0, y: 0 };
    const island = { ...preset('island'), id: 'island', x: 6, y: 25.5 + 42 };
    expect(nearestCounter(takeoff(d([run, island]), quartz), 'island')).toEqual({ name: 'Wall run', gap: 42 });
  });

  it("measures into an L's inside corner, not to its bounding box", () => {
    const l = { ...preset('l'), id: 'l', x: 0, y: 0 }; // front of leg 1 at y = 25.5, front of leg 2 at x = 94.5
    const island = { ...rect(40, 30), id: 'island', name: 'Island', x: 30, y: 60 };
    expect(nearestCounter(takeoff(d([l, island]), quartz), 'island')!.gap).toBeCloseTo(24.5); // 94.5 - 70
  });

  it('flags counters that overlap in the room', () => {
    const run = { ...rect(96, 25.5), id: 'run', x: 0, y: 0 };
    const island = { ...preset('island'), id: 'island', name: 'Island', x: 20, y: 10 };
    const [issue] = findIssues(takeoff(d([run, island]), quartz));
    expect(issue.message).toBe('Island overlaps Wall run.');
    expect(issue.target).toEqual({ type: 'piece' });
  });

  it('puts a new island in front of the counters with a 42″ aisle', () => {
    const run = { ...rect(120, 25.5), id: 'run', x: 0, y: 0 };
    const island = placeNew(preset('island'), takeoff(d([run]), quartz), 'island'); // 84 × 42
    expect(island.y).toBe(25.5 + 42);
    expect(island.x).toBe(60 - 42);
  });

  it('rotates a counter about its centre, so it stays put', () => {
    const island = { ...preset('island'), x: 100, y: 100 }; // 84 × 42, centre (142, 121)
    const turned = rotateInPlace(island);
    const b = buildPiece(turned).bounds;
    expect(turned.x! + (b.minX + b.maxX) / 2).toBeCloseTo(142);
    expect(turned.y! + (b.minY + b.maxY) / 2).toBeCloseTo(121);
  });

  it('pins every counter where it is drawn before anything moves', () => {
    const drawing = d([{ ...rect(96, 25.5), id: 'a' }, { ...rect(60, 25.5), id: 'b' }]);
    const t = takeoff(drawing, quartz);
    const pinned = pinAll(drawing, t);
    expect(pinned.pieces.map((p) => [p.x, p.y])).toEqual(t.pieces.map((p) => [p.offset.x, p.offset.y]));
    expect(takeoff(pinned, quartz).pieces.map((p) => p.offset)).toEqual(t.pieces.map((p) => p.offset));
  });
});

describe('viewport', () => {
  it('zooms about a point, keeping that point fixed', () => {
    const box = { x: 0, y: 0, w: 200, h: 100 };
    const z = zoomBox(box, 2, { x: 50, y: 50 });
    expect(z).toEqual({ x: 25, y: 25, w: 100, h: 50 });
    // The point sits at the same fraction of the view before and after
    expect((50 - z.x) / z.w).toBeCloseTo((50 - box.x) / box.w);
  });

  it('picks a round scale-bar length', () => {
    expect(scaleBarLength(30)).toEqual({ inches: 24, label: '2 ft' });
    expect(scaleBarLength(100)).toEqual({ inches: 96, label: '8 ft' });
    expect(scaleBarLength(3)).toEqual({ inches: 6, label: '6″' });
  });
});

describe('lengths', () => {
  it.each([
    ['120', 120],
    ['120.5', 120.5],
    ['120 1/2', 120.5],
    ['120-1/2', 120.5],
    ['120½', 120.5],
    ['25 ½″', 25.5],
    ["10'", 120],
    ['10\' 6"', 126],
    ["10'6", 126],
    ['3/4', 0.75],
  ])('reads %s', (text, inches) => expect(parseInches(text)).toBeCloseTo(inches));

  it.each(['', 'abc', '12/0', '1/'])('rejects %s', (text) => expect(parseInches(text)).toBeNull());

  it('writes fractions to the nearest eighth', () => {
    expect(formatInches(120.5)).toBe('120½″');
    expect(formatInches(25.5)).toBe('25½″');
    expect(formatInches(94.49)).toBe('94½″');
    expect(formatInches(0.375)).toBe('⅜″');
    expect(formatInches(96)).toBe('96″');
  });
});
