/*
 * Catchment Snapshot
 * ------------------
 * One-page summary of any catchment: area, elevation, slope, land cover, soil group, rainfall, evapotranspiration, NDVI and surface water.
 *
 * Links:
 *   Code Editor script:        (add link here)
 *   Public app:                (add link here)
 *   Website (GitHub Pages):    (add link here)
 *   GitHub repository:         (add link here)
 *   Paper or report:           (add link here)
 *
 * How to use: open https://code.earthengine.google.com, paste this whole file into a new script,
 * and press Run. The controls appear on the left of the map.
 */

// Links shown at the bottom of the side panel. Paste a link between the quotes and it appears.
var LINKS = [
  {label: "Open this script in the Earth Engine Code Editor", url: ""},
  {label: "Open the public app (no login needed)", url: ""},
  {label: "Website", url: ""},
  {label: "Source code on GitHub", url: ""},
  {label: "Paper or report", url: ""}
];

// ===========================================================================
// SHARED HELPERS (the same block is in every app of this collection)
// ===========================================================================
var TEXT = {
  title: {fontSize: '20px', fontWeight: 'bold', margin: '6px 8px 2px 8px'},
  small: {fontSize: '12px', color: '#555555', margin: '2px 8px'},
  section: {fontWeight: 'bold', margin: '12px 8px 2px 8px'},
  result: {fontSize: '12px', margin: '2px 8px', whiteSpace: 'pre'},
  warn: {fontSize: '12px', color: '#b35900', margin: '4px 8px'}
};

var panel = ui.Panel({style: {width: '450px', padding: '6px'}});
ui.root.insert(0, panel);

function addTitle(title, description) {
  panel.add(ui.Label(title, TEXT.title));
  panel.add(ui.Label(description, TEXT.small));
}
function addSection(text) { panel.add(ui.Label(text, TEXT.section)); }
function addNote(text) { panel.add(ui.Label(text, TEXT.small)); }
function row(widgets) { return ui.Panel(widgets, ui.Panel.Layout.flow('horizontal')); }

function addLinks() {
  var shown = LINKS.filter(function (l) { return l.url; });
  if (shown.length === 0) { return; }
  addSection('Links');
  shown.forEach(function (l) {
    panel.add(ui.Label(l.label, {fontSize: '12px', margin: '2px 8px'}, l.url));
  });
}

function fmt(n, d) {
  if (n === null || n === undefined || isNaN(n)) { return '-'; }
  return Number(n).toFixed(d === undefined ? 1 : d);
}

// Legend in the bottom-left corner of the map
var legendHolder = ui.Panel({style: {position: 'bottom-left', padding: '6px 8px'}});
Map.add(legendHolder);
legendHolder.style().set('shown', false);

function setLegendClasses(title, names, colors) {
  legendHolder.clear();
  legendHolder.add(ui.Label(title, {fontWeight: 'bold', fontSize: '12px', margin: '0 0 4px 0'}));
  names.forEach(function (name, i) {
    legendHolder.add(row([
      ui.Label('', {backgroundColor: '#' + colors[i], padding: '7px', margin: '2px 6px 2px 0'}),
      ui.Label(name, {fontSize: '11px', margin: '2px 0'})
    ]));
  });
  legendHolder.style().set('shown', true);
}

function setLegendRamp(title, palette, min, max) {
  legendHolder.clear();
  legendHolder.add(ui.Label(title, {fontWeight: 'bold', fontSize: '12px', margin: '0 0 4px 0'}));
  var bar = ui.Thumbnail({
    image: ee.Image.pixelLonLat().select(0),
    params: {bbox: [0, 0, 1, 0.1], dimensions: '180x12', format: 'png', min: 0, max: 1, palette: palette},
    style: {margin: '0'}
  });
  legendHolder.add(bar);
  legendHolder.add(row([
    ui.Label(String(min), {fontSize: '11px', margin: '2px 0'}),
    ui.Label(String(max), {fontSize: '11px', margin: '2px 0 0 140px'})
  ]));
  legendHolder.style().set('shown', true);
}

function removeLayerByName(name) {
  var layers = Map.layers();
  for (var i = layers.length() - 1; i >= 0; i--) {
    if (layers.get(i).getName() === name) { layers.remove(layers.get(i)); }
  }
}

function outlineLayer(geom, name) {
  return Map.addLayer(
    ee.FeatureCollection([ee.Feature(geom)]).style({color: 'ff0000', fillColor: '00000000', width: 2}),
    {}, name || 'Selected area');
}

// ---------------------------------------------------------------------------
// Area picker: river basin (click), district, drawn polygon, uploaded asset,
// or (optionally) a single point.
// ---------------------------------------------------------------------------
function makeAreaPicker(opts) {
  opts = opts || {};
  var BASIN = 'Click the map to pick a river basin';
  var DISTRICT = 'Pick a district';
  var DRAW = 'Draw my own area';
  var ASSET = 'Use my uploaded shapefile (asset)';
  var POINT = 'Click the map to pick a point (for example a rain gauge)';
  var modes = [BASIN, DISTRICT, DRAW, ASSET];
  if (opts.allowPoint) { modes.push(POINT); }

  var picked = {geometry: null, name: '', isPoint: false};
  var listeners = [];
  var box = ui.Panel();
  var modeSelect = ui.Select({items: modes, value: opts.startWithDistrict ? DISTRICT : BASIN,
    style: {stretch: 'horizontal'}});
  var options = ui.Panel();
  var info = ui.Label('', TEXT.small);
  box.add(modeSelect);
  box.add(options);
  box.add(info);

  var levelSelect = ui.Select({
    items: ['Level 5 (very large)', 'Level 6 (large)', 'Level 7 (medium)', 'Level 8 (small)', 'Level 9 (very small)'],
    value: 'Level 7 (medium)'
  });
  var stateSelect = ui.Select({placeholder: 'Loading states...', style: {width: '190px'}});
  var districtSelect = ui.Select({placeholder: 'Pick a state first', style: {width: '190px'}});
  var assetBox = ui.Textbox({placeholder: 'projects/my-project/assets/my-catchment', style: {stretch: 'horizontal'}});
  var assetButton = ui.Button('Load');

  var gaul1 = ee.FeatureCollection('FAO/GAUL/2015/level1').filter(ee.Filter.eq('ADM0_NAME', 'India'));
  var gaul2 = ee.FeatureCollection('FAO/GAUL/2015/level2').filter(ee.Filter.eq('ADM0_NAME', 'India'));
  gaul1.aggregate_array('ADM1_NAME').distinct().sort().evaluate(function (list) {
    stateSelect.items().reset(list);
    stateSelect.setPlaceholder('Pick a state');
  });
  stateSelect.onChange(function (state) {
    districtSelect.setPlaceholder('Loading districts...');
    gaul2.filter(ee.Filter.eq('ADM1_NAME', state)).aggregate_array('ADM2_NAME').distinct().sort()
      .evaluate(function (list) {
        districtSelect.items().reset(list);
        districtSelect.setPlaceholder('Pick a district');
      });
  });
  districtSelect.onChange(function (d) {
    if (!d) { return; }
    var g = gaul2.filter(ee.Filter.eq('ADM1_NAME', stateSelect.getValue()))
      .filter(ee.Filter.eq('ADM2_NAME', d)).geometry();
    setPicked(g, d + ' district', false);
  });

  var drawing = Map.drawingTools();
  drawing.setShown(false);
  drawing.setLinked(false);
  drawing.setDrawModes(['polygon', 'rectangle']);
  drawing.onDraw(function (g) { if (modeSelect.getValue() === DRAW) { setPicked(g, 'My drawn area', false); } });
  drawing.onEdit(function (g) { if (modeSelect.getValue() === DRAW) { setPicked(g, 'My drawn area', false); } });

  assetButton.onClick(function () {
    var id = assetBox.getValue();
    if (!id) { return; }
    setPicked(ee.FeatureCollection(id).geometry(), 'Uploaded: ' + id.split('/').pop(), false);
  });

  Map.onClick(function (c) {
    var mode = modeSelect.getValue();
    var pt = ee.Geometry.Point([c.lon, c.lat]);
    var where = c.lat.toFixed(3) + ' N, ' + c.lon.toFixed(3) + ' E';
    if (mode === BASIN) {
      var lvl = levelSelect.getValue().split(' ')[1];
      var basin = ee.FeatureCollection('WWF/HydroSHEDS/v1/Basins/hybas_' + lvl).filterBounds(pt).first();
      setPicked(ee.Feature(basin).geometry(), 'River basin (level ' + lvl + ') at ' + where, false);
    } else if (mode === POINT) {
      setPicked(pt, 'Point at ' + where, true);
    }
  });

  function showOptions(mode) {
    options.clear();
    drawing.setShown(mode === DRAW);
    if (mode === BASIN) {
      options.add(row([ui.Label('Basin size', TEXT.small), levelSelect]));
      info.setValue('Click on the map inside the basin you want. Basins come from HydroSHEDS.');
    } else if (mode === DISTRICT) {
      options.add(row([stateSelect, districtSelect]));
      info.setValue('District boundaries come from FAO GAUL 2015, so very new districts may be missing.');
    } else if (mode === DRAW) {
      drawing.layers().reset();
      drawing.setShape('polygon');
      drawing.draw();
      info.setValue('Draw a polygon on the map. Double-click to finish.');
    } else if (mode === ASSET) {
      options.add(row([assetBox, assetButton]));
      info.setValue('Upload your shapefile in the Assets tab (New, Shape files), then paste its ID here.');
    } else if (mode === POINT) {
      info.setValue('Click on the map at the place you want.');
    }
  }
  modeSelect.onChange(showOptions);
  showOptions(modeSelect.getValue());

  function setPicked(geom, name, isPoint) {
    picked = {geometry: geom, name: name, isPoint: isPoint};
    removeLayerByName('Selected area');
    outlineLayer(isPoint ? geom.buffer(2000) : geom, 'Selected area');
    if (!isPoint) { Map.centerObject(geom); }
    info.setValue('Selected: ' + name + ' (measuring size...)');
    if (isPoint) {
      info.setValue('Selected: ' + name);
    } else {
      geom.area(100).divide(1e6).evaluate(function (a) {
        info.setValue('Selected: ' + name + ', ' + fmt(a, 0) + ' sq km');
      });
    }
    listeners.forEach(function (f) { f(picked); });
  }

  return {
    panel: box,
    get: function () { return picked.geometry ? picked : null; },
    onPicked: function (f) { listeners.push(f); },
    state: function () { return stateSelect.getValue(); }
  };
}

// An empty, fully masked image (used when a dataset has no image for a month)
function emptyImage(name) {
  return ee.Image.constant(0).updateMask(ee.Image.constant(0)).rename(name).toFloat();
}

// Turns [[millis, v1, v2...], ...] into a Google Charts data table
function dateTable(rows, labels) {
  var cols = [{id: 'd', label: 'Date', type: 'date'}].concat(labels.map(function (l, i) {
    return {id: 'c' + i, label: l, type: 'number'};
  }));
  return {
    cols: cols,
    rows: rows.map(function (r) {
      var d = new Date(r[0]);
      var cells = [{v: 'Date(' + d.getUTCFullYear() + ',' + d.getUTCMonth() + ',' + d.getUTCDate() + ')'}];
      for (var i = 1; i < r.length; i++) {
        cells.push({v: (r[i] === null || r[i] === undefined) ? null : Math.round(r[i] * 1000) / 1000});
      }
      return {c: cells};
    })
  };
}

// Plain table (first column text, other columns numbers or text)
function simpleTable(header, rows) {
  return {
    cols: header.map(function (h, i) {
      return {id: 'c' + i, label: h, type: (i === 0 || typeof rows[0][i] === 'string') ? 'string' : 'number'};
    }),
    rows: rows.map(function (r) { return {c: r.map(function (v) { return {v: v}; })}; })
  };
}
// ===========================================================================
// END OF SHARED HELPERS
// ===========================================================================

// ===========================================================================
// APP: CATCHMENT SNAPSHOT
// ===========================================================================
addTitle('Catchment Snapshot',
  'Pick a catchment and get its key numbers in one place: size, elevation, slope, ' +
  'land cover, soil group, rainfall, evapotranspiration, vegetation and surface water.');

addSection('1. Pick the area');
var picker = makeAreaPicker();
panel.add(picker.panel);

addSection('2. Climate period');
var startYear = ui.Textbox({value: '2015', style: {width: '70px'}});
var endYear = ui.Textbox({value: '2024', style: {width: '70px'}});
panel.add(row([ui.Label('From year'), startYear, ui.Label('to'), endYear]));
addNote('Evapotranspiration (MODIS gap-filled) is only available for complete past years.');

var runButton = ui.Button({label: 'Make snapshot', style: {stretch: 'horizontal'}});
panel.add(runButton);
var status = ui.Label('', TEXT.warn);
panel.add(status);
var results = ui.Panel();
panel.add(results);
var exportButton = ui.Button({label: 'Export summary table to Google Drive (CSV)', style: {stretch: 'horizontal', shown: false}});
panel.add(exportButton);
addLinks();

// ---- Data
var LC_NAMES = {10: 'Tree cover', 20: 'Shrubland', 30: 'Grassland', 40: 'Cropland', 50: 'Built-up',
  60: 'Bare or sparse vegetation', 70: 'Snow and ice', 80: 'Permanent water', 90: 'Herbaceous wetland',
  95: 'Mangroves', 100: 'Moss and lichen'};
var LC_COLORS = {10: '006400', 20: 'ffbb22', 30: 'ffff4c', 40: 'f096ff', 50: 'fa0000', 60: 'b4b4b4',
  70: 'f0f0f0', 80: '0064c8', 90: '0096a0', 95: '00cf75', 100: 'fae6a0'};
var TEXTURE_NAMES = {1: 'Clay', 2: 'Silty clay', 3: 'Sandy clay', 4: 'Clay loam', 5: 'Silty clay loam',
  6: 'Sandy clay loam', 7: 'Loam', 8: 'Silt loam', 9: 'Sandy loam', 10: 'Silt', 11: 'Loamy sand', 12: 'Sand'};
var HSG_NAMES = {1: 'A (high infiltration)', 2: 'B (moderate)', 3: 'C (slow)', 4: 'D (very slow, high runoff)'};
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

var dem = ee.Image('USGS/SRTMGL1_003').select('elevation');
var slope = ee.Terrain.slope(dem);
var landCover = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map');
var texture = ee.Image('OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02').select('b0');
// USDA texture class to hydrologic soil group (A=1, B=2, C=3, D=4)
var hsg = texture.remap([12, 11, 9, 8, 7, 10, 6, 4, 5, 3, 2, 1], [1, 1, 1, 2, 2, 2, 3, 4, 4, 4, 4, 4]).rename('hsg');
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater');

function groupedArea(classImage, geom, scale) {
  return ee.Image.pixelArea().divide(1e6).addBands(classImage).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'cls'}),
    geometry: geom, scale: scale, maxPixels: 1e10, bestEffort: true, tileScale: 4
  }).get('groups');
}

var lastSummary = null;

runButton.onClick(function () {
  var p = picker.get();
  if (!p) { status.setValue('Pick an area first.'); return; }
  var geom = p.geometry;
  var y0 = parseInt(startYear.getValue(), 10);
  var y1 = parseInt(endYear.getValue(), 10);
  var start = ee.Date.fromYMD(y0, 1, 1);
  var end = ee.Date.fromYMD(y1 + 1, 1, 1);
  status.setValue('Working... usually 30 seconds to 2 minutes.');
  results.clear();
  exportButton.style().set('shown', false);

  var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').filterDate(start, end).select('precipitation');
  var et = ee.ImageCollection('MODIS/061/MOD16A2GF').filterDate(start, end).select('ET')
    .map(function (img) { return img.updateMask(img.lt(32700)).multiply(0.1).copyProperties(img, ['system:time_start']); });
  var ndvi = ee.ImageCollection('MODIS/061/MOD13Q1').filterDate(start, end).select('NDVI');
  var rainYears = y1 - y0 + 1;
  var etYears = ee.List(et.aggregate_array('system:time_start')
    .map(function (t) { return ee.Date(t).get('year'); })).distinct().size().max(1);

  var clim = ee.FeatureCollection(ee.List.sequence(1, 12).map(function (m) {
    var r = chirps.filter(ee.Filter.calendarRange(m, m, 'month')).sum().divide(rainYears).rename('rain');
    var e = et.filter(ee.Filter.calendarRange(m, m, 'month')).sum().divide(etYears).rename('et');
    var n = ndvi.filter(ee.Filter.calendarRange(m, m, 'month')).mean().multiply(0.0001).rename('ndvi');
    var v = r.addBands(e).addBands(n).reduceRegion({
      reducer: ee.Reducer.mean(), geometry: geom, scale: 5000, maxPixels: 1e10, bestEffort: true, tileScale: 4
    });
    return ee.Feature(null, ee.Dictionary({rain: -9999, et: -9999, ndvi: -9999}).combine(v, true)).set('month', m);
  }));

  var demStats = dem.reduceRegion({
    reducer: ee.Reducer.minMax().combine(ee.Reducer.mean(), '', true)
      .combine(ee.Reducer.percentile([10, 50, 90]), '', true),
    geometry: geom, scale: 90, maxPixels: 1e10, bestEffort: true, tileScale: 4
  });
  var slopeMean = slope.reduceRegion({
    reducer: ee.Reducer.mean(), geometry: geom, scale: 90, maxPixels: 1e10, bestEffort: true, tileScale: 4
  }).get('slope');
  var waterArea = ee.Image.pixelArea().divide(1e6).updateMask(gsw.select('occurrence').gte(50))
    .reduceRegion({reducer: ee.Reducer.sum(), geometry: geom, scale: 30, maxPixels: 1e10, bestEffort: true, tileScale: 4})
    .get('area');

  ee.Dictionary({
    area: geom.area(100).divide(1e6),
    centre: geom.centroid(100).coordinates(),
    dem: demStats,
    slope: slopeMean,
    water: waterArea,
    lc: groupedArea(landCover, geom, 30),
    tex: groupedArea(texture, geom, 250),
    hsg: groupedArea(hsg, geom, 250),
    clim: clim.reduceColumns(ee.Reducer.toList(4), ['month', 'rain', 'et', 'ndvi']).get('list'),
    etYears: etYears
  }).evaluate(function (r, err) {
    if (err) { status.setValue('Something went wrong: ' + err); return; }
    status.setValue('');

    // --- headline numbers
    var clim = r.clim.map(function (c) { return c.map(function (v) { return v === -9999 ? null : v; }); });
    var annualRain = clim.reduce(function (s, c) { return s + (c[1] || 0); }, 0);
    var annualEt = clim.reduce(function (s, c) { return s + (c[2] || 0); }, 0);
    var pct = function (groups, total) {
      return groups.map(function (g) { return [g.cls, g.sum, 100 * g.sum / total]; })
        .sort(function (a, b) { return b[1] - a[1]; });
    };
    var lcTotal = r.lc.reduce(function (s, g) { return s + g.sum; }, 0);
    var texTotal = r.tex.reduce(function (s, g) { return s + g.sum; }, 0);
    var hsgTotal = r.hsg.reduce(function (s, g) { return s + g.sum; }, 0);
    var lc = pct(r.lc, lcTotal);
    var tex = pct(r.tex, texTotal);
    var soil = pct(r.hsg, hsgTotal);

    var lines = [
      'Area: ' + fmt(r.area, 1) + ' sq km',
      'Centre: ' + fmt(r.centre[1], 4) + ' N, ' + fmt(r.centre[0], 4) + ' E',
      'Elevation: lowest ' + fmt(r.dem.elevation_min, 0) + ' m, average ' + fmt(r.dem.elevation_mean, 0) +
        ' m, highest ' + fmt(r.dem.elevation_max, 0) + ' m',
      'Elevation range (10th to 90th percentile): ' + fmt(r.dem.elevation_p10, 0) + ' to ' + fmt(r.dem.elevation_p90, 0) + ' m',
      'Average slope: ' + fmt(r.slope, 1) + ' degrees',
      'Mean annual rainfall (CHIRPS ' + y0 + ' to ' + y1 + '): ' + fmt(annualRain, 0) + ' mm',
      'Mean annual evapotranspiration (MODIS, ' + r.etYears + ' years): ' + fmt(annualEt, 0) + ' mm',
      'Evapotranspiration divided by rainfall: ' + fmt(annualEt / annualRain, 2),
      'Surface water (present at least half the time): ' + fmt(r.water, 2) + ' sq km (' +
        fmt(100 * r.water / r.area, 2) + '% of the area)',
      'Main land cover: ' + LC_NAMES[lc[0][0]] + ' (' + fmt(lc[0][2], 0) + '%)',
      'Main soil texture: ' + TEXTURE_NAMES[tex[0][0]] + ' (' + fmt(tex[0][2], 0) + '%)',
      'Main hydrologic soil group: ' + HSG_NAMES[soil[0][0]] + ' (' + fmt(soil[0][2], 0) + '%)'
    ];
    results.add(ui.Label(p.name, {fontWeight: 'bold', margin: '8px 8px 2px 8px'}));
    results.add(ui.Label(lines.join('\n'), TEXT.result));

    // --- monthly climate chart
    var climTable = {
      cols: [{id: 'm', label: 'Month', type: 'string'},
             {id: 'r', label: 'Rainfall (mm)', type: 'number'},
             {id: 'e', label: 'Evapotranspiration (mm)', type: 'number'},
             {id: 'n', label: 'NDVI', type: 'number'}],
      rows: clim.map(function (c) {
        return {c: [{v: MONTHS[c[0] - 1]}, {v: c[1] === null ? null : Math.round(c[1])},
                    {v: c[2] === null ? null : Math.round(c[2])}, {v: c[3] === null ? null : Math.round(c[3] * 100) / 100}]};
      })
    };
    results.add(ui.Chart(climTable, 'ComboChart', {
      title: 'Average month: rainfall, evapotranspiration and greenness',
      seriesType: 'bars',
      series: {0: {color: '1f78b4'}, 1: {color: 'ff7f00'}, 2: {type: 'line', targetAxisIndex: 1, color: '33a02c', lineWidth: 3}},
      vAxes: {0: {title: 'mm per month'}, 1: {title: 'NDVI (0 to 1)'}},
      legend: {position: 'bottom'}
    }));

    // --- land cover and soil tables
    results.add(ui.Chart(simpleTable(['Land cover (ESA WorldCover 2021)', 'Area (sq km)', 'Share (%)'],
      lc.map(function (x) { return [LC_NAMES[x[0]] || String(x[0]), Math.round(x[1] * 10) / 10, Math.round(x[2] * 10) / 10]; })),
      'Table'));
    results.add(ui.Chart(simpleTable(['Hydrologic soil group', 'Area (sq km)', 'Share (%)'],
      soil.map(function (x) { return [HSG_NAMES[x[0]], Math.round(x[1] * 10) / 10, Math.round(x[2] * 10) / 10]; })),
      'Table'));

    // --- map layers
    Map.layers().reset();
    var hill = ee.Terrain.hillshade(dem).clip(geom);
    Map.addLayer(hill, {min: 100, max: 255}, 'Hillshade', false);
    Map.addLayer(dem.clip(geom), {min: r.dem.elevation_p10, max: r.dem.elevation_p90,
      palette: ['1a9850', 'fee08b', 'd73027', 'ffffff']}, 'Elevation (m)', false);
    Map.addLayer(slope.clip(geom), {min: 0, max: 30, palette: ['ffffff', 'fdae61', 'a50026']}, 'Slope (degrees)', false);
    Map.addLayer(hsg.clip(geom), {min: 1, max: 4, palette: ['4dac26', 'b8e186', 'f1b6da', 'd01c8b']},
      'Hydrologic soil group', false);
    Map.addLayer(chirps.sum().divide(rainYears).clip(geom), {min: 500, max: 4000, palette: ['ffffcc', '41b6c4', '081d58']},
      'Mean annual rainfall (mm)', false);
    Map.addLayer(landCover.clip(geom), {}, 'Land cover (WorldCover 2021)');
    outlineLayer(geom, 'Selected area');
    var lcClasses = lc.map(function (x) { return x[0]; });
    setLegendClasses('Land cover', lcClasses.map(function (c) { return LC_NAMES[c]; }),
      lcClasses.map(function (c) { return LC_COLORS[c]; }));

    lastSummary = ee.Feature(null, {
      'Area name': p.name,
      'Area sq km': r.area,
      'Centre latitude': r.centre[1],
      'Centre longitude': r.centre[0],
      'Elevation min m': r.dem.elevation_min,
      'Elevation mean m': r.dem.elevation_mean,
      'Elevation max m': r.dem.elevation_max,
      'Slope mean degrees': r.slope,
      'Annual rainfall mm': annualRain,
      'Annual evapotranspiration mm': annualEt,
      'Surface water sq km': r.water,
      'Main land cover': LC_NAMES[lc[0][0]],
      'Main soil texture': TEXTURE_NAMES[tex[0][0]],
      'Main soil group': HSG_NAMES[soil[0][0]],
      'Climate period': y0 + ' to ' + y1
    });
    exportButton.style().set('shown', true);
  });
});

exportButton.onClick(function () {
  if (!lastSummary) { status.setValue('Make a snapshot first.'); return; }
  Export.table.toDrive({collection: ee.FeatureCollection([lastSummary]), description: 'CatchmentSnapshot', fileFormat: 'CSV'});
  status.setValue('Export created. Open the Tasks tab (top right) and press Run.');
});

Map.setOptions('TERRAIN');
Map.setCenter(75.5, 14.5, 7);
