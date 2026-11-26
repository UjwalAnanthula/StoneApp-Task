import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { formatInches } from '../model/format';
import { apronNotches, buildPiece, type PieceGeometry, type Vec } from '../model/geometry';
import type { Material } from '../model/priceList';
import type { Takeoff } from '../model/quote';
import { stoneTile, tileInches } from '../visual/stone';
import { buildFixture, needsHole } from './fixtures';
import { at, box, cutoutPoint, slab } from './util';

/**
 * Builds the 3D scene from the takeoff, the same geometry the plan and the quote use. Nothing is
 * modelled twice: change the drawing and this is simply rebuilt.
 */

export const TOP = 36; // finished counter height
const THICKNESS = 1.25; // 3 cm slab
const TOE_KICK = 4;
const CABINET_DEPTH = 24;
const OVERHANG = 1.5;
const WALL_HEIGHT = 60;

const stoneTextures = new Map<string, THREE.Texture>();
function stoneTexture(material: Material) {
  let texture = stoneTextures.get(material.id);
  if (!texture) {
    texture = new THREE.CanvasTexture(stoneTile(material));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1 / tileInches(material), 1 / tileInches(material));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    stoneTextures.set(material.id, texture);
  }
  return texture;
}

/** The stone outline, with rounded/clipped corners and apron-sink notches. */
function outlineShape(g: PieceGeometry, o: Vec, notches: Record<string, Vec[]>): THREE.Shape {
  const shape = new THREE.Shape();
  g.corners.forEach((c, i) => {
    const start = c.kind === 'square' ? c.at : c.from;
    if (i === 0) shape.moveTo(start.x + o.x, start.y + o.y);
    else shape.lineTo(start.x + o.x, start.y + o.y);
    if (c.kind === 'radius') shape.quadraticCurveTo(c.at.x + o.x, c.at.y + o.y, c.to.x + o.x, c.to.y + o.y);
    else if (c.kind === 'clip') shape.lineTo(c.to.x + o.x, c.to.y + o.y);
    for (const p of notches[g.edges[i].id] ?? []) shape.lineTo(p.x + o.x, p.y + o.y);
  });
  shape.closePath();
  return shape;
}

function cutoutHole(c: Parameters<typeof cutoutPoint>[0], o: Vec): THREE.Path {
  const path = new THREE.Path();
  const w = c.type.width / 2;
  const d = c.type.depth / 2;
  if (c.type.shape === 'oval') {
    const p = cutoutPoint(c, 0, 0, o);
    path.absellipse(p.x, p.y, w, d, 0, Math.PI * 2, false, (c.angle * Math.PI) / 180);
  } else {
    const corners = [cutoutPoint(c, -w, -d, o), cutoutPoint(c, w, -d, o), cutoutPoint(c, w, d, o), cutoutPoint(c, -w, d, o)];
    path.moveTo(corners[0].x, corners[0].y);
    corners.slice(1).forEach((p) => path.lineTo(p.x, p.y));
    path.closePath();
  }
  return path;
}

function polygonShape(points: Vec[], o: Vec) {
  return new THREE.Shape(points.map((p) => new THREE.Vector2(p.x + o.x, p.y + o.y)));
}

/** A panel standing on an edge: backsplash (inside the edge) or wall (outside it). */
function panelOnEdge(a: Vec, b: Vec, outward: Vec, o: Vec, offset: number, bottom: number, height: number, thickness: number, material: THREE.Material) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const mid = { x: (a.x + b.x) / 2 + outward.x * offset, y: (a.y + b.y) / 2 + outward.y * offset };
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return box(length, height, thickness, material, at(mid, o, bottom + height / 2), angle);
}

function label(text: string, position: THREE.Vector3) {
  const el = document.createElement('div');
  el.className = 'dim-3d';
  el.textContent = text;
  const object = new CSS2DObject(el);
  object.position.copy(position);
  return object;
}

export interface Model {
  group: THREE.Group;
  /** Dimension labels, shown or hidden as a group. */
  labels: THREE.Group;
  bounds: THREE.Box3;
  /** Each counter's stone (for picking with the mouse) and its outline (shown when it's selected). */
  pieces: { id: string; stone: THREE.Mesh; outline: THREE.LineSegments }[];
}

export function buildModel(takeoff: Takeoff, material: Material, splashHeight: number): Model {
  const group = new THREE.Group();
  const content = new THREE.Group();
  const labels = new THREE.Group();
  group.add(content, labels);

  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(material), roughness: 0.3, metalness: 0.02 });
  // Cabinets and walls are context only, kept plain and quiet so the stone reads first.
  const cabinet = new THREE.MeshStandardMaterial({ color: '#a29d96', roughness: 0.85 });
  const toeKick = new THREE.MeshStandardMaterial({ color: '#5b5853', roughness: 0.95 });
  const wall = new THREE.MeshStandardMaterial({ color: '#d9dde1', roughness: 1, transparent: true, opacity: 0.28, depthWrite: false });
  const seamLine = new THREE.LineBasicMaterial({ color: '#8a3b12' });
  const outlineLine = new THREE.LineBasicMaterial({ color: '#2b4c66', depthTest: false, transparent: true, opacity: 0.9 });
  const pieces: Model['pieces'] = [];

  for (const placed of takeoff.pieces) {
    const { piece, geometry: g, offset: o } = placed;
    if (g.error) continue;

    // Stone: real openings for sinks and cooktops, and notches for apron sinks
    const shape = outlineShape(g, o, apronNotches(g, placed.cutouts));
    shape.holes.push(...placed.cutouts.filter(needsHole).map((c) => cutoutHole(c, o)));
    const stoneMesh = slab(shape, TOP, THICKNESS, stone, 0.12);
    stoneMesh.userData.pieceId = piece.id;
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(stoneMesh.geometry, 30), outlineLine);
    outline.visible = false;
    outline.renderOrder = 10;
    content.add(stoneMesh);
    group.add(outline);
    pieces.push({ id: piece.id, stone: stoneMesh, outline });

    // Cabinets for context: up to 24″ deep, set back by the overhang, on a recessed toe kick
    const cabinets = buildPiece({ ...piece, legs: piece.legs.map((l) => ({ ...l, depth: Math.min(CABINET_DEPTH, l.depth - OVERHANG) })) });
    const kick = buildPiece({ ...piece, legs: piece.legs.map((l) => ({ ...l, depth: Math.min(CABINET_DEPTH, l.depth - OVERHANG) - 3 })) });
    if (!cabinets.error) {
      content.add(slab(polygonShape(cabinets.polygon, o), TOP - THICKNESS, TOP - THICKNESS - TOE_KICK, cabinet));
    }
    if (!kick.error) content.add(slab(polygonShape(kick.polygon, o), TOE_KICK, TOE_KICK, toeKick));

    // Backsplash on the stone, translucent walls behind it, and a length on every edge
    for (const e of g.edges) {
      if (e.kind === 'splash') content.add(panelOnEdge(e.a, e.b, e.outward, o, -0.375, TOP, splashHeight, 0.75, stone));
      if (e.kind !== 'finished') {
        const w = panelOnEdge(e.a, e.b, e.outward, o, 1.5, 0, WALL_HEIGHT, 3, wall);
        w.castShadow = false;
        group.add(w);
      }
      const mid = { x: (e.a.x + e.b.x) / 2 + e.outward.x * 4, y: (e.a.y + e.b.y) / 2 + e.outward.y * 4 };
      labels.add(label(formatInches(e.length), at(mid, o, TOP + (e.kind === 'splash' ? splashHeight + 2 : 2))));
    }

    for (const c of placed.cutouts) content.add(buildFixture({ c, o, top: TOP, thickness: THICKNESS }));

    const seamPoints = placed.seams.flatMap((s) => [at(s.a, o, TOP + 0.02), at(s.b, o, TOP + 0.02)]);
    if (seamPoints.length) content.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seamPoints), seamLine));
  }

  const bounds = new THREE.Box3().setFromObject(content);

  // Floor and a 1 ft grid under everything
  if (!bounds.isEmpty()) {
    const center = bounds.getCenter(new THREE.Vector3());
    const span = Math.ceil((Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) + 240) / 12) * 12;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.MeshStandardMaterial({ color: '#e7e3dc', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, 0, center.z);
    floor.receiveShadow = true;
    const grid = new THREE.GridHelper(span, span / 12, '#d6d0c6', '#dcd7cf');
    grid.position.set(center.x, 0.05, center.z);
    group.add(floor, grid);
  }

  return { group, labels, bounds, pieces };
}
