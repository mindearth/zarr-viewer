import { describe, expect, it, vi } from "vitest";
import type { Texture } from "@luma.gl/core";
import {
  Colormap,
  COLORMAP_INDEX,
} from "@developmentseed/deck.gl-raster/gpu-modules";
import {
  AMBER_STOPS,
  appendCustomColormapRows,
  COLORMAP_NAMES,
  resolveColormapIndex,
  sampleColormapStops,
  SPRITE_ROW_COUNT,
} from "./custom-colormaps";
import {
  ApplyOpacityFade,
  OpacityFade,
  opacityFadeAlpha,
  PerBandLinearRescale,
  SqrtStretch,
} from "./shader-modules";
import { buildSingleBandRenderTile } from "./single-band-pipeline";
import type { MultiBandTileData } from "./shared-textures";
import { autoStatsFromGlobal, buildBandStats, type AutoStats } from "./stats";

const rgb = (row: Uint8ClampedArray, k: number) =>
  Array.from(row.slice(k * 4, k * 4 + 4));

describe("amber colormap", () => {
  const row = sampleColormapStops(AMBER_STOPS, 256);

  it("samples 256 RGBA entries from first to last stop", () => {
    expect(row.length).toBe(256 * 4);
    expect(rgb(row, 0)).toEqual([31, 14, 4, 255]);
    expect(rgb(row, 255)).toEqual([247, 209, 106, 255]);
  });

  it("interpolates linearly between stops", () => {
    // k=128 → x=0.50196, 1.96% of the way from 0.5 (201,142,43) to 0.6 (221,163,56).
    expect(rgb(row, 128)).toEqual([201, 142, 43, 255]);
    // k=51 → x=0.2 exactly → the 0.20 stop.
    expect(rgb(row, 51)).toEqual([123, 78, 20, 255]);
    // k=64 → x=0.25098, midway-ish between 0.2 (123,78,20) and 0.3 (151,99,28).
    expect(rgb(row, 64)).toEqual([137, 89, 24, 255]);
  });

  it("resolves to the row after the sprite, and is listed", () => {
    expect(resolveColormapIndex("amber")).toBe(SPRITE_ROW_COUNT);
    expect(resolveColormapIndex("AMBER")).toBe(SPRITE_ROW_COUNT);
    expect(resolveColormapIndex("viridis")).toBe(COLORMAP_INDEX.viridis);
    expect(resolveColormapIndex("nope")).toBeUndefined();
    expect(COLORMAP_NAMES).toContain("amber");
  });

  it("is appended as the last sprite row", () => {
    // jsdom has no ImageData; a minimal stand-in is enough here.
    class FakeImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    }
    vi.stubGlobal("ImageData", FakeImageData);
    const sprite = new FakeImageData(
      new Uint8ClampedArray(256 * 4 * SPRITE_ROW_COUNT),
      256,
      SPRITE_ROW_COUNT,
    ) as unknown as ImageData;
    const out = appendCustomColormapRows(sprite);
    expect(out.height).toBe(SPRITE_ROW_COUNT + 1);
    const last = out.data.slice(256 * 4 * SPRITE_ROW_COUNT);
    expect(Array.from(last)).toEqual(Array.from(row));
    vi.unstubAllGlobals();
  });
});

describe("opacity fade", () => {
  it("is clamp(t / F, 0, 1)", () => {
    // fade=0.15 on rescale=0,200 → full opacity from v=30.
    const t = (v: number) => (v - 0) / (200 - 0);
    expect(opacityFadeAlpha(t(-5), 0.15)).toBe(0);
    expect(opacityFadeAlpha(t(0), 0.15)).toBe(0);
    expect(opacityFadeAlpha(t(15), 0.15)).toBeCloseTo(0.5);
    expect(opacityFadeAlpha(t(30), 0.15)).toBeCloseTo(1);
    expect(opacityFadeAlpha(t(200), 0.15)).toBe(1);
    expect(opacityFadeAlpha(0.5, 1)).toBe(0.5);
  });

  const fakeTexture = {} as unknown as Texture;
  const data: MultiBandTileData = {
    bands: new Map([["1", { texture: fakeTexture, uvTransform: [0, 0, 1, 1] }]]),
    width: 1,
    height: 1,
    byteLength: 4,
    nodata: null,
    sampleScale: 1,
  };
  const base = {
    colormap: "amber",
    rescale: [0, 200] as [number, number],
    gamma: 1,
    stretch: "sqrt" as const,
    nodata: null,
    maskBelow: false,
    maskAbove: false,
  };
  type Mod = { module: unknown; props?: Record<string, unknown> };
  const pipe = (
    state: Omit<typeof base, "rescale"> & {
      rescale: [number, number] | null;
      fade?: number | null;
    },
    stats: AutoStats | null = null,
  ) =>
    buildSingleBandRenderTile(state, fakeTexture, stats)(data)
      .renderPipeline as Mod[];
  const idx = (p: Mod[], m: unknown) => p.findIndex((x) => x.module === m);

  it("adds nothing when fade is null", () => {
    const p = pipe({ ...base, fade: null });
    expect(idx(p, OpacityFade)).toBe(-1);
    expect(idx(p, ApplyOpacityFade)).toBe(-1);
  });

  it("captures after rescale, before stretch; applies after colormap", () => {
    const p = pipe({ ...base, fade: 0.15 });
    expect(idx(p, OpacityFade)).toBe(idx(p, PerBandLinearRescale) + 1);
    expect(idx(p, SqrtStretch)).toBeGreaterThan(idx(p, OpacityFade));
    expect(idx(p, ApplyOpacityFade)).toBe(idx(p, Colormap) + 1);
    expect(p[idx(p, OpacityFade)]!.props).toEqual({ fade: 0.15 });
    expect(p[idx(p, Colormap)]!.props!.colormapIndex).toBe(SPRITE_ROW_COUNT);
  });

  it("uses the auto range when no rescale is set, and skips with no range", () => {
    const stats = autoStatsFromGlobal(
      buildBandStats(new Float32Array([0, 100]), null)!,
    );
    const noRescale = { ...base, rescale: null, fade: 0.2 };
    expect(idx(pipe(noRescale, stats), OpacityFade)).toBeGreaterThan(-1);
    expect(idx(pipe(noRescale), OpacityFade)).toBe(-1);
  });
});
