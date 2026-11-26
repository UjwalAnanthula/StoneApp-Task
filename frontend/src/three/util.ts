import * as THREE from 'three';
import type { CutoutGeom, Vec } from '../model/geometry';

/** Plan (x, y) → world (x, height, y). Units are inches; y is up. */
export const at = (p: Vec, o: Vec, y: number) => new THREE.Vector3(p.x + o.x, y, p.y + o.y);

/** A point in a cutout's own frame (x along the counter, y toward the front), in plan coordinates. */
export function cutoutPoint(c: CutoutGeom, x: number, y: number, o: Vec): Vec {
  const a = (c.angle * Math.PI) / 180;
  return { x: c.center.x + o.x + x * Math.cos(a) - y * Math.sin(a), y: c.center.y + o.y + x * Math.sin(a) + y * Math.cos(a) };
}

/** A flat outline in plan coordinates, extruded downward from `top` by `thickness`. */
export function slab(shape: THREE.Shape, top: number, thickness: number, material: THREE.Material, bevel = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geometry.rotateX(Math.PI / 2); // shape x,y → world x,z; the extrusion goes down
  geometry.translate(0, top - bevel, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A rectangle in a cutout's frame, as a closed path in plan coordinates. */
export function cutoutRect(c: CutoutGeom, o: Vec, halfW: number, halfD: number, shiftY = 0, path: THREE.Path = new THREE.Path()) {
  const corners = [cutoutPoint(c, -halfW, shiftY - halfD, o), cutoutPoint(c, halfW, shiftY - halfD, o), cutoutPoint(c, halfW, shiftY + halfD, o), cutoutPoint(c, -halfW, shiftY + halfD, o)];
  path.moveTo(corners[0].x, corners[0].y);
  corners.slice(1).forEach((p) => path.lineTo(p.x, p.y));
  path.closePath();
  return path;
}

export function box(width: number, height: number, depth: number, material: THREE.Material, center: THREE.Vector3, angleDeg: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.copy(center);
  mesh.rotation.y = (-angleDeg * Math.PI) / 180;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
      o.geometry.dispose();
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      materials.forEach((m: THREE.Material) => m.dispose()); // textures are cached and kept
    }
  });
}
