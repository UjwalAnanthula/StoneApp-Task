/** View maths for the drawing: zooming about a point, and a round length for the scale bar. Units are inches. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const ZOOM_RANGE = [0.4, 10] as const;

/** Zooms `box` by `factor` (2 = twice as close) keeping the point `about` where it is on screen. */
export function zoomBox(box: Box, factor: number, about: { x: number; y: number }): Box {
  return {
    x: about.x - (about.x - box.x) / factor,
    y: about.y - (about.y - box.y) / factor,
    w: box.w / factor,
    h: box.h / factor,
  };
}

const SCALE_STEPS = [6, 12, 24, 48, 96, 192, 384];

/** The longest round length (6″, 1 ft, 2 ft, 4 ft…) that fits in `maxInches`. */
export function scaleBarLength(maxInches: number): { inches: number; label: string } {
  const inches = [...SCALE_STEPS].reverse().find((s) => s <= maxInches) ?? SCALE_STEPS[0];
  return { inches, label: inches < 12 ? `${inches}″` : `${inches / 12} ft` };
}
