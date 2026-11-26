import type { Material } from '../model/priceList';

/**
 * Procedural stone surfaces, drawn on a canvas. One painter feeds the material swatches, the plan
 * fill and the 3D texture, so they always match. Purely visual: prices come from the price list.
 *
 * To use real photographs later, give a material an image and draw that here instead; nothing
 * else needs to change.
 */

/** How many inches of stone one texture tile represents. */
export function tileInches(material: Material): number {
  return material.family === 'Marble' || material.family === 'Quartzite' ? 110 : 36;
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tiles = new Map<string, HTMLCanvasElement>();

/** A seamless-enough 512px tile of the material's surface. Cached per material. */
export function stoneTile(material: Material): HTMLCanvasElement {
  const cached = tiles.get(material.id);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = random([...material.id].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7));
  ctx.fillStyle = material.color;
  ctx.fillRect(0, 0, size, size);

  const speckle = (count: number, maxRadius: number, colors: string[]) => {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 0.4 + rand() * maxRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (material.family === 'Granite') {
    const dark = material.id === 'granite-3' ? 0.7 : 0.5;
    speckle(9500, 2.3, [`rgba(35,30,28,${dark})`, 'rgba(255,255,255,0.45)', 'rgba(115,95,80,0.45)', 'rgba(15,15,15,0.35)']);
  } else if (material.family === 'Quartz') {
    speckle(5000, 1.1, ['rgba(120,118,115,0.2)', 'rgba(255,255,255,0.5)', 'rgba(80,80,80,0.13)']);
  } else {
    // Marble and quartzite: soft veins across a large tile
    speckle(1500, 1, ['rgba(140,140,145,0.14)']);
    for (let v = 0; v < 9; v++) {
      ctx.strokeStyle = `rgba(105,105,112,${0.14 + rand() * 0.24})`;
      ctx.lineWidth = 0.6 + rand() * 2.4;
      ctx.beginPath();
      let x = rand() * size;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        const nx = x + (rand() - 0.5) * 120;
        const ny = y + 30 + rand() * 60;
        ctx.quadraticCurveTo(x + (rand() - 0.5) * 80, (y + ny) / 2, nx, ny);
        x = nx;
        y = ny;
      }
      ctx.stroke();
    }
  }

  tiles.set(material.id, canvas);
  return canvas;
}

const swatches = new Map<string, string>();

/** A small image of the material, as a data URL for swatches and the plan fill. */
export function stoneSwatch(material: Material): string {
  const cached = swatches.get(material.id);
  if (cached) return cached;
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.drawImage(stoneTile(material), 0, 0, size, size);
  const url = canvas.toDataURL('image/png');
  swatches.set(material.id, url);
  return url;
}
