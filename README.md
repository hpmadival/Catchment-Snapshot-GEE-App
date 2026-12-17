# ⛰️🌊 Catchment Snapshot

Water resources & catchment hydrology diagnostic for single catchments or side-by-side comparisons (`A vs B`): area, elevation & relief, slope, land cover, soil texture & hydrologic soil group (HSG), SCS-CN direct runoff & discharge, CHIRPS rainfall & daily extremes, OLS + Mann-Kendall / Sen's slope trends, ERA5-Land temperature & potential ET, MODIS actual ET & NDVI, water balance, and surface water.

## How to use

**Run it:** open **https://code.earthengine.google.com**, click **New → File**, paste everything from
[`gee/catchment-snapshot-app.js`](gee/catchment-snapshot-app.js), and press **Run**. The controls appear on the left of the map.

1. Choose **Single catchment** or **Compare two catchments (A vs B)**, then pick an area: click a river basin (with crosshair cursor), choose a district, draw a polygon, or load your own shapefile asset.
2. Choose the hydrometeorological period (default `2015` to `2024`).
3. Press **Run Hydrology Module**. Read the morphometry, water balance, SCS-CN runoff, and trend diagnostics, along with the charts and tables.
4. Switch active map layers and legends together from **Active map layer & legend** in the side panel or via the Layers box.
5. Press **Export engineering summary to Google Drive (CSV)** or **Export monthly & annual series to Google Drive (CSV)** and run the task from the **Tasks** tab.

## How it works

- **Terrain & relief:** Elevation, percentiles, relief, and slope come from `USGS/SRTMGL1_003` (30 m).
- **Land cover & soils:** Land cover shares come from `ESA/WorldCover/v200` (10 m); surface soil texture (`OpenLandMap`, 250 m) is mapped to hydrologic soil groups `A`–`D` and combined with land cover for an approximate NRCS TR-55 AMC II Curve Number (`CN`) and SCS-CN direct runoff estimate.
- **Rainfall, ET, temperature & greenness:** Monthly and annual precipitation (`UCSB-CHG/CHIRPS/DAILY`), actual ET (`MODIS/061/MOD16A2GF`), NDVI (`MODIS/061/MOD13Q1`), and 2 m air temperature / potential ET (`ECMWF/ERA5_LAND/MONTHLY_AGGR`) are summarized over the selected years, with annual rainfall anomalies and OLS + Mann-Kendall / Sen's slope trend tests.
- **Surface water:** Permanent/seasonal water occurrence is evaluated from `JRC/GSW1_4/GlobalSurfaceWater`.

## Limits to keep in mind

- MODIS evapotranspiration is a model estimate and can be masked over open water or urban pixels.
- SCS-CN direct runoff uses an AMC II lookup from global land cover and soil texture; calibrate against local stream gauge records and NBSS&LUP soil maps for engineering design.
- Trend tests require at least 3 years of data and describe statistical tendencies over the chosen window rather than causal attribution.

## Data used (Earth Engine catalog IDs)

- `USGS/SRTMGL1_003`
- `ESA/WorldCover/v200`
- `OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02`
- `UCSB-CHG/CHIRPS/DAILY`
- `MODIS/061/MOD16A2GF`
- `MODIS/061/MOD13Q1`
- `ECMWF/ERA5_LAND/MONTHLY_AGGR`
- `JRC/GSW1_4/GlobalSurfaceWater`
- `WWF/HydroSHEDS/v1/Basins`
- `FAO/GAUL/2015`

## Make a link to share

- **Code Editor link:** after pasting and saving the script, click **Get Link** at the top of the Code Editor.
- **Public app (no login needed):** in the Code Editor click **Apps → New App**, choose your Cloud project and publish.
- **Website:** in this repository open **Settings → Pages**, choose **Deploy from a branch**, branch **main**, folder **/docs**.

## Adding links later

Paste each new link in three places (they are all at the top of their files):

1. The `LINKS` list at the top of `gee/catchment-snapshot-app.js` (shows in the app's side panel).
2. The `LINKS` list at the bottom of `docs/index.html` (turns the grey button blue on the website).
3. Your repository links/notes in `README.md`.

## Folder guide

| Path | What it is |
|---|---|
| `gee/catchment-snapshot-app.js` | The Earth Engine app (paste into the Code Editor) |
| `docs/index.html` | The project web page for GitHub Pages |
| `README.md` | This page |

## Picking an area

Pick areas by clicking a river basin (HydroSHEDS), choosing a district (FAO GAUL 2015), drawing a polygon, or loading your own shapefile uploaded as an Earth Engine asset (`Assets` tab → `New` → `Shape files`).

## Data credits

See the dataset pages in the Earth Engine catalog for the full citation of each dataset listed above.
