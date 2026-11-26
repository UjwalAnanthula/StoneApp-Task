/**
 * The shop's price list.
 *
 * Every shop sets its own numbers, so these are defaults picked from the middle of
 * published US ranges (late 2026), not one shop's real prices. Sources:
 *  - Material per sq ft, installed:   https://homeguide.com/costs/granite-countertops-cost
 *  - Edges per lin ft, cutouts each:  https://www.stonify.io/industry-knowledge/pricing-add-ons
 *                                     https://slabwise.com/pricing/quartz-countertop-cost
 *  - Radius corners, seams, tear-out: https://slabwise.com/guides/what-is-a-radius-countertop-and-what-does-it-cost-to-fabricate
 *                                     https://www.inchcalculator.com/new-countertop-cost-guide/
 *  - How quoting tools structure it:  https://countergohelp.moraware.com/article/1216-how-sq-footage-is-calculated
 *  - Slab sizes:                      https://www.cambriausa.com/cambria-style/blog/what-to-know-about-quartz-surface-seams
 */

export interface Slab {
  /** Longest piece that can be cut from one slab, inches. */
  length: number;
  /** Deepest piece that can be cut from one slab, inches. */
  width: number;
}

export interface Material {
  id: string;
  family: string;
  name: string;
  /** Installed price per sq ft of countertop: material, fabrication, a standard edge and install. */
  pricePerSqft: number;
  slab: Slab;
  /** Fill colour for the drawing. */
  color: string;
}

// Natural stone slabs vary a lot; these are typical usable sizes. Engineered quartz comes in
// standard (about 120" x 55") and jumbo (about 130" x 65") sizes.
const GRANITE_SLAB: Slab = { length: 112, width: 66 };
const QUARTZ_SLAB: Slab = { length: 119, width: 54 };
const QUARTZ_JUMBO: Slab = { length: 129, width: 64 };

export const MATERIALS: Material[] = [
  { id: 'granite-1', family: 'Granite', name: 'Granite · Level 1', pricePerSqft: 50, slab: GRANITE_SLAB, color: '#d9d4cc' },
  { id: 'granite-2', family: 'Granite', name: 'Granite · Level 2', pricePerSqft: 65, slab: GRANITE_SLAB, color: '#cfc6bb' },
  { id: 'granite-3', family: 'Granite', name: 'Granite · Level 3 (exotic)', pricePerSqft: 85, slab: GRANITE_SLAB, color: '#c3b8ab' },
  { id: 'quartz-1', family: 'Quartz', name: 'Quartz · Group A', pricePerSqft: 60, slab: QUARTZ_SLAB, color: '#e6e4df' },
  { id: 'quartz-2', family: 'Quartz', name: 'Quartz · Group B', pricePerSqft: 75, slab: QUARTZ_SLAB, color: '#e9e7e3' },
  { id: 'quartz-3', family: 'Quartz', name: 'Quartz · Group C (jumbo slab)', pricePerSqft: 95, slab: QUARTZ_JUMBO, color: '#eeedea' },
  { id: 'marble', family: 'Marble', name: 'Marble', pricePerSqft: 80, slab: { length: 108, width: 64 }, color: '#ecebe8' },
  { id: 'quartzite', family: 'Quartzite', name: 'Quartzite', pricePerSqft: 110, slab: { length: 120, width: 70 }, color: '#dedad3' },
];

/** Finds a material by id, falling back by family for jobs saved with just "Granite", "Quartz"… */
export function findMaterial(idOrName: string): Material {
  return (
    MATERIALS.find((m) => m.id === idOrName) ??
    MATERIALS.find((m) => m.family.toLowerCase() === idOrName.toLowerCase()) ??
    MATERIALS[0]
  );
}

export interface EdgeProfile {
  id: string;
  name: string;
  /** Upcharge per linear foot of finished edge. 0 = included in the sq ft price. */
  pricePerLf: number;
}

export const EDGE_PROFILES: EdgeProfile[] = [
  { id: 'eased', name: 'Eased (square)', pricePerLf: 0 },
  { id: 'pencil', name: 'Pencil round', pricePerLf: 0 },
  { id: 'bevel', name: 'Bevel', pricePerLf: 8 },
  { id: 'half-bullnose', name: 'Half bullnose', pricePerLf: 12 },
  { id: 'full-bullnose', name: 'Full bullnose', pricePerLf: 18 },
  { id: 'ogee', name: 'Ogee', pricePerLf: 25 },
  { id: 'dupont', name: 'Dupont', pricePerLf: 30 },
  { id: 'mitered', name: 'Mitered apron (thick look)', pricePerLf: 45 },
];

export const findEdgeProfile = (id: string) => EDGE_PROFILES.find((p) => p.id === id) ?? EDGE_PROFILES[0];

export interface CutoutType {
  id: string;
  name: string;
  price: number;
  /** Cutout size: along the counter, and front to back. */
  width: number;
  depth: number;
  shape: 'rect' | 'oval';
  /** Has faucet holes drilled behind it. */
  sink: boolean;
  /** Apron-front sinks replace the stone at the front edge. */
  frontOpen?: boolean;
}

export const CUTOUT_TYPES: CutoutType[] = [
  { id: 'undermount', name: 'Undermount sink', price: 250, width: 30, depth: 18, shape: 'rect', sink: true },
  { id: 'farmhouse', name: 'Farmhouse (apron) sink', price: 400, width: 33, depth: 20, shape: 'rect', sink: true, frontOpen: true },
  { id: 'dropin', name: 'Drop-in sink', price: 125, width: 33, depth: 20, shape: 'rect', sink: true },
  { id: 'prep', name: 'Bar / prep sink', price: 175, width: 15, depth: 15, shape: 'rect', sink: true },
  { id: 'vanity', name: 'Vanity sink (oval)', price: 175, width: 17, depth: 14, shape: 'oval', sink: true },
  { id: 'cooktop', name: 'Cooktop', price: 150, width: 30, depth: 20, shape: 'rect', sink: false },
];

export const findCutoutType = (id: string) => CUTOUT_TYPES.find((c) => c.id === id) ?? CUTOUT_TYPES[0];

export const SPLASH_HEIGHTS = [
  { height: 4, name: '4″ standard' },
  { height: 6, name: '6″' },
  { height: 18, name: 'Full height (18″)' },
];

export const PRICES = {
  faucetHole: 40,
  radiusCorner: 75,
  clipCorner: 40,
  /** Per seam. Many shops build this into the sq ft price; set it to 0 if so. */
  seam: 100,
  /** Per sq ft of old countertop removed and hauled away. */
  tearOutPerSqft: 10,
  /** Small jobs still need a template visit, a slab and an install crew. */
  minimumJob: 750,
};
