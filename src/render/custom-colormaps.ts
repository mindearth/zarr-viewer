import { COLORMAP_INDEX } from "@developmentseed/deck.gl-raster/gpu-modules";

/** One stop of a piecewise-linear colour ramp: position in [0, 1] → RGB. */
export type ColormapStop = [position: number, rgb: [number, number, number]];

/** MindEarth night-lights ramp, amber to white. */
export const AMBER_STOPS: ColormapStop[] = [
  [0.0, [31, 14, 4]],
  [0.02, [43, 21, 5]],
  [0.04, [55, 29, 7]],
  [0.07, [71, 41, 9]],
  [0.1, [87, 52, 12]],
  [0.15, [107, 67, 16]],
  [0.2, [123, 78, 20]],
  [0.3, [151, 99, 28]],
  [0.4, [177, 121, 33]],
  [0.5, [201, 142, 43]],
  [0.6, [221, 163, 56]],
  [0.7, [234, 181, 72]],
  [0.8, [242, 197, 88]],
  [0.9, [246, 207, 102]],
  [1.0, [247, 209, 106]],
];

/** Colormaps the app defines on top of the deck.gl-raster sprite. Each one is
 * appended to the decoded sprite as one extra 256×1 row, in this order. */
export const CUSTOM_COLORMAPS: Record<string, ColormapStop[]> = {
  amber: AMBER_STOPS,
};

/** Rows in the shipped `colormaps.png` (custom rows are not in the PNG). */
export const SPRITE_ROW_COUNT = Object.keys(COLORMAP_INDEX).length;

/** Sprite rows plus the custom rows → name to row index. */
export const EXTENDED_COLORMAP_INDEX: Record<string, number> = {
  ...(COLORMAP_INDEX as Record<string, number>),
  ...Object.fromEntries(
    Object.keys(CUSTOM_COLORMAPS).map((name, i) => [name, SPRITE_ROW_COUNT + i]),
  ),
};

/** All colormap names (sprite + custom), sorted, for pickers. */
export const COLORMAP_NAMES = Object.keys(EXTENDED_COLORMAP_INDEX).sort();

/** Row index for a colormap name (case-insensitive), or `undefined`. */
export function resolveColormapIndex(name: string): number | undefined {
  return EXTENDED_COLORMAP_INDEX[name.toLowerCase()];
}

/** Sample a stop list at `n` evenly spaced points (linear interpolation) into
 * an RGBA byte row (alpha 255). */
export function sampleColormapStops(
  stops: ColormapStop[],
  n = 256,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * 4);
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const x = n === 1 ? 0 : k / (n - 1);
    while (seg < stops.length - 2 && x > stops[seg + 1]![0]) seg++;
    const [p0, c0] = stops[seg]!;
    const [p1, c1] = stops[Math.min(seg + 1, stops.length - 1)]!;
    const f = p1 > p0 ? Math.min(1, Math.max(0, (x - p0) / (p1 - p0))) : 0;
    for (let c = 0; c < 3; c++) {
      out[k * 4 + c] = Math.round(c0[c]! + (c1[c]! - c0[c]!) * f);
    }
    out[k * 4 + 3] = 255;
  }
  return out;
}

/** Return a copy of a decoded 256-wide sprite with one row appended per
 * {@link CUSTOM_COLORMAPS} entry, so their row indices match
 * {@link EXTENDED_COLORMAP_INDEX}. */
export function appendCustomColormapRows(sprite: ImageData): ImageData {
  const names = Object.keys(CUSTOM_COLORMAPS);
  const rowBytes = sprite.width * 4;
  const data = new Uint8ClampedArray(rowBytes * (sprite.height + names.length));
  data.set(sprite.data);
  names.forEach((name, i) => {
    data.set(
      sampleColormapStops(CUSTOM_COLORMAPS[name]!, sprite.width),
      rowBytes * (sprite.height + i),
    );
  });
  return new ImageData(data, sprite.width, sprite.height + names.length);
}

/** CSS gradient for a custom colormap (picker swatches can't use the sprite
 * PNG for rows that only exist in memory), or `undefined`. */
export function customColormapCss(name: string): string | undefined {
  const stops = CUSTOM_COLORMAPS[name];
  if (!stops) return undefined;
  const parts = stops.map(
    ([p, [r, g, b]]) => `rgb(${r},${g},${b}) ${+(p * 100).toFixed(2)}%`,
  );
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
