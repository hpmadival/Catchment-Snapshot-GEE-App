# Catchment Snapshot

One-page summary of any catchment: area, elevation, slope, land cover, soil group, rainfall, evapotranspiration, NDVI and surface water.

## Quick links

| What | Link |
|---|---|
| Code Editor script | *(add link here)* |
| Public app | *(add link here)* |
| Website (GitHub Pages) | *(add link here)* |
| GitHub repository | *(add link here)* |
| Paper or report | *(add link here)* |

## How to use

**Run it:** open **https://code.earthengine.google.com**, click **New → File**, paste everything from
[`gee/catchment-snapshot-app.js`](gee/catchment-snapshot-app.js), and press **Run**. The controls appear on the left of the map.

1. Pick an area: click a river basin, choose a district, draw a polygon, or load your own shapefile asset.
2. Choose the climate period (default 2015 to 2024).
3. Press **Make snapshot**. Read the numbers, the monthly climate chart and the land cover and soil tables.
4. Switch on extra map layers (elevation, slope, soil group, rainfall) in the Layers box.
5. Press **Export summary table** to save the numbers as a CSV in Google Drive.

## How it works

- Elevation and slope come from the SRTM 30 m elevation model.
- Land cover shares come from ESA WorldCover 2021 (10 m).
- Soil texture at the surface (OpenLandMap, 250 m) is turned into hydrologic soil groups A to D.
- Monthly rainfall (CHIRPS), evapotranspiration (MODIS MOD16A2GF) and greenness (MODIS NDVI) are averaged for each calendar month over the chosen years.
- Surface water is land that was water at least half of the time from 1984 to 2021 (JRC Global Surface Water).

## Limits to keep in mind

- MODIS evapotranspiration is a model estimate and is missing over water and towns.
- Monthly evapotranspiration is approximate, because 8-day MODIS periods can cross month boundaries.
- OpenLandMap soil is a 250 m prediction, so check it against local soil maps (NBSS&LUP) for design work.

## Data used (Earth Engine catalog IDs)

- `USGS/SRTMGL1_003`
- `ESA/WorldCover/v200`
- `OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02`
- `UCSB-CHG/CHIRPS/DAILY`
- `MODIS/061/MOD16A2GF`
- `MODIS/061/MOD13Q1`
- `JRC/GSW1_4/GlobalSurfaceWater`
- `WWF/HydroSHEDS/v1/Basins`
- `FAO/GAUL/2015`

## Make a link to share

- **Code Editor link:** after pasting and saving the script, click **Get Link** at the top of the Code Editor.
- **Public app (no login needed):** in the Code Editor click **Apps → New App**, choose your Cloud project and publish.
- **Website:** in this repository open **Settings → Pages**, choose **Deploy from a branch**, branch **main**, folder **/docs**.

## Adding links later

Paste each new link in three places (they are all at the top of their files):

1. The **Quick links** table in this README.
2. The `LINKS` list at the top of `gee/catchment-snapshot-app.js` (shows in the app's side panel).
3. The `LINKS` list at the bottom of `docs/index.html` (turns the grey button blue on the website).

## Folder guide

| Path | What it is |
|---|---|
| `gee/catchment-snapshot-app.js` | The Earth Engine app (paste into the Code Editor) |
| `docs/index.html` | The project web page for GitHub Pages |
| `README.md` | This page |

## Picking an area

Every app picks its area the same way: click a river basin (HydroSHEDS), choose a district (FAO GAUL 2015),
draw a polygon, or load your own shapefile uploaded as an Earth Engine asset (Assets tab → New → Shape files).

## Data credits

See the dataset pages in the Earth Engine catalog for the full citation of each dataset listed above.
