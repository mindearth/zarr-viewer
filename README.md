# zarr-viewer (MindEarth fork)

Live: <https://mindearth.github.io/zarr-viewer/>

This is MindEarth's fork of
[source-cooperative/zarr-viewer](https://github.com/source-cooperative/zarr-viewer),
a browser-only viewer for GeoZarr / Zarr raster datasets. It is built on MapLibre,
deck.gl and
[`@developmentseed/deck.gl-zarr`](https://www.npmjs.com/package/@developmentseed/deck.gl-zarr),
and reads plain HTTP Zarr (v2 and v3) as well as
[Icechunk](https://icechunk.io/) stores. For how the upstream viewer works
(profiles, URL params, bundled examples), see the upstream README. This page
lists only what the fork changes.

## Changes from upstream

### `rgb-multiscale` profile

New profile for RGB(A) composites stored as GeoZarr multiscale pyramids. It
matches an int8/uint8 variable shaped `[..., band, y, x]` with 3 bands (RGB)
or 4 bands (RGBA, the 4th band is alpha), based on dtype and shape only, never
on variable or band names. Select it with `?p=rgb-multiscale`.

- For RGBA stores it reads only R, G and B, and derives alpha as
  `(r|g|b) != 0`. This saves one band request per tile.
- It loads tiles one pyramid level coarser than the screen resolution
  (`tileLodScale` 0.5 on `ReportingZarrLayer`), which means fewer requests.
- Code: `src/zarr/profiles/rgb-multiscale/`.

### `amber` colormap

`?colormap=amber` is the MindEarth night-lights ramp, from dark amber to warm
white. It is not part of the deck.gl-raster colormap sprite. The app builds it
from its colour stops at load time and adds it to the sprite as an extra row
(`src/render/custom-colormaps.ts`). It is listed in the colormap pickers and
also works in the CPU-coloured profiles (image, unstructured-grid).

### `fade` opacity fade-in

`?fade=F` (0 < F ≤ 1, off by default) is for the colormapped profiles
(`scalar-grid`, `multiscale-grid`). Opacity rises from 0 to 1 over the first
fraction F of the scale window:

```
t     = (v - lo) / (hi - lo)     # [lo, hi] = rescale=lo,hi, else the auto range
alpha = clamp(t / F, 0, 1)       # applied before stretch / gamma
```

For example, `rescale=0,200&fade=0.15` is transparent at v ≤ 0, 50% opaque at
v = 15 and fully opaque from v = 30, so the basemap shows through dim pixels.

- NaN/nodata pixels and pixels removed by `mask_below` / `mask_above` stay
  fully transparent.
- Values outside (0, 1] are ignored.
- It can also be set from the Styling panel, with the "Fade in low end"
  checkbox.
- It is not applied in the scalar-grid preloaded time-slider path (texture
  array).

Example with the SUPR night-lights dataset:

```
?url=https://data.source.coop/mindearth/supr-ntl/supr-ntl-world-2025.zarr&colormap=amber&rescale=0,200&fade=0.15&basemap=dark
```

### Deploy

`.github/workflows/deploy.yml` publishes to GitHub Pages on every push to
`main` or `rgb-composite-multiscale`. It can also be started by hand
(`workflow_dispatch`) on any branch.

## Remotes

- `origin`: `mindearth/zarr-viewer` (this fork)
- `upstream`: `source-cooperative/zarr-viewer`, the original. Sync with
  `git fetch upstream` and then rebase or merge `upstream/main`.

## Development

```sh
pnpm install
pnpm dev
```

`pnpm test` runs the vitest suite. `pnpm build` runs `tsc` and the Vite build.
