import * as THREE from 'three';
import type { CutoutGeom, Vec } from '../model/geometry';
import { at, box, cutoutPoint, cutoutRect, slab } from './util';

/**
 * 3D fixtures, one builder per cutout type. Each is built from the cutout's own size and
 * position, so the model always matches the drawing and the price list.
 *
 * Adding a product later: give its entry an `asset` (a licensed GLB/glTF file served with the
 * app), load it with three's GLTFLoader, scale it to `type.width × type.depth` and place it at
 * the same anchor. The drawing, pricing and cutout geometry don't change.
 */

export type Mount = 'undermount' | 'drop-in' | 'apron' | 'cooktop';

export interface FixtureContext {
  c: CutoutGeom;
  /** Where the piece sits in the scene. */
  o: Vec;
  /** Finished counter height and stone thickness. */
  top: number;
  thickness: number;
}

interface FixtureSpec {
  mount: Mount;
  build: (ctx: FixtureContext) => THREE.Object3D;
}

const steel = () => new THREE.MeshStandardMaterial({ color: '#c3c8cd', roughness: 0.28, metalness: 0.8, side: THREE.BackSide });
const steelOut = () => new THREE.MeshStandardMaterial({ color: '#cfd3d7', roughness: 0.25, metalness: 0.8 });
const ceramic = (side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color: '#f4f3f0', roughness: 0.35, metalness: 0, side });
const chrome = () => new THREE.MeshStandardMaterial({ color: '#e6e9ec', roughness: 0.12, metalness: 0.95 });

/** An open bowl hanging under the counter: only the inside faces render, so it reads as a basin through the opening. */
function bowl(ctx: FixtureContext, width: number, depth: number, deep: number, material: THREE.Material, oval = false, shiftY = 0) {
  const { c, o, top, thickness } = ctx;
  const mesh = oval ? new THREE.Mesh(new THREE.CylinderGeometry(1, 1, deep, 48), material) : new THREE.Mesh(new THREE.BoxGeometry(width, deep, depth), material);
  if (oval) mesh.scale.set(width / 2, 1, depth / 2);
  const center = cutoutPoint(c, 0, shiftY, o);
  mesh.position.copy(at(center, { x: 0, y: 0 }, top - thickness - deep / 2 + 0.01));
  mesh.rotation.y = (-c.angle * Math.PI) / 180;
  mesh.receiveShadow = true;
  return mesh;
}

function drain(ctx: FixtureContext, deep: number) {
  const { c, o, top, thickness } = ctx;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), new THREE.MeshStandardMaterial({ color: '#8d9298', roughness: 0.4, metalness: 0.7 }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.copy(at(cutoutPoint(c, 0, 0, o), { x: 0, y: 0 }, top - thickness - deep + 0.05));
  return disc;
}

/** A faucet on the first hole, reaching over the sink, and small fittings on any others. */
function faucets(ctx: FixtureContext) {
  const { c, o, top } = ctx;
  const group = new THREE.Group();
  const sinkCenter = at(cutoutPoint(c, 0, 0, o), { x: 0, y: 0 }, top);
  c.holes.forEach((h, i) => {
    const base = at(h, o, top);
    const tall = i === 0 ? 12 : 3;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, tall, 20), chrome());
    post.position.set(base.x, top + tall / 2, base.z);
    post.castShadow = true;
    group.add(post);
    if (i > 0) return;
    const toward = new THREE.Vector3(sinkCenter.x - base.x, 0, sinkCenter.z - base.z);
    const reach = Math.max(4, toward.length() * 0.9);
    const dir = toward.normalize();
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, reach, 16), chrome());
    spout.position.set(base.x + (dir.x * reach) / 2, top + tall - 0.45, base.z + (dir.z * reach) / 2);
    spout.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    spout.castShadow = true;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 2, 16), chrome());
    nozzle.position.set(base.x + dir.x * reach, top + tall - 1.4, base.z + dir.z * reach);
    group.add(spout, nozzle);
  });
  return group;
}

const undermount = (deep: number): FixtureSpec => ({
  mount: 'undermount',
  build: (ctx) => {
    const t = ctx.c.type;
    return new THREE.Group().add(bowl(ctx, t.width - 0.3, t.depth - 0.3, deep, steel()), drain(ctx, deep), faucets(ctx));
  },
});

export const FIXTURES: Record<string, FixtureSpec> = {
  undermount: undermount(9),
  prep: undermount(7),

  // Sits in the opening with its rim resting on the stone.
  dropin: {
    mount: 'drop-in',
    build: (ctx) => {
      const { c, o, top } = ctx;
      const t = c.type;
      const rimShape = new THREE.Shape();
      cutoutRect(c, o, t.width / 2 + 1, t.depth / 2 + 1, 0, rimShape);
      rimShape.holes.push(cutoutRect(c, o, t.width / 2 - 1, t.depth / 2 - 1));
      const rim = slab(rimShape, top + 0.3, 0.3, steelOut(), 0.08);
      return new THREE.Group().add(rim, bowl(ctx, t.width - 2, t.depth - 2, 9, steel()), drain(ctx, 9), faucets(ctx));
    },
  },

  // Fireclay apron-front sink: the stone is notched around it and its front face is exposed.
  farmhouse: {
    mount: 'apron',
    build: (ctx) => {
      const { c, o, top } = ctx;
      const t = c.type;
      const height = 10;
      const sinkTop = top - 0.15;
      const group = new THREE.Group();
      const apron = box(t.width, height, 0.9, ceramic(), at(cutoutPoint(c, 0, t.depth / 2 - 0.45, o), { x: 0, y: 0 }, sinkTop - height / 2), c.angle);
      const rimShape = new THREE.Shape();
      cutoutRect(c, o, t.width / 2, t.depth / 2, 0, rimShape);
      rimShape.holes.push(cutoutRect(c, o, t.width / 2 - 1.1, t.depth / 2 - 1.1, -0.2));
      const rim = slab(rimShape, sinkTop, 0.6, ceramic());
      const basin = bowl({ ...ctx, top: sinkTop + ctx.thickness - 0.6 }, t.width - 2.2, t.depth - 2.2, height - 1, ceramic(THREE.BackSide), false, -0.2);
      group.add(apron, rim, basin, drain({ ...ctx, top: sinkTop + ctx.thickness - 0.6 }, height - 1), faucets(ctx));
      return group;
    },
  },

  vanity: {
    mount: 'undermount',
    build: (ctx) => {
      const t = ctx.c.type;
      return new THREE.Group().add(bowl(ctx, t.width - 0.3, t.depth - 0.3, 6, ceramic(THREE.BackSide), true), drain(ctx, 6), faucets(ctx));
    },
  },

  // Glass top resting on the stone, with burner rings.
  cooktop: {
    mount: 'cooktop',
    build: (ctx) => {
      const { c, o, top } = ctx;
      const t = c.type;
      const group = new THREE.Group();
      const glass = new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.08, metalness: 0.4 });
      group.add(box(t.width + 1, 0.25, t.depth + 1, glass, at(cutoutPoint(c, 0, 0, o), { x: 0, y: 0 }, top + 0.13), c.angle));
      const ring = new THREE.MeshStandardMaterial({ color: '#6b7178', roughness: 0.5 });
      for (const [x, y, r] of [
        [-7, -5, 4],
        [7, -5, 3],
        [-7, 5, 3],
        [7, 5, 4],
      ]) {
        const mesh = new THREE.Mesh(new THREE.RingGeometry(r - 0.3, r, 48), ring);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.copy(at(cutoutPoint(c, x, y, o), { x: 0, y: 0 }, top + 0.27));
        group.add(mesh);
      }
      return group;
    },
  },
};

export function buildFixture(ctx: FixtureContext): THREE.Object3D {
  return (FIXTURES[ctx.c.type.id] ?? FIXTURES.undermount).build(ctx);
}

/** Whether the stone gets a hole for this fixture (an apron sink is notched into the outline instead). */
export const needsHole = (c: CutoutGeom) => !c.type.frontOpen;
