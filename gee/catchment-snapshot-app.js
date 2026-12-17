/*
 * Catchment Snapshot — Water Resources & Catchment Hydrology Module
 * ------------------------------------------------------------------
 * Comprehensive catchment summary (single or A vs B comparison) for water resources
 * engineering: area, relief & slope, land cover, soil texture & HSG, CHIRPS rainfall
 * & extreme daily storm indices, ERA5-Land temperature & potential evaporation,
 * MODIS ET & NDVI, Budyko water balance, monthly & annual SCS-CN runoff & discharge,
 * OLS + Mann-Kendall / Sen slope trends, and JRC surface water.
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
// SHARED HELPERS & TYPOGRAPHY
// ===========================================================================
var FONT_SANS = 'Cambria, Helvetica, Arial, sans-serif';
var FONT_SERIF = 'Cambria, Georgia, serif';
var FONT_MONO = 'Consolas, Monaco, monospace';
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

var TEXT = {
  brandTitle: {
    fontFamily: FONT_SERIF,
    fontSize: '21px',
    fontWeight: 'bold',
    color: '#0b3c5d',
    margin: '0px'
  },
  brandSub: {
    fontFamily: FONT_SANS,
    fontSize: '11px',
    color: '#328cc1',
    fontWeight: 'bold',
    margin: '1px 0 0 0'
  },
  small: {
    fontFamily: FONT_SANS,
    fontSize: '12px',
    color: '#4a5568',
    margin: '2px 8px'
  },
  section: {
    fontFamily: FONT_SANS,
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#0b3c5d',
    backgroundColor: '#eef5fa',
    padding: '5px 8px',
    margin: '12px 8px 4px 8px',
    border: '1px solid #d4e4f0',
    borderRadius: '4px'
  },
  subhead: {
    fontFamily: FONT_SERIF,
    fontSize: '13px',
    fontWeight: 'bold',
    color: '#102a43',
    margin: '10px 8px 3px 8px'
  },
  result: {
    fontFamily: FONT_MONO,
    fontSize: '11px',
    color: '#1a202c',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '4px',
    padding: '6px 8px',
    margin: '4px 8px',
    whiteSpace: 'pre'
  },
  warn: {
    fontFamily: FONT_SANS,
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#b45309',
    margin: '4px 8px'
  }
};

var panel = ui.Panel({
  style: {
    width: '485px',
    padding: '8px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1'
  }
});
ui.root.insert(0, panel);

function setMapCursor(cursorName) {
  try {
    Map.style().set('cursor', cursorName || 'grab');
  } catch (e) {
    // Ignore if cursor styling is unsupported in host environment
  }
}

function addBrandHeader(title, subtitle, description) {
  var badge = ui.Label('⛰️🌊', {
    fontFamily: FONT_SANS,
    fontSize: '16px',
    fontWeight: 'bold',
    color: '#ffffff',
    backgroundColor: '#0b3c5d',
    padding: '7px 9px',
    margin: '2px 8px 2px 4px',
    borderRadius: '6px'
  });
  var textCol = ui.Panel([
    ui.Label(title, TEXT.brandTitle),
    ui.Label(subtitle, TEXT.brandSub)
  ], ui.Panel.Layout.flow('vertical'), {margin: '2px 4px'});

  panel.add(ui.Panel([badge, textCol], ui.Panel.Layout.flow('horizontal'), {
    backgroundColor: '#f0f7fc',
    border: '1px solid #bae6fd',
    borderRadius: '6px',
    padding: '4px',
    margin: '4px 8px 6px 8px'
  }));
  panel.add(ui.Label(description, TEXT.small));
}

function addSection(text) { panel.add(ui.Label(text, TEXT.section)); }
function addNote(text) { panel.add(ui.Label(text, TEXT.small)); }
function row(widgets) { return ui.Panel(widgets, ui.Panel.Layout.flow('horizontal')); }

function addLinks() {
  var shown = LINKS.filter(function (l) { return l.url; });
  if (!shown.length) { return; }
  addSection('Links');
  shown.forEach(function (l) {
    panel.add(ui.Label(l.label, {fontFamily: FONT_SANS, fontSize: '12px', margin: '2px 8px'}, l.url));
  });
}

function fmt(n, d) {
  if (n === null || n === undefined || isNaN(n) || !isFinite(n)) { return '-'; }
  return Number(n).toFixed(d === undefined ? 1 : d);
}

function roundTo(v, decimals) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) { return null; }
  var factor = Math.pow(10, decimals || 0);
  return Math.round(v * factor) / factor;
}

// Bottom-left map legend container
var legendHolder = ui.Panel({
  style: {
    position: 'bottom-left',
    padding: '8px 10px',
    maxWidth: '260px',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '5px',
    shown: false
  }
});
Map.add(legendHolder);

function setLegendClasses(title, names, colors) {
  legendHolder.clear();
  legendHolder.add(ui.Label(title, {
    fontFamily: FONT_SANS, fontWeight: 'bold', fontSize: '12px', color: '#0f2942', margin: '0 0 5px 0'
  }));
  for (var i = 0; i < names.length; i++) {
    var hex = String(colors[i] || '888888').replace(/^#/, '');
    legendHolder.add(row([
      ui.Label('', {
        backgroundColor: '#' + hex,
        border: '1px solid #334155',
        padding: '6px',
        margin: '2px 7px 2px 0'
      }),
      ui.Label(names[i], {fontFamily: FONT_SANS, fontSize: '11px', color: '#1e293b', margin: '2px 0'})
    ]));
  }
  legendHolder.style().set('shown', true);
}

function setLegendRamp(title, palette, min, max, note) {
  legendHolder.clear();
  legendHolder.add(ui.Label(title, {
    fontFamily: FONT_SANS, fontWeight: 'bold', fontSize: '12px', color: '#0f2942', margin: '0 0 5px 0'
  }));
  var cleanPalette = palette.map(function (c) { return String(c).replace(/^#/, ''); });
  legendHolder.add(ui.Thumbnail({
    image: ee.Image.pixelLonLat().select(0),
    params: {bbox: [0, 0, 1, 0.1], dimensions: '185x12', format: 'png', min: 0, max: 1, palette: cleanPalette},
    style: {margin: '0', border: '1px solid #64748b'}
  }));
  legendHolder.add(row([
    ui.Label(String(min), {fontFamily: FONT_MONO, fontSize: '10px', color: '#334155', margin: '3px 0'}),
    ui.Label(String(max), {fontFamily: FONT_MONO, fontSize: '10px', color: '#334155', margin: '3px 0 0 115px'})
  ]));
  if (note) {
    legendHolder.add(ui.Label(note, {fontFamily: FONT_SANS, fontSize: '10px', color: '#64748b', margin: '3px 0 0 0'}));
  }
  legendHolder.style().set('shown', true);
}

function removeLayerByName(name) {
  var layers = Map.layers();
  for (var i = layers.length() - 1; i >= 0; i--) {
    if (layers.get(i).getName() === name) { layers.remove(layers.get(i)); }
  }
}

function outlineLayer(geom, name, color) {
  return Map.addLayer(
    ee.FeatureCollection([ee.Feature(geom)]).style({
      color: color || 'ff0000',
      fillColor: '00000000',
      width: 2.5
    }),
    {}, name || 'Selected area');
}

// ===========================================================================
// AREA PICKER
// ===========================================================================
var ALL_PICKERS = [];

function makeAreaPicker(opts) {
  opts = opts || {};
  var BASIN = 'Click the map to pick a river basin';
  var DISTRICT = 'Pick a district';
  var DRAW = 'Draw my own area';
  var ASSET = 'Use my uploaded shapefile (asset)';
  var POINT = 'Click the map to pick a point (for example a rain gauge)';
  var modes = [BASIN, DISTRICT, DRAW, ASSET];
  if (opts.allowPoint) { modes.push(POINT); }

  var outlineColor = opts.outlineColor || 'e31a1c';
  var layerName = opts.layerName || (opts.tag ? ('Selected area (' + opts.tag + ')') : 'Selected area');
  var activePick = opts.isActive || function () { return true; };

  var picked = {geometry: null, name: '', isPoint: false};
  var listeners = [];
  var box = ui.Panel({style: {margin: '2px 8px'}});
  var modeSelect = ui.Select({
    items: modes,
    value: opts.startWithDistrict ? DISTRICT : BASIN,
    style: {stretch: 'horizontal', fontFamily: FONT_SANS}
  });
  var options = ui.Panel();
  var info = ui.Label('', TEXT.small);
  box.add(modeSelect);
  box.add(options);
  box.add(info);

  var levelSelect = ui.Select({
    items: ['Level 5 (very large)', 'Level 6 (large)', 'Level 7 (medium)', 'Level 8 (small)', 'Level 9 (very small)'],
    value: opts.defaultLevel || 'Level 7 (medium)'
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
    if (!state) { return; }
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

  function handleDrawOrEdit(g) {
    if (activePick() && modeSelect.getValue() === DRAW) {
      setPicked(g, 'My drawn area', false);
    }
  }
  drawing.onDraw(handleDrawOrEdit);
  drawing.onEdit(handleDrawOrEdit);

  assetButton.onClick(function () {
    var id = assetBox.getValue();
    if (!id) { return; }
    setPicked(ee.FeatureCollection(id).geometry(), 'Uploaded: ' + id.split('/').pop(), false);
  });

  Map.onClick(function (c) {
    if (!activePick()) { return; }
    var mode = modeSelect.getValue();
    var pt = ee.Geometry.Point([c.lon, c.lat]);
    var where = c.lat.toFixed(3) + ' N, ' + c.lon.toFixed(3) + ' E';
    if (mode === BASIN) {
      var lvl = levelSelect.getValue().split(' ')[1];
      var basin = ee.FeatureCollection('WWF/HydroSHEDS/v1/Basins/hybas_' + lvl).filterBounds(pt).first();
      setPicked(ee.Feature(basin).geometry(), 'Basin L' + lvl + ' (' + where + ')', false);
    } else if (mode === POINT) {
      setPicked(pt, 'Point (' + where + ')', true);
    }
  });

  function syncCursorForPicker() {
    if (!activePick()) { return; }
    var mode = modeSelect.getValue();
    setMapCursor((mode === BASIN || mode === POINT) ? 'crosshair' : 'grab');
  }

  function showOptions(mode) {
    options.clear();
    if (activePick()) { drawing.setShown(mode === DRAW); }
    syncCursorForPicker();
    if (mode === BASIN) {
      options.add(row([ui.Label('Basin size', TEXT.small), levelSelect]));
      info.setValue('Crosshair active: click on the map inside the basin. Source: HydroSHEDS.');
    } else if (mode === DISTRICT) {
      options.add(row([stateSelect, districtSelect]));
      info.setValue('District boundaries come from FAO GAUL 2015, so very new districts may be missing.');
    } else if (mode === DRAW) {
      if (activePick()) {
        drawing.layers().reset();
        drawing.setShape('polygon');
        drawing.draw();
      }
      info.setValue('Draw a polygon on the map. Double-click to finish.');
    } else if (mode === ASSET) {
      options.add(row([assetBox, assetButton]));
      info.setValue('Upload your shapefile in the Assets tab (New, Shape files), then paste its ID here.');
    } else if (mode === POINT) {
      info.setValue('Crosshair active: click on the map at the place you want.');
    }
  }

  modeSelect.onChange(showOptions);
  showOptions(modeSelect.getValue());

  function setPicked(geom, name, isPoint) {
    picked = {geometry: geom, name: name, isPoint: isPoint};
    removeLayerByName(layerName);
    outlineLayer(isPoint ? geom.buffer(2000) : geom, layerName, outlineColor);
    if (!isPoint) { Map.centerObject(geom); }
    if (isPoint) {
      info.setValue('Selected: ' + name);
    } else {
      info.setValue('Selected: ' + name + ' (measuring size...)');
      geom.area(100).divide(1e6).evaluate(function (a) {
        info.setValue('Selected: ' + name + ', ' + fmt(a, 0) + ' sq km');
      });
    }
    for (var i = 0; i < listeners.length; i++) { listeners[i](picked); }
  }

  function refreshOverlays() {
    if (!picked.geometry) { return; }
    removeLayerByName(layerName);
    outlineLayer(picked.isPoint ? picked.geometry.buffer(2000) : picked.geometry, layerName, outlineColor);
  }

  var api = {
    panel: box,
    get: function () { return picked.geometry ? picked : null; },
    onPicked: function (f) { listeners.push(f); },
    refreshOverlays: refreshOverlays,
    syncCursor: syncCursorForPicker
  };
  ALL_PICKERS.push(api);
  return api;
}

function syncActiveMapCursor() {
  for (var i = 0; i < ALL_PICKERS.length; i++) {
    ALL_PICKERS[i].syncCursor();
  }
}

function simpleTable(header, rows) {
  return {
    cols: header.map(function (h, i) {
      var isStr = (i === 0) || (rows.length > 0 && typeof rows[0][i] === 'string');
      return {id: 'c' + i, label: h, type: isStr ? 'string' : 'number'};
    }),
    rows: rows.map(function (r) { return {c: r.map(function (v) { return {v: v}; })}; })
  };
}

// ===========================================================================
// APP: CATCHMENT SNAPSHOT — WATER RESOURCES ENGINEERING MODULE
// ===========================================================================
addBrandHeader(
  'Catchment Snapshot',
  'Water Resources & Catchment Hydrology Module',
  'Complete catchment engineering diagnostic: terrain & relief, land cover & soils, ' +
  'CHIRPS rainfall & extremes, ERA5-Land temperature & potential evaporation, MODIS ET & NDVI, ' +
  'Budyko water balance, monthly & annual SCS-CN runoff & discharge, OLS + Mann-Kendall / Sen slope trends, and surface water.'
);

addSection('1. Analysis Mode & Catchment Selection');
var SINGLE_MODE = 'Single catchment';
var COMPARE_MODE = 'Compare two catchments (A vs B)';
var appModeSelect = ui.Select({
  items: [SINGLE_MODE, COMPARE_MODE],
  value: SINGLE_MODE,
  style: {stretch: 'horizontal', margin: '2px 8px'}
});
panel.add(appModeSelect);

var activeTarget = 'A';
var targetSelect = ui.Select({
  items: ['Catchment A (red)', 'Catchment B (blue)'],
  value: 'Catchment A (red)',
  style: {stretch: 'horizontal'}
});
var targetHolder = ui.Panel();
panel.add(targetHolder);

var pickerA = makeAreaPicker({
  tag: 'A',
  outlineColor: 'e31a1c',
  layerName: 'Catchment A',
  isActive: function () { return appModeSelect.getValue() === SINGLE_MODE || activeTarget === 'A'; }
});
var pickerB = makeAreaPicker({
  tag: 'B',
  outlineColor: '1f78b4',
  layerName: 'Catchment B',
  isActive: function () { return appModeSelect.getValue() === COMPARE_MODE && activeTarget === 'B'; }
});

var pickerContainer = ui.Panel();
panel.add(pickerContainer);

var labelA = ui.Label('Catchment A', {
  fontFamily: FONT_SANS, fontWeight: 'bold', fontSize: '12px', color: '#b11214', margin: '6px 8px 2px 8px'
});
var labelB = ui.Label('Catchment B', {
  fontFamily: FONT_SANS, fontWeight: 'bold', fontSize: '12px', color: '#135785', margin: '8px 8px 2px 8px'
});

function renderAreaControls() {
  targetHolder.clear();
  pickerContainer.clear();
  if (appModeSelect.getValue() === SINGLE_MODE) {
    activeTarget = 'A';
    pickerContainer.add(pickerA.panel);
  } else {
    targetHolder.add(row([ui.Label('Map click / draw target:', TEXT.small), targetSelect]));
    pickerContainer.add(labelA);
    pickerContainer.add(pickerA.panel);
    pickerContainer.add(labelB);
    pickerContainer.add(pickerB.panel);
  }
  syncActiveMapCursor();
}

targetSelect.onChange(function (val) {
  activeTarget = (val && val.indexOf('B') === 0) ? 'B' : 'A';
  syncActiveMapCursor();
});
appModeSelect.onChange(renderAreaControls);
renderAreaControls();

addSection('2. Hydrometeorological Period');
var startYear = ui.Textbox({value: '2015', style: {width: '72px', fontFamily: FONT_MONO}});
var endYear = ui.Textbox({value: '2024', style: {width: '72px', fontFamily: FONT_MONO}});
panel.add(row([ui.Label('From year', TEXT.small), startYear, ui.Label('to', TEXT.small), endYear]));
addNote('Uses CHIRPS daily rainfall, MODIS MOD16A2GF actual ET, MOD13Q1 NDVI, and ERA5-Land monthly meteorology.');

var runButton = ui.Button({label: 'Run Hydrology Module', style: {stretch: 'horizontal'}});
var clearButton = ui.Button({label: 'Clear', style: {width: '90px'}});
panel.add(row([runButton, clearButton]));

var status = ui.Label('', TEXT.warn);
panel.add(status);

// Active map legend + layer switcher
var legendSelect = ui.Select({
  items: ['None'],
  value: 'None',
  style: {stretch: 'horizontal'}
});
var legendRow = ui.Panel([
  ui.Label('Active map layer & legend:', {fontFamily: FONT_SANS, fontSize: '12px', fontWeight: 'bold', margin: '4px 8px 2px 8px'}),
  legendSelect
], ui.Panel.Layout.flow('vertical'), {
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: '4px',
  padding: '4px',
  margin: '6px 8px',
  shown: false
});
panel.add(legendRow);

var results = ui.Panel();
panel.add(results);

var exportSummaryButton = ui.Button({
  label: 'Export engineering summary to Google Drive (CSV)',
  style: {stretch: 'horizontal', shown: false}
});
var exportSeriesButton = ui.Button({
  label: 'Export monthly & annual series to Google Drive (CSV)',
  style: {stretch: 'horizontal', shown: false}
});
panel.add(exportSummaryButton);
panel.add(exportSeriesButton);
addLinks();

// ---- Reference Tables: Land Cover, Soils, SCS-CN (AMC II)
var LC_NAMES = {
  10: 'Tree cover', 20: 'Shrubland', 30: 'Grassland', 40: 'Cropland', 50: 'Built-up',
  60: 'Bare or sparse vegetation', 70: 'Snow and ice', 80: 'Permanent water', 90: 'Herbaceous wetland',
  95: 'Mangroves', 100: 'Moss and lichen'
};
var LC_COLORS = {
  10: '006400', 20: 'ffbb22', 30: 'ffff4c', 40: 'f096ff', 50: 'fa0000', 60: 'b4b4b4',
  70: 'f0f0f0', 80: '0064c8', 90: '0096a0', 95: '00cf75', 100: 'fae6a0'
};
var LC_CODES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100];
var LC_PALETTE = LC_CODES.map(function (c) { return LC_COLORS[c]; });

var TEXTURE_NAMES = {
  1: 'Clay', 2: 'Silty clay', 3: 'Sandy clay', 4: 'Clay loam', 5: 'Silty clay loam',
  6: 'Sandy clay loam', 7: 'Loam', 8: 'Silt loam', 9: 'Sandy loam', 10: 'Silt',
  11: 'Loamy sand', 12: 'Sand'
};
var HSG_NAMES = {
  1: 'A (high infiltration)',
  2: 'B (moderate)',
  3: 'C (slow)',
  4: 'D (very slow, high runoff)'
};
var HSG_COLORS = {
  1: '4dac26',
  2: 'b8e186',
  3: 'f1b6da',
  4: 'd01c8b'
};
var HSG_PALETTE = [HSG_COLORS[1], HSG_COLORS[2], HSG_COLORS[3], HSG_COLORS[4]];

// Approximate NRCS TR-55 AMC II Curve Numbers keyed by WorldCover code and HSG (1..4)
var CN_TABLE = {
  10: [30, 55, 70, 77],
  20: [35, 56, 70, 77],
  30: [39, 61, 74, 80],
  40: [67, 78, 85, 89],
  50: [77, 85, 90, 92],
  60: [76, 85, 89, 91],
  70: [98, 98, 98, 98],
  80: [100, 100, 100, 100],
  90: [75, 85, 90, 92],
  95: [80, 88, 92, 95],
  100: [45, 66, 77, 83]
};

var dem = ee.Image('USGS/SRTMGL1_003').select('elevation');
var slope = ee.Terrain.slope(dem);
var landCover = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map');
var texture = ee.Image('OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02').select('b0');
var hsg = texture.remap([12, 11, 9, 8, 7, 10, 6, 4, 5, 3, 2, 1], [1, 1, 1, 2, 2, 2, 3, 4, 4, 4, 4, 4]).rename('hsg');
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater');

function buildCurveNumberImage() {
  var fromPairs = [];
  var toCn = [];
  for (var i = 0; i < LC_CODES.length; i++) {
    var lcCode = LC_CODES[i];
    for (var j = 0; j < 4; j++) {
      fromPairs.push(lcCode * 10 + (j + 1));
      toCn.push(CN_TABLE[lcCode][j]);
    }
  }
  return landCover.multiply(10).add(hsg).remap(fromPairs, toCn, 75).clamp(30, 100).rename('cn').toFloat();
}

var cnImage = buildCurveNumberImage();
var sImg = cnImage.expression('25400.0 / cn - 254.0', {cn: cnImage}).max(0.001);
var iaImg = sImg.multiply(0.2);

// ===========================================================================
// LAYER & LEGEND SYNCHRONIZATION
// ===========================================================================
var LAYER_LEGENDS = {};
var syncingLegendDropdown = false;

function isOutlineLayerName(name) {
  return name === 'Selected area' ||
    name === 'Catchment A outline' ||
    name === 'Catchment B outline' ||
    name === 'Catchment A' ||
    name === 'Catchment B';
}

function resetLegends() {
  LAYER_LEGENDS = {};
  legendHolder.style().set('shown', false);
  legendRow.style().set('shown', false);
}

function registerClassLegend(layerName, title, names, colors) {
  LAYER_LEGENDS[layerName] = {kind: 'class', title: title, names: names, colors: colors};
}

function registerRampLegend(layerName, title, palette, min, max, note) {
  LAYER_LEGENDS[layerName] = {kind: 'ramp', title: title, palette: palette, min: min, max: max, note: note || ''};
}

function applyLegendAndMapLayer(layerName) {
  var spec = LAYER_LEGENDS[layerName];
  if (!spec) {
    legendHolder.style().set('shown', false);
    return;
  }

  var layers = Map.layers();
  for (var i = 0; i < layers.length(); i++) {
    var lyr = layers.get(i);
    var lName = lyr.getName();
    if (isOutlineLayerName(lName)) {
      lyr.setShown(true);
    } else if (LAYER_LEGENDS[lName]) {
      lyr.setShown(lName === layerName);
    }
  }

  if (spec.kind === 'class') {
    setLegendClasses(spec.title, spec.names, spec.colors);
  } else {
    setLegendRamp(spec.title, spec.palette, spec.min, spec.max, spec.note);
  }
}

function finalizeLegendMenu(defaultLayerName) {
  var keys = Object.keys(LAYER_LEGENDS);
  if (!keys.length) {
    legendRow.style().set('shown', false);
    legendHolder.style().set('shown', false);
    return;
  }
  syncingLegendDropdown = true;
  legendSelect.items().reset(keys);
  var chosen = (defaultLayerName && LAYER_LEGENDS[defaultLayerName]) ? defaultLayerName : keys[0];
  legendSelect.setValue(chosen);
  syncingLegendDropdown = false;
  legendRow.style().set('shown', true);
  applyLegendAndMapLayer(chosen);
}

legendSelect.onChange(function (val) {
  if (syncingLegendDropdown || !val) { return; }
  applyLegendAndMapLayer(val);
});

// ===========================================================================
// TREND STATISTICS (OLS + MANN-KENDALL + SEN'S SLOPE)
// ===========================================================================
function normalCdf(z) {
  if (z === null || isNaN(z) || !isFinite(z)) { return null; }
  var t = 1.0 / (1.0 + 0.2316419 * Math.abs(z));
  var d = 0.3989423 * Math.exp(-0.5 * z * z);
  var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return (z >= 0) ? (1.0 - p) : p;
}

function normalQuantile(p) {
  if (p <= 0 || p >= 1) { return 0; }
  var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02,
    1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02,
    6.680131188771972e+01, -1.328068155288572e+01];
  var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
    -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00,
    3.754408661907416e+00];
  var plow = 0.02425;
  var phigh = 1.0 - plow;
  var q, r;
  if (p < plow) {
    q = Math.sqrt(-2.0 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0);
  }
  if (p <= phigh) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0);
  }
  q = Math.sqrt(-2.0 * Math.log(1.0 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0);
}

function twoSidedTTestPValue(tStat, df) {
  if (tStat === null || isNaN(tStat) || !isFinite(tStat) || df < 1) { return null; }
  var absT = Math.abs(tStat);
  var x = df / (df + absT * absT);
  var a = df * 0.5;
  var b = 0.5;

  function betacf(xVal, aVal, bVal) {
    var MAXIT = 100, EPS = 3e-12, FPMIN = 1e-30;
    var qab = aVal + bVal, qap = aVal + 1.0, qam = aVal - 1.0;
    var c = 1.0, d = 1.0 - qab * xVal / qap;
    if (Math.abs(d) < FPMIN) { d = FPMIN; }
    d = 1.0 / d;
    var h = d;
    for (var m = 1; m <= MAXIT; m++) {
      var m2 = 2 * m;
      var aa = m * (bVal - m) * xVal / ((qam + m2) * (aVal + m2));
      d = 1.0 + aa * d;
      if (Math.abs(d) < FPMIN) { d = FPMIN; }
      c = 1.0 + aa / c;
      if (Math.abs(c) < FPMIN) { c = FPMIN; }
      d = 1.0 / d;
      h *= d * c;
      aa = -(aVal + m) * (qab + m) * xVal / ((aVal + m2) * (qap + m2));
      d = 1.0 + aa * d;
      if (Math.abs(d) < FPMIN) { d = FPMIN; }
      c = 1.0 + aa / c;
      if (Math.abs(c) < FPMIN) { c = FPMIN; }
      d = 1.0 / d;
      var del = d * c;
      h *= del;
      if (Math.abs(del - 1.0) < EPS) { break; }
    }
    return h;
  }

  function logGamma(z) {
    var cof = [
      76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5
    ];
    var y = z, tmp = z + 5.5;
    tmp -= (z + 0.5) * Math.log(tmp);
    var ser = 1.000000000190015;
    for (var j = 0; j < 6; j++) { y += 1; ser += cof[j] / y; }
    return -tmp + Math.log(2.5066282746310005 * ser / z);
  }

  var bt = (x === 0 || x === 1)
    ? 0
    : Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  var ibeta = (x < (a + 1.0) / (a + b + 2.0))
    ? bt * betacf(x, a, b) / a
    : 1.0 - bt * betacf(1.0 - x, b, a) / b;

  return Math.max(0, Math.min(1, ibeta));
}

function fitRainfallTrends(annualRows) {
  var pts = annualRows.filter(function (item) {
    return item.year !== null && item.year !== undefined && !isNaN(item.year) &&
      item.rain !== null && item.rain !== undefined && !isNaN(item.rain);
  }).slice().sort(function (a, b) { return Number(a.year) - Number(b.year); });

  var n = pts.length;
  if (n < 3) {
    return {
      n: n, olsSlopePerYr: null, olsSlopePerDecade: null, olsIntercept: null,
      olsR2: null, olsTStat: null, olsPValue: null, mkS: null, mkZ: null,
      mkPValue: null, senSlopePerYr: null, senSlopePerDecade: null,
      senIntercept: null, senLowPerYr: null, senHighPerYr: null,
      direction: 'insufficient years'
    };
  }

  var meanX = pts.reduce(function (s, p) { return s + Number(p.year); }, 0) / n;
  var meanY = pts.reduce(function (s, p) { return s + Number(p.rain); }, 0) / n;
  var sxx = 0, sxy = 0, syy = 0;
  for (var i = 0; i < n; i++) {
    var dx = Number(pts[i].year) - meanX;
    var dy = Number(pts[i].rain) - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  var olsSlope = sxx > 0 ? (sxy / sxx) : null;
  var olsIntercept = (olsSlope !== null) ? (meanY - olsSlope * meanX) : meanY;
  var olsR2 = null, olsTStat = null, olsPValue = null;

  if (olsSlope !== null) {
    var ssRes = 0;
    for (var j = 0; j < n; j++) {
      var res = Number(pts[j].rain) - (olsIntercept + olsSlope * Number(pts[j].year));
      ssRes += res * res;
    }
    olsR2 = syy > 0 ? Math.max(0, Math.min(1, 1 - (ssRes / syy))) : 0;
    var df = n - 2;
    var s2 = df > 0 ? (ssRes / df) : 0;
    var seSlope = (s2 > 0 && sxx > 0) ? Math.sqrt(s2 / sxx) : 0;
    olsTStat = seSlope > 0 ? (olsSlope / seSlope) : 0;
    olsPValue = twoSidedTTestPValue(olsTStat, df);
  }

  var sStat = 0;
  var pairSlopes = [];
  for (var a = 0; a < n - 1; a++) {
    var xa = Number(pts[a].year), ya = Number(pts[a].rain);
    for (var b = a + 1; b < n; b++) {
      var xb = Number(pts[b].year), yb = Number(pts[b].rain);
      var diffY = yb - ya;
      if (diffY > 0) { sStat += 1; } else if (diffY < 0) { sStat -= 1; }
      if (xb !== xa) { pairSlopes.push(diffY / (xb - xa)); }
    }
  }

  var sortedY = pts.map(function (p) { return Number(p.rain); }).sort(function (u, v) { return u - v; });
  var tieSum = 0, runLen = 1;
  for (var k = 1; k <= sortedY.length; k++) {
    if (k < sortedY.length && sortedY[k] === sortedY[k - 1]) {
      runLen += 1;
    } else {
      if (runLen > 1) { tieSum += runLen * (runLen - 1) * (2 * runLen + 5); }
      runLen = 1;
    }
  }

  var varS = (n * (n - 1) * (2 * n + 5) - tieSum) / 18.0;
  var mkZ = null, mkPValue = null;
  if (varS > 0) {
    if (sStat > 0) { mkZ = (sStat - 1.0) / Math.sqrt(varS); }
    else if (sStat < 0) { mkZ = (sStat + 1.0) / Math.sqrt(varS); }
    else { mkZ = 0; }
    mkPValue = Math.max(0, Math.min(1, 2.0 * (1.0 - normalCdf(Math.abs(mkZ)))));
  }

  pairSlopes.sort(function (u, v) { return u - v; });
  var mCount = pairSlopes.length;
  var senSlope = null, senLow = null, senHigh = null;
  if (mCount > 0) {
    var mid = Math.floor(mCount / 2);
    senSlope = (mCount % 2 === 1) ? pairSlopes[mid] : 0.5 * (pairSlopes[mid - 1] + pairSlopes[mid]);
    if (varS > 0) {
      var cAlpha = normalQuantile(0.975) * Math.sqrt(varS);
      var idxLow = Math.max(0, Math.min(mCount - 1, Math.floor(0.5 * (mCount - cAlpha)) - 1));
      var idxHigh = Math.max(0, Math.min(mCount - 1, Math.ceil(0.5 * (mCount + cAlpha)) - 1));
      senLow = pairSlopes[idxLow];
      senHigh = pairSlopes[idxHigh];
    }
  }

  var senIntercept = meanY;
  if (senSlope !== null) {
    var intercepts = pts.map(function (p) { return Number(p.rain) - senSlope * Number(p.year); })
      .sort(function (u, v) { return u - v; });
    var iMid = Math.floor(intercepts.length / 2);
    senIntercept = (intercepts.length % 2 === 1)
      ? intercepts[iMid]
      : 0.5 * (intercepts[iMid - 1] + intercepts[iMid]);
  }

  var mkSig = (mkPValue !== null && mkPValue < 0.05);
  var slopeSign = (senSlope !== null ? senSlope : (olsSlope || 0));
  var dir = 'no significant trend (MK p >= 0.05)';
  if (mkSig && slopeSign > 0) { dir = 'significant upward trend (MK p < 0.05)'; }
  else if (mkSig && slopeSign < 0) { dir = 'significant downward trend (MK p < 0.05)'; }

  return {
    n: n,
    olsSlopePerYr: olsSlope,
    olsSlopePerDecade: olsSlope !== null ? olsSlope * 10 : null,
    olsIntercept: olsIntercept,
    olsR2: olsR2,
    olsTStat: olsTStat,
    olsPValue: olsPValue,
    mkS: sStat,
    mkZ: mkZ,
    mkPValue: mkPValue,
    senSlopePerYr: senSlope,
    senSlopePerDecade: senSlope !== null ? senSlope * 10 : null,
    senIntercept: senIntercept,
    senLowPerYr: senLow,
    senHighPerYr: senHigh,
    direction: dir
  };
}

function formatP(p) {
  if (p === null || p === undefined || isNaN(p)) { return '-'; }
  return p < 0.001 ? '<0.001' : fmt(p, 3);
}

function formatTrendLines(t) {
  if (!t || t.olsSlopePerYr === null) {
    return ['Trend tests: insufficient years (need >= 3 years)'];
  }
  var senStr = (t.senSlopePerYr !== null)
    ? ((t.senSlopePerYr >= 0 ? '+' : '') + fmt(t.senSlopePerYr, 1) + ' mm/yr/yr (' +
        (t.senSlopePerDecade >= 0 ? '+' : '') + fmt(t.senSlopePerDecade, 0) + '/dec)' +
        ((t.senLowPerYr !== null && t.senHighPerYr !== null)
          ? (' [95% CI: ' + fmt(t.senLowPerYr, 1) + ' to ' + fmt(t.senHighPerYr, 1) + ']') : ''))
    : '-';
  return [
    'OLS linear trend: ' + (t.olsSlopePerYr >= 0 ? '+' : '') + fmt(t.olsSlopePerYr, 1) + ' mm/yr/yr (' +
      (t.olsSlopePerDecade >= 0 ? '+' : '') + fmt(t.olsSlopePerDecade, 0) + '/dec), R2=' + fmt(t.olsR2, 2) +
      ', t=' + fmt(t.olsTStat, 2) + ', p=' + formatP(t.olsPValue),
    'Mann-Kendall / Sen: S=' + t.mkS + ', Z=' + fmt(t.mkZ, 2) + ', p=' + formatP(t.mkPValue) +
      ', Sen slope=' + senStr,
    'Trend verdict: ' + t.direction
  ];
}

// ===========================================================================
// SERVER-SIDE HYDROLOGY COMPUTATION
// ===========================================================================
function groupedArea(classImage, geom, scale) {
  return ee.Image.pixelArea().divide(1e6).addBands(classImage).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'cls'}),
    geometry: geom, scale: scale, maxPixels: 1e10, bestEffort: true, tileScale: 4
  }).get('groups');
}

function computeCatchmentEE(geom, y0, y1, rainYears, chirps, et, ndvi, etYears, era5Monthly) {
  var dailyRunoff = chirps.map(function (img) {
    var p = img.max(0);
    return p.expression(
      '(p > ia) ? pow(p - ia, 2.0) / (p + 0.8 * s) : 0.0',
      {p: p, ia: iaImg, s: sImg}
    ).rename('runoff').copyProperties(img, ['system:time_start']);
  });

  var clim = ee.FeatureCollection(ee.List.sequence(1, 12).map(function (m) {
    var r = chirps.filter(ee.Filter.calendarRange(m, m, 'month')).sum().divide(rainYears).rename('rain');
    var e = et.filter(ee.Filter.calendarRange(m, m, 'month')).sum().divide(etYears).rename('et');
    var qMonth = dailyRunoff.filter(ee.Filter.calendarRange(m, m, 'month')).sum().divide(rainYears).rename('runoff_mm');
    var n = ndvi.filter(ee.Filter.calendarRange(m, m, 'month')).mean().multiply(0.0001).rename('ndvi');
    var mEra = era5Monthly.filter(ee.Filter.calendarRange(m, m, 'month'));
    var tMeanC = mEra.select('temperature_2m').mean().subtract(273.15).rename('temp_c');
    var petMeanMm = mEra.select('potential_evaporation_sum').mean().multiply(-1000.0).max(0).rename('pet_mm');
    var v = r.addBands([e, qMonth, n, tMeanC, petMeanMm]).reduceRegion({
      reducer: ee.Reducer.mean(), geometry: geom, scale: 5000, maxPixels: 1e10, bestEffort: true, tileScale: 4
    });
    return ee.Feature(null, ee.Dictionary({
      rain: -9999, et: -9999, runoff_mm: -9999, ndvi: -9999, temp_c: -9999, pet_mm: -9999
    }).combine(v, true)).set('month', m);
  }));

  var annualSeries = ee.FeatureCollection(ee.List.sequence(y0, y1).map(function (yr) {
    yr = ee.Number(yr);
    var yStart = ee.Date.fromYMD(yr, 1, 1);
    var rYr = chirps.filterDate(yStart, yStart.advance(1, 'year')).sum().rename('rain');
    var vYr = rYr.reduceRegion({
      reducer: ee.Reducer.mean(), geometry: geom, scale: 5000, maxPixels: 1e10, bestEffort: true, tileScale: 4
    });
    return ee.Feature(null, ee.Dictionary({rain: -9999}).combine(vYr, true)).set('year', yr);
  }));

  var hydro250 = cnImage.addBands(dailyRunoff.sum().divide(rainYears).rename('runoff')).reduceRegion({
    reducer: ee.Reducer.mean(), geometry: geom, scale: 250, maxPixels: 1e10, bestEffort: true, tileScale: 4
  });

  var maxDailyRain = chirps.max().reduceRegion({
    reducer: ee.Reducer.mean(), geometry: geom, scale: 5000, maxPixels: 1e10, bestEffort: true, tileScale: 4
  }).get('precipitation');

  var demStats = dem.reduceRegion({
    reducer: ee.Reducer.minMax().combine(ee.Reducer.mean(), '', true)
      .combine(ee.Reducer.percentile([10, 50, 90]), '', true),
    geometry: geom, scale: 90, maxPixels: 1e10, bestEffort: true, tileScale: 4
  });
  var slopeStats = slope.reduceRegion({
    reducer: ee.Reducer.mean().combine(ee.Reducer.max(), '', true),
    geometry: geom, scale: 90, maxPixels: 1e10, bestEffort: true, tileScale: 4
  });
  var waterArea = ee.Image.pixelArea().divide(1e6).updateMask(gsw.select('occurrence').gte(50))
    .reduceRegion({reducer: ee.Reducer.sum(), geometry: geom, scale: 30, maxPixels: 1e10, bestEffort: true, tileScale: 4})
    .get('area');

  return ee.Dictionary({
    area: geom.area(100).divide(1e6),
    centre: geom.centroid(100).coordinates(),
    dem: demStats,
    slopeStats: slopeStats,
    water: waterArea,
    cnMean: hydro250.get('cn'),
    annualRunoff: hydro250.get('runoff'),
    maxDailyRain: maxDailyRain,
    lc: groupedArea(landCover, geom, 30),
    tex: groupedArea(texture, geom, 250),
    hsg: groupedArea(hsg, geom, 250),
    clim: clim.reduceColumns(ee.Reducer.toList(7), ['month', 'rain', 'et', 'runoff_mm', 'ndvi', 'temp_c', 'pet_mm']).get('list'),
    annualSeries: annualSeries.reduceColumns(ee.Reducer.toList(2), ['year', 'rain']).get('list'),
    etYears: etYears
  });
}

function classifyAridity(ai) {
  if (ai === null || isNaN(ai) || !isFinite(ai)) { return 'N/A'; }
  if (ai < 0.05) { return 'Hyper-arid (AI < 0.05)'; }
  if (ai < 0.20) { return 'Arid (0.05 - 0.20)'; }
  if (ai < 0.50) { return 'Semi-arid (0.20 - 0.50)'; }
  if (ai < 0.65) { return 'Dry sub-humid (0.50 - 0.65)'; }
  return 'Humid (AI >= 0.65)';
}

function summarizeCatchment(raw, name, y0, y1) {
  var clim = (raw.clim || []).map(function (c) {
    return c.map(function (v) { return v === -9999 ? null : v; });
  });
  var monthly = MONTHS.map(function (mLabel, idx) {
    var rowMatch = clim[idx] || [idx + 1, null, null, null, null, null, null];
    return {
      monthIdx: idx, month: mLabel, rain: rowMatch[1], et: rowMatch[2],
      runoffMm: rowMatch[3], ndvi: rowMatch[4], tempC: rowMatch[5], petMm: rowMatch[6]
    };
  });

  var annualRain = monthly.reduce(function (s, x) { return s + (x.rain || 0); }, 0);
  var annualEt = monthly.reduce(function (s, x) { return s + (x.et || 0); }, 0);
  var annualPet = monthly.reduce(function (s, x) { return s + (x.petMm || 0); }, 0);
  var waterBalance = annualRain - annualEt;
  var etRatio = annualRain > 0 ? (annualEt / annualRain) : null;
  var petRatio = annualRain > 0 ? (annualPet / annualRain) : null;
  var aridityIndex = annualPet > 0 ? (annualRain / annualPet) : null;

  var validTemps = monthly.map(function (x) { return x.tempC; }).filter(function (v) { return v !== null && !isNaN(v); });
  var meanTempC = validTemps.length ? (validTemps.reduce(function (s, v) { return s + v; }, 0) / validTemps.length) : null;
  var sortedTemp = validTemps.length ? monthly.slice().sort(function (a, b) { return (b.tempC || -999) - (a.tempC || -999); }) : [];
  var warmestMonthObj = sortedTemp.length ? sortedTemp[0] : null;
  var coolestMonthObj = sortedTemp.length ? sortedTemp[sortedTemp.length - 1] : null;

  var rawAnnual = (raw.annualSeries || []).map(function (item) {
    return {
      year: item[0],
      rain: (item[1] === -9999 || item[1] === null || item[1] === undefined) ? null : item[1]
    };
  });
  var validAnnual = rawAnnual.filter(function (x) { return x.rain !== null && !isNaN(x.rain); });
  var periodMeanRain = validAnnual.length
    ? (validAnnual.reduce(function (s, x) { return s + x.rain; }, 0) / validAnnual.length)
    : annualRain;

  var trend = fitRainfallTrends(rawAnnual);

  var annualRows = rawAnnual.map(function (x) {
    var anomMm = (x.rain !== null && periodMeanRain !== null) ? (x.rain - periodMeanRain) : null;
    var anomPct = (anomMm !== null && periodMeanRain > 0) ? (100 * anomMm / periodMeanRain) : null;
    var olsLine = (trend.olsSlopePerYr !== null && trend.olsIntercept !== null && x.year !== null)
      ? (trend.olsIntercept + trend.olsSlopePerYr * Number(x.year)) : null;
    var senLine = (trend.senSlopePerYr !== null && trend.senIntercept !== null && x.year !== null)
      ? (trend.senIntercept + trend.senSlopePerYr * Number(x.year)) : null;
    return {
      year: x.year, rain: x.rain, meanRain: periodMeanRain,
      anomalyMm: anomMm, anomalyPct: anomPct, olsMm: olsLine, senMm: senLine
    };
  });

  var sortedRain = monthly.slice().sort(function (a, b) { return (b.rain || 0) - (a.rain || 0); });
  var wettest = sortedRain[0] || {month: '-', rain: 0};
  var top3Rain = sortedRain.slice(0, 3).reduce(function (s, x) { return s + (x.rain || 0); }, 0);
  var top3Share = annualRain > 0 ? (100 * top3Rain / annualRain) : null;
  var top3Months = sortedRain.slice(0, 3).map(function (x) { return x.month; }).join(', ');

  var peakRunoffObj = monthly.slice().sort(function (a, b) { return (b.runoffMm || 0) - (a.runoffMm || 0); })[0] || {month: '-', runoffMm: 0};

  var validNdvi = monthly.map(function (x) { return x.ndvi; }).filter(function (v) { return v !== null && !isNaN(v); });
  var meanNdvi = validNdvi.length ? (validNdvi.reduce(function (s, v) { return s + v; }, 0) / validNdvi.length) : null;

  var cnVal = (raw.cnMean !== null && raw.cnMean !== undefined && !isNaN(raw.cnMean)) ? raw.cnMean : null;
  var retentionS = (cnVal !== null && cnVal > 0) ? Math.max(0, (25400.0 / cnVal) - 254.0) : null;
  var runoffMm = (raw.annualRunoff !== null && raw.annualRunoff !== undefined && !isNaN(raw.annualRunoff)) ? raw.annualRunoff : null;
  var runoffCoeff = (runoffMm !== null && annualRain > 0) ? (runoffMm / annualRain) : null;
  var areaVal = raw.area || 0;
  var dischargeCms = (runoffMm !== null && areaVal > 0) ? ((runoffMm * areaVal * 1000.0) / 31557600.0) : null;

  function pct(groups, total) {
    if (!groups || !groups.length || !total || total <= 0) { return []; }
    return groups.map(function (g) { return [g.cls, g.sum, 100 * g.sum / total]; })
      .sort(function (a, b) { return b[1] - a[1]; });
  }

  var lcGroups = raw.lc || [], texGroups = raw.tex || [], hsgGroups = raw.hsg || [];
  var lc = pct(lcGroups, lcGroups.reduce(function (s, g) { return s + (g.sum || 0); }, 0));
  var tex = pct(texGroups, texGroups.reduce(function (s, g) { return s + (g.sum || 0); }, 0));
  var soil = pct(hsgGroups, hsgGroups.reduce(function (s, g) { return s + (g.sum || 0); }, 0));

  var waterVal = raw.water || 0;
  var waterPct = areaVal > 0 ? (100 * waterVal / areaVal) : null;
  var demObj = raw.dem || {}, slopeObj = raw.slopeStats || {}, centreObj = raw.centre || [null, null];
  var reliefM = (demObj.elevation_max !== null && demObj.elevation_min !== null &&
    demObj.elevation_max !== undefined && demObj.elevation_min !== undefined)
    ? (demObj.elevation_max - demObj.elevation_min) : null;

  return {
    name: name, area: areaVal, centreLon: centreObj[0], centreLat: centreObj[1],
    elevMin: demObj.elevation_min, elevMean: demObj.elevation_mean, elevMax: demObj.elevation_max,
    elevP10: demObj.elevation_p10, elevP90: demObj.elevation_p90, reliefM: reliefM,
    slopeMean: slopeObj.slope_mean, slopeMax: slopeObj.slope_max,
    water: waterVal, waterPct: waterPct, annualRain: annualRain, maxDailyRain: raw.maxDailyRain,
    periodMeanRain: periodMeanRain, trend: trend, annualEt: annualEt, annualPet: annualPet,
    waterBalance: waterBalance, etRatio: etRatio, petRatio: petRatio,
    aridityIndex: aridityIndex, aridityClass: classifyAridity(aridityIndex),
    meanTempC: meanTempC,
    warmestMonth: warmestMonthObj ? (warmestMonthObj.month + ' ' + fmt(warmestMonthObj.tempC, 1) + 'C') : '-',
    coolestMonth: coolestMonthObj ? (coolestMonthObj.month + ' ' + fmt(coolestMonthObj.tempC, 1) + 'C') : '-',
    wettestMonth: wettest.month, wettestRain: wettest.rain,
    top3Months: top3Months, top3Share: top3Share,
    peakRunoffMonth: peakRunoffObj.month, peakRunoffMm: peakRunoffObj.runoffMm,
    meanNdvi: meanNdvi, cnMean: cnVal, retentionS: retentionS,
    runoffMm: runoffMm, runoffCoeff: runoffCoeff, dischargeCms: dischargeCms,
    lc: lc, tex: tex, soil: soil,
    mainLc: lc.length ? ((LC_NAMES[lc[0][0]] || String(lc[0][0])) + ' (' + fmt(lc[0][2], 0) + '%)') : 'N/A',
    mainTex: tex.length ? ((TEXTURE_NAMES[tex[0][0]] || String(tex[0][0])) + ' (' + fmt(tex[0][2], 0) + '%)') : 'N/A',
    mainSoil: soil.length ? ((HSG_NAMES[soil[0][0]] || String(soil[0][0])) + ' (' + fmt(soil[0][2], 0) + '%)') : 'N/A',
    monthly: monthly, annualRows: annualRows, etYears: raw.etYears, period: y0 + ' to ' + y1
  };
}

function buildSummaryFeature(s, tag) {
  var t = s.trend || {};
  return ee.Feature(null, {
    'Catchment slot': tag || 'Single', 'Area name': s.name, 'Area sq km': s.area,
    'Centre latitude': s.centreLat, 'Centre longitude': s.centreLon,
    'Elevation min m': s.elevMin, 'Elevation mean m': s.elevMean, 'Elevation max m': s.elevMax,
    'Relief m': s.reliefM, 'Slope mean deg': s.slopeMean, 'Slope max deg': s.slopeMax,
    'Annual rainfall mm': s.annualRain, 'Max daily rain mm': s.maxDailyRain,
    'OLS slope mm/yr2': t.olsSlopePerYr, 'OLS slope mm/dec': t.olsSlopePerDecade,
    'OLS R2': t.olsR2, 'OLS p-value': t.olsPValue, 'MK S': t.mkS, 'MK Z': t.mkZ,
    'MK p-value': t.mkPValue, 'Sen slope mm/yr2': t.senSlopePerYr, 'Sen slope mm/dec': t.senSlopePerDecade,
    'Annual actual ET mm': s.annualEt, 'Annual potential ET mm': s.annualPet,
    'Water balance P-ETa mm': s.waterBalance, 'ETa/P ratio': s.etRatio, 'PET/P ratio': s.petRatio,
    'Aridity index P/PET': s.aridityIndex, 'Aridity class': s.aridityClass, 'Mean temp C': s.meanTempC,
    'SCS CN AMC II': s.cnMean, 'SCS retention S mm': s.retentionS, 'Est runoff mm/yr': s.runoffMm,
    'Peak runoff month': s.peakRunoffMonth, 'Peak monthly runoff mm': s.peakRunoffMm,
    'Runoff coeff Q/P': s.runoffCoeff, 'Est mean discharge m3/s': s.dischargeCms,
    'Wettest month': s.wettestMonth, 'Top 3 months': s.top3Months, 'Top 3 rain share pct': s.top3Share,
    'Mean NDVI': s.meanNdvi, 'Surface water sq km': s.water, 'Surface water share pct': s.waterPct,
    'Main land cover': s.mainLc, 'Main soil texture': s.mainTex, 'Main soil group': s.mainSoil,
    'Climate period': s.period
  });
}

function buildSeriesFeatures(s, tag) {
  var mFeats = s.monthly.map(function (m) {
    return ee.Feature(null, {
      'Series type': 'Monthly hydrometeorology', 'Catchment slot': tag || 'Single',
      'Area name': s.name, 'Period label': m.month, 'Rainfall mm': m.rain, 'Actual ET mm': m.et,
      'SCS runoff mm': m.runoffMm, 'Potential ET mm': m.petMm,
      'Monthly P-ETa mm': (m.rain !== null && m.et !== null) ? (m.rain - m.et) : null,
      'Temp C': m.tempC, 'Anomaly mm': null, 'Anomaly pct': null, 'OLS trend mm': null,
      'Sen trend mm': null, 'NDVI': m.ndvi, 'Climate period': s.period
    });
  });

  var aFeats = s.annualRows.map(function (a) {
    return ee.Feature(null, {
      'Series type': 'Annual rainfall & trends', 'Catchment slot': tag || 'Single',
      'Area name': s.name, 'Period label': String(a.year), 'Rainfall mm': a.rain,
      'Actual ET mm': null, 'SCS runoff mm': null, 'Potential ET mm': null, 'Monthly P-ETa mm': null,
      'Temp C': null, 'Anomaly mm': a.anomalyMm, 'Anomaly pct': a.anomalyPct,
      'OLS trend mm': a.olsMm, 'Sen trend mm': a.senMm, 'NDVI': null, 'Climate period': s.period
    });
  });

  return mFeats.concat(aFeats);
}

// ===========================================================================
// MAP LAYERS & CHARTS
// ===========================================================================
function addCatchmentMapLayers(geom, s, suffix, showLandCoverDefault, chirps, rainYears) {
  var tag = suffix ? (' [' + suffix + ']') : '';
  var elevName = 'Elevation (m)' + tag;
  var slopeName = 'Slope (degrees)' + tag;
  var hsgName = 'Hydrologic soil group' + tag;
  var cnName = 'SCS Curve Number (AMC II)' + tag;
  var rainName = 'Mean annual rainfall (mm)' + tag;
  var waterName = 'Surface water occurrence (%)' + tag;
  var lcName = 'Land cover (WorldCover 2021)' + tag;

  var p10 = (s.elevP10 !== null && s.elevP10 !== undefined && !isNaN(s.elevP10)) ? s.elevP10 : 0;
  var p90 = (s.elevP90 !== null && s.elevP90 !== undefined && !isNaN(s.elevP90) && s.elevP90 > p10) ? s.elevP90 : (p10 + 100);

  var rainMeanImg = chirps.sum().divide(rainYears).clip(geom);
  var gswOcc = gsw.select('occurrence').unmask(0).updateMask(ee.Image.constant(1).clip(geom)).clip(geom);

  Map.addLayer(dem.clip(geom), {min: p10, max: p90, palette: ['1a9850', 'fee08b', 'd73027', 'ffffff']}, elevName, false);
  Map.addLayer(slope.clip(geom), {min: 0, max: 30, palette: ['ffffff', 'fdae61', 'a50026']}, slopeName, false);
  Map.addLayer(hsg.clip(geom), {min: 1, max: 4, palette: HSG_PALETTE}, hsgName, false);
  Map.addLayer(cnImage.clip(geom), {min: 35, max: 95, palette: ['edf8fb', '66c2a4', 'feb24c', 'f03b20']}, cnName, false);
  Map.addLayer(rainMeanImg, {min: 500, max: 4000, palette: ['ffffcc', '41b6c4', '081d58']}, rainName, false);
  Map.addLayer(gswOcc.updateMask(gswOcc.gt(0)), {min: 0, max: 100, palette: ['deebf7', '4292c6', '08306b']}, waterName, false);
  Map.addLayer(landCover.clip(geom), {min: 10, max: 100, palette: LC_PALETTE}, lcName, !!showLandCoverDefault);

  registerRampLegend(elevName, elevName, ['1a9850', 'fee08b', 'd73027', 'ffffff'], fmt(p10, 0), fmt(p90, 0), '10th to 90th percentile elevation (SRTM 30m)');
  registerRampLegend(slopeName, slopeName, ['ffffff', 'fdae61', 'a50026'], '0', '30', 'Terrain slope in degrees');
  registerClassLegend(hsgName, 'Hydrologic soil group' + tag, [HSG_NAMES[1], HSG_NAMES[2], HSG_NAMES[3], HSG_NAMES[4]], HSG_PALETTE);
  registerRampLegend(cnName, cnName, ['edf8fb', '66c2a4', 'feb24c', 'f03b20'], '35', '95', 'SCS CN (AMC II) from WorldCover + HSG');
  registerRampLegend(rainName, rainName, ['ffffcc', '41b6c4', '081d58'], '500', '4000', 'CHIRPS mean annual mm/yr');
  registerRampLegend(waterName, waterName, ['deebf7', '4292c6', '08306b'], '0%', '100%', 'JRC GSW occurrence (1984-2021)');

  var lcClasses = s.lc.map(function (x) { return x[0]; });
  if (lcClasses.length) {
    registerClassLegend(
      lcName, 'Land cover' + tag,
      lcClasses.map(function (c) { return LC_NAMES[c] || String(c); }),
      lcClasses.map(function (c) { return LC_COLORS[c] || '888888'; })
    );
  } else {
    registerClassLegend(lcName, 'Land cover' + tag, ['No classes found'], ['888888']);
  }

  return lcName;
}

function addAnnualRainfallTrendAnomalyChart(s, titlePrefix) {
  var table = {
    cols: [
      {id: 'y', label: 'Year', type: 'string'},
      {id: 'r', label: 'Annual rainfall (mm)', type: 'number'},
      {id: 'ols', label: 'OLS linear trend (mm)', type: 'number'},
      {id: 'sen', label: 'Sen slope trend (mm)', type: 'number'},
      {id: 'a', label: 'Anomaly vs mean (mm)', type: 'number'}
    ],
    rows: s.annualRows.map(function (rowItem) {
      return {
        c: [
          {v: String(rowItem.year)},
          {v: roundTo(rowItem.rain, 0)},
          {v: roundTo(rowItem.olsMm, 0)},
          {v: roundTo(rowItem.senMm, 0)},
          {v: roundTo(rowItem.anomalyMm, 0)}
        ]
      };
    })
  };
  results.add(ui.Chart(table, 'ComboChart', {
    title: titlePrefix + ' (mean: ' + fmt(s.periodMeanRain, 0) + ' mm/yr)',
    seriesType: 'bars',
    series: {
      0: {color: '3b82f6'},
      1: {type: 'line', targetAxisIndex: 0, color: '0f766e', lineWidth: 2.5},
      2: {type: 'line', targetAxisIndex: 0, color: '7c3aed', lineWidth: 2, lineDashStyle: [4, 3]},
      3: {type: 'line', targetAxisIndex: 1, color: 'ea580c', lineWidth: 2, pointSize: 4}
    },
    vAxes: {0: {title: 'Annual rainfall & trends (mm)'}, 1: {title: 'Anomaly (mm)'}},
    legend: {position: 'bottom'}
  }));
  results.add(ui.Label(formatTrendLines(s.trend).join('\n'), TEXT.result));
}

function addMeteorologyCharts(s) {
  var runoffClimTable = {
    cols: [
      {id: 'm', label: 'Month', type: 'string'},
      {id: 'r', label: 'Rainfall (mm)', type: 'number'},
      {id: 'et', label: 'Actual ET (mm)', type: 'number'},
      {id: 'q', label: 'SCS-CN Runoff (mm)', type: 'number'},
      {id: 'ndvi', label: 'NDVI', type: 'number'}
    ],
    rows: s.monthly.map(function (c) {
      return {
        c: [
          {v: c.month},
          {v: roundTo(c.rain, 0)},
          {v: roundTo(c.et, 0)},
          {v: roundTo(c.runoffMm, 0)},
          {v: roundTo(c.ndvi, 2)}
        ]
      };
    })
  };
  results.add(ui.Chart(runoffClimTable, 'ComboChart', {
    title: 'Monthly Rainfall, Actual ET & SCS-CN Runoff (with NDVI)',
    seriesType: 'bars',
    series: {
      0: {color: '1d4ed8'},
      1: {color: 'f59e0b'},
      2: {color: '0d9488'},
      3: {type: 'line', targetAxisIndex: 1, color: '15803d', lineWidth: 3}
    },
    vAxes: {0: {title: 'mm per month'}, 1: {title: 'NDVI (0 to 1)'}},
    legend: {position: 'bottom'}
  }));

  var tempTable = {
    cols: [
      {id: 'm', label: 'Month', type: 'string'},
      {id: 't', label: '2m Air Temp (°C)', type: 'number'},
      {id: 'pet', label: 'Potential ET (mm)', type: 'number'},
      {id: 'wb', label: 'Monthly P - AET (mm)', type: 'number'}
    ],
    rows: s.monthly.map(function (c) {
      var wb = (c.rain !== null && c.et !== null) ? roundTo(c.rain - c.et, 0) : null;
      return {
        c: [
          {v: c.month},
          {v: roundTo(c.tempC, 1)},
          {v: roundTo(c.petMm, 0)},
          {v: wb}
        ]
      };
    })
  };
  results.add(ui.Chart(tempTable, 'ComboChart', {
    title: 'Monthly 2m Temp (°C), PET & Water Surplus/Deficit (P - AET)',
    seriesType: 'line',
    series: {
      0: {color: 'dc2626', lineWidth: 2.5, pointSize: 3},
      1: {color: '64748b', lineWidth: 2, lineDashStyle: [4, 3]},
      2: {type: 'bars', targetAxisIndex: 1, color: '0284c7'}
    },
    vAxes: {0: {title: 'Temp (°C) / PET (mm)'}, 1: {title: 'P - AET (mm)'}},
    legend: {position: 'bottom'}
  }));
}

function renderSingleSnapshot(s, y0, y1) {
  results.add(ui.Label(s.name, TEXT.subhead));

  results.add(ui.Label([
    'MORPHOMETRY & TERRAIN',
    '  Area & centroid     : ' + fmt(s.area, 1) + ' sq km | ' + fmt(s.centreLat, 4) + ' N, ' + fmt(s.centreLon, 4) + ' E',
    '  Elevation (m)     : min ' + fmt(s.elevMin, 0) + ' | p10 ' + fmt(s.elevP10, 0) +
      ' | mean ' + fmt(s.elevMean, 0) + ' | p90 ' + fmt(s.elevP90, 0) + ' | max ' + fmt(s.elevMax, 0),
    '  Total relief      : ' + fmt(s.reliefM, 0) + ' m',
    '  Slope (degrees)   : mean ' + fmt(s.slopeMean, 1) + ' deg | max ' + fmt(s.slopeMax, 1) + ' deg',
    '  Surface water     : ' + fmt(s.water, 2) + ' sq km (' +
      (s.waterPct !== null ? fmt(s.waterPct, 2) + '%' : '-') + ' at >=50% GSW occ.)'
  ].join('\n'), TEXT.result));

  results.add(ui.Label([
    'HYDROMETEOROLOGY, BUDGET & RUNOFF (' + y0 + '-' + y1 + ')',
    '  Mean annual rain  : ' + fmt(s.annualRain, 0) + ' mm/yr | max daily ' + fmt(s.maxDailyRain, 0) + ' mm/day',
    '  Actual ET (MODIS) : ' + fmt(s.annualEt, 0) + ' mm/yr (' + s.etYears + ' yrs) | AET/P = ' +
      (s.etRatio !== null ? fmt(s.etRatio, 2) : '-'),
    '  Pot. ET (ERA5-L)  : ' + fmt(s.annualPet, 0) + ' mm/yr | Aridity AI (P/PET) = ' +
      (s.aridityIndex !== null ? fmt(s.aridityIndex, 2) : '-') + ' [' + s.aridityClass + ']',
    '  Water balance     : ' + (s.waterBalance >= 0 ? '+' : '') + fmt(s.waterBalance, 0) + ' mm/yr (P - AET)',
    '  Air temp (ERA5-L) : mean ' + (s.meanTempC !== null ? fmt(s.meanTempC, 1) + ' C' : '-') +
      ' (warmest ' + s.warmestMonth + ', coolest ' + s.coolestMonth + ')',
    '  Monsoon / season  : wettest ' + s.wettestMonth + ' (' + fmt(s.wettestRain, 0) + ' mm) | top-3 share ' +
      (s.top3Share !== null ? fmt(s.top3Share, 0) + '% (' + s.top3Months + ')' : '-'),
    '  SCS-CN (AMC II)   : CN=' + fmt(s.cnMean, 1) + ' | retention S=' + fmt(s.retentionS, 0) + ' mm',
    '  Est. direct runoff: ' + fmt(s.runoffMm, 0) + ' mm/yr (peak ' + s.peakRunoffMonth + ' ' +
      fmt(s.peakRunoffMm, 0) + ' mm | Q/P ' + (s.runoffCoeff !== null ? fmt(s.runoffCoeff, 2) : '-') + ')',
    '  Est. mean Q       : ' + (s.dischargeCms !== null ? fmt(s.dischargeCms, 2) + ' m3/s' : '-'),
    '  Mean NDVI         : ' + (s.meanNdvi !== null ? fmt(s.meanNdvi, 2) : '-')
  ].join('\n'), TEXT.result));

  results.add(ui.Label([
    'SOILS & LAND COVER DOMINANCE',
    '  Main land cover   : ' + s.mainLc,
    '  Main soil texture : ' + s.mainTex,
    '  Main HSG          : ' + s.mainSoil
  ].join('\n'), TEXT.result));

  addAnnualRainfallTrendAnomalyChart(s, 'Annual Rainfall, OLS & Sen Trend, and Anomaly (' + y0 + '-' + y1 + ')');
  addMeteorologyCharts(s);

  results.add(ui.Chart(simpleTable(['Land cover (ESA WorldCover 2021)', 'Area (sq km)', 'Share (%)'],
    s.lc.map(function (x) {
      return [LC_NAMES[x[0]] || String(x[0]), roundTo(x[1], 1), roundTo(x[2], 1)];
    })), 'Table'));

  results.add(ui.Chart(simpleTable(['Hydrologic soil group', 'Area (sq km)', 'Share (%)'],
    s.soil.map(function (x) {
      return [HSG_NAMES[x[0]] || String(x[0]), roundTo(x[1], 1), roundTo(x[2], 1)];
    })), 'Table'));
}

function addMonthlyComparisonChart(sA, sB, title, yTitle, getValA, getValB, chartType, colors) {
  var tbl = {
    cols: [
      {id: 'm', label: 'Month', type: 'string'},
      {id: 'a', label: getValA.label, type: 'number'},
      {id: 'b', label: getValB.label, type: 'number'}
    ],
    rows: MONTHS.map(function (mLabel, idx) {
      return {
        c: [
          {v: mLabel},
          {v: getValA.fn(sA.monthly[idx])},
          {v: getValB.fn(sB.monthly[idx])}
        ]
      };
    })
  };
  results.add(ui.Chart(tbl, chartType, {
    title: title,
    colors: colors,
    vAxis: {title: yTitle},
    legend: {position: 'bottom'}
  }));
}

function renderComparisonSnapshot(sA, sB, y0, y1) {
  function fmtTrendBrief(sObj) {
    var t = sObj.trend;
    if (!t || t.olsSlopePerYr === null) { return '-'; }
    var senPart = (t.senSlopePerYr !== null)
      ? ('Sen ' + (t.senSlopePerYr >= 0 ? '+' : '') + fmt(t.senSlopePerYr, 1) + ' (MK p=' + formatP(t.mkPValue) + ')')
      : '';
    return 'OLS ' + (t.olsSlopePerYr >= 0 ? '+' : '') + fmt(t.olsSlopePerYr, 1) + ' (p=' + formatP(t.olsPValue) + ') | ' + senPart;
  }

  var compRows = [
    ['Area (sq km)', fmt(sA.area, 1), fmt(sB.area, 1)],
    ['Mean elevation (m)', fmt(sA.elevMean, 0), fmt(sB.elevMean, 0)],
    ['Relief max-min (m)', fmt(sA.reliefM, 0), fmt(sB.reliefM, 0)],
    ['Mean slope (deg)', fmt(sA.slopeMean, 1), fmt(sB.slopeMean, 1)],
    ['Annual rainfall (mm)', fmt(sA.annualRain, 0), fmt(sB.annualRain, 0)],
    ['Max daily rain (mm)', fmt(sA.maxDailyRain, 0), fmt(sB.maxDailyRain, 0)],
    ['OLS & MK/Sen slope', fmtTrendBrief(sA), fmtTrendBrief(sB)],
    ['Annual AET (mm)', fmt(sA.annualEt, 0), fmt(sB.annualEt, 0)],
    ['Annual PET (mm)', fmt(sA.annualPet, 0), fmt(sB.annualPet, 0)],
    ['Aridity AI (P/PET)', sA.aridityIndex !== null ? fmt(sA.aridityIndex, 2) : '-', sB.aridityIndex !== null ? fmt(sB.aridityIndex, 2) : '-'],
    ['Water balance P-AET', (sA.waterBalance >= 0 ? '+' : '') + fmt(sA.waterBalance, 0), (sB.waterBalance >= 0 ? '+' : '') + fmt(sB.waterBalance, 0)],
    ['Mean temp (°C)', sA.meanTempC !== null ? fmt(sA.meanTempC, 1) : '-', sB.meanTempC !== null ? fmt(sB.meanTempC, 1) : '-'],
    ['SCS Curve Number', fmt(sA.cnMean, 1), fmt(sB.cnMean, 1)],
    ['Est. runoff (mm/yr)', fmt(sA.runoffMm, 0), fmt(sB.runoffMm, 0)],
    ['Peak runoff month', sA.peakRunoffMonth + ' (' + fmt(sA.peakRunoffMm, 0) + ' mm)', sB.peakRunoffMonth + ' (' + fmt(sB.peakRunoffMm, 0) + ' mm)'],
    ['Est. discharge (m3/s)', sA.dischargeCms !== null ? fmt(sA.dischargeCms, 2) : '-', sB.dischargeCms !== null ? fmt(sB.dischargeCms, 2) : '-'],
    ['Top 3 months share (%)', sA.top3Share !== null ? fmt(sA.top3Share, 0) + '% (' + sA.top3Months + ')' : '-', sB.top3Share !== null ? fmt(sB.top3Share, 0) + '% (' + sB.top3Months + ')' : '-'],
    ['Mean NDVI', sA.meanNdvi !== null ? fmt(sA.meanNdvi, 2) : '-', sB.meanNdvi !== null ? fmt(sB.meanNdvi, 2) : '-'],
    ['Surface water (sq km)', fmt(sA.water, 2), fmt(sB.water, 2)],
    ['Main land cover', sA.mainLc, sB.mainLc],
    ['Main soil group', sA.mainSoil, sB.mainSoil]
  ];

  results.add(ui.Label('Side-by-side comparison (' + y0 + ' to ' + y1 + ')', TEXT.subhead));
  results.add(ui.Chart(simpleTable(['Engineering Metric', 'A: ' + sA.name, 'B: ' + sB.name], compRows), 'Table'));

  var annCompTable = {
    cols: [
      {id: 'y', label: 'Year', type: 'string'},
      {id: 'a', label: 'Anomaly A (mm)', type: 'number'},
      {id: 'b', label: 'Anomaly B (mm)', type: 'number'}
    ],
    rows: sA.annualRows.map(function (itemA, idx) {
      var itemB = sB.annualRows[idx] || {anomalyMm: null};
      return {c: [{v: String(itemA.year)}, {v: roundTo(itemA.anomalyMm, 0)}, {v: roundTo(itemB.anomalyMm, 0)}]};
    })
  };
  results.add(ui.Chart(annCompTable, 'ColumnChart', {
    title: 'Annual rainfall anomaly (mm vs period mean): A vs B',
    colors: ['e31a1c', '1f78b4'],
    vAxis: {title: 'Anomaly (mm)'},
    legend: {position: 'bottom'}
  }));

  addMonthlyComparisonChart(
    sA, sB, 'Monthly rainfall comparison: A vs B', 'mm per month',
    {label: 'Rain A (mm)', fn: function (m) { return roundTo(m.rain, 0); }},
    {label: 'Rain B (mm)', fn: function (m) { return roundTo(m.rain, 0); }},
    'ColumnChart', ['e31a1c', '1f78b4']
  );
  addMonthlyComparisonChart(
    sA, sB, 'Monthly SCS-CN direct runoff comparison: A vs B', 'Runoff (mm per month)',
    {label: 'SCS-CN Runoff A (mm)', fn: function (m) { return roundTo(m.runoffMm, 0); }},
    {label: 'SCS-CN Runoff B (mm)', fn: function (m) { return roundTo(m.runoffMm, 0); }},
    'ColumnChart', ['ef4444', '2563eb']
  );
  addMonthlyComparisonChart(
    sA, sB, 'Monthly water balance (Rainfall - AET): A vs B', 'mm per month',
    {label: 'P - AET A (mm)', fn: function (m) { return (m.rain !== null && m.et !== null) ? roundTo(m.rain - m.et, 0) : null; }},
    {label: 'P - AET B (mm)', fn: function (m) { return (m.rain !== null && m.et !== null) ? roundTo(m.rain - m.et, 0) : null; }},
    'LineChart', ['e31a1c', '1f78b4']
  );

  renderSingleSnapshot(sA, y0, y1);
  renderSingleSnapshot(sB, y0, y1);
}

// ===========================================================================
// RUN, CLEAR & DRIVE EXPORT
// ===========================================================================
var lastSummaryCollection = null;
var lastSeriesCollection = null;

function setBusy(isBusy) {
  runButton.setDisabled(isBusy);
  clearButton.setDisabled(isBusy);
}

runButton.onClick(function () {
  var isCompare = (appModeSelect.getValue() === COMPARE_MODE);
  var pA = pickerA.get();
  var pB = isCompare ? pickerB.get() : null;

  if (!pA) {
    status.setValue(isCompare ? 'Pick Catchment A first.' : 'Pick an area first.');
    return;
  }
  if (isCompare && !pB) {
    status.setValue('Pick Catchment B before comparing.');
    return;
  }

  var y0 = parseInt(startYear.getValue(), 10);
  var y1 = parseInt(endYear.getValue(), 10);
  if (isNaN(y0) || isNaN(y1) || y0 < 1981 || y1 < y0 || y1 > 2026) {
    status.setValue('Enter a valid year range (e.g., 2015 to 2024).');
    return;
  }

  var start = ee.Date.fromYMD(y0, 1, 1);
  var end = ee.Date.fromYMD(y1 + 1, 1, 1);
  var rainYears = Math.max(1, y1 - y0 + 1);

  setBusy(true);
  status.setValue('Computing hydrometeorology, monthly SCS-CN runoff & trend tests...');
  results.clear();
  resetLegends();
  exportSummaryButton.style().set('shown', false);
  exportSeriesButton.style().set('shown', false);

  var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').filterDate(start, end).select('precipitation');
  var et = ee.ImageCollection('MODIS/061/MOD16A2GF').filterDate(start, end).select('ET')
    .map(function (img) {
      return img.updateMask(img.lt(32700)).multiply(0.1).copyProperties(img, ['system:time_start']);
    });
  var ndvi = ee.ImageCollection('MODIS/061/MOD13Q1').filterDate(start, end).select('NDVI');
  var era5Monthly = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR').filterDate(start, end);
  var etYears = ee.List(et.aggregate_array('system:time_start')
    .map(function (t) { return ee.Date(t).get('year'); })).distinct().size().max(1);

  var jobDict = {
    a: computeCatchmentEE(pA.geometry, y0, y1, rainYears, chirps, et, ndvi, etYears, era5Monthly)
  };
  if (isCompare) {
    jobDict.b = computeCatchmentEE(pB.geometry, y0, y1, rainYears, chirps, et, ndvi, etYears, era5Monthly);
  }

  ee.Dictionary(jobDict).evaluate(function (r, err) {
    setBusy(false);
    if (err) {
      status.setValue('Something went wrong: ' + err);
      return;
    }
    status.setValue('');

    Map.layers().reset();
    var sA = summarizeCatchment(r.a, pA.name, y0, y1);

    if (!isCompare) {
      var defaultLegend = addCatchmentMapLayers(pA.geometry, sA, '', true, chirps, rainYears);
      outlineLayer(pA.geometry, 'Selected area', 'e31a1c');
      finalizeLegendMenu(defaultLegend);

      renderSingleSnapshot(sA, y0, y1);
      lastSummaryCollection = ee.FeatureCollection([buildSummaryFeature(sA, 'A')]);
      lastSeriesCollection = ee.FeatureCollection(buildSeriesFeatures(sA, 'A'));
    } else {
      var sB = summarizeCatchment(r.b, pB.name, y0, y1);
      var defaultLegendA = addCatchmentMapLayers(pA.geometry, sA, 'A', true, chirps, rainYears);
      addCatchmentMapLayers(pB.geometry, sB, 'B', false, chirps, rainYears);
      outlineLayer(pA.geometry, 'Catchment A outline', 'e31a1c');
      outlineLayer(pB.geometry, 'Catchment B outline', '1f78b4');
      Map.centerObject(pA.geometry.union(pB.geometry, 100));
      finalizeLegendMenu(defaultLegendA);

      renderComparisonSnapshot(sA, sB, y0, y1);
      lastSummaryCollection = ee.FeatureCollection([
        buildSummaryFeature(sA, 'A'),
        buildSummaryFeature(sB, 'B')
      ]);
      lastSeriesCollection = ee.FeatureCollection(
        buildSeriesFeatures(sA, 'A').concat(buildSeriesFeatures(sB, 'B'))
      );
    }

    syncActiveMapCursor();
    exportSummaryButton.style().set('shown', true);
    exportSeriesButton.style().set('shown', true);
  });
});

clearButton.onClick(function () {
  Map.layers().reset();
  results.clear();
  resetLegends();
  status.setValue('');
  lastSummaryCollection = null;
  lastSeriesCollection = null;
  exportSummaryButton.style().set('shown', false);
  exportSeriesButton.style().set('shown', false);
  pickerA.refreshOverlays();
  if (appModeSelect.getValue() === COMPARE_MODE) {
    pickerB.refreshOverlays();
  }
  syncActiveMapCursor();
});

exportSummaryButton.onClick(function () {
  if (!lastSummaryCollection) { status.setValue('Run the hydrology module first.'); return; }
  Export.table.toDrive({
    collection: lastSummaryCollection,
    description: 'CatchmentSnapshot_Summary',
    fileFormat: 'CSV'
  });
  status.setValue('Summary CSV export created. Open Tasks (top right) and press Run.');
});

exportSeriesButton.onClick(function () {
  if (!lastSeriesCollection) { status.setValue('Run the hydrology module first.'); return; }
  Export.table.toDrive({
    collection: lastSeriesCollection,
    description: 'CatchmentSnapshot_Series',
    fileFormat: 'CSV'
  });
  status.setValue('Monthly & annual series CSV export created. Open Tasks (top right) and press Run.');
});

Map.setOptions('TERRAIN');
Map.setCenter(75.5, 14.5, 7);
