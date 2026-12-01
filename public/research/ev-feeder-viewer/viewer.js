'use strict';

const SVG_NS = 'http://www.w3.org/2000/svg';

// =========================================================================
// Fixed IEEE-13 topology (transcribed from generate_ieee13_feeder_data.m).
// buses[1..12] order matches that script's busNames array exactly, so the
// per-node CSV's 1-12 "Node" index maps directly to buses[Node].
// coords are hand-placed to read as a branching tree, not force-computed.
// =========================================================================
const SUBSTATION_V_PU = 1.0604; // fixed slack voltage, see run_scenario_pf.m TUNABLE PARAMETERS

// =========================================================================
// TUNABLE COLOR-TRANSITION THRESHOLDS -- tweak freely, everything below
// derives from these.
// =========================================================================
const VOLTAGE_PU_GREEN = 1.00;   // node fill is fully green at/above this
const VOLTAGE_PU_RED   = 0.95;   // node fill is fully red at/below this (also the pulse-outline cutoff)

const LOADING_PCT_YELLOW = 70;   // feeder-loading bar starts shifting toward yellow at this %
const LOADING_PCT_RED    = 85;   // feeder-loading bar is fully red at/above this %

const LOADING_BAR_MAX_PCT  = 200; // right edge of the feeder-loading bar's scale
const LOADING_BAR_TICK_STEP = 25; // spacing between tick marks on the bar
const LOADING_BAR_X = 10, LOADING_BAR_Y = 20, LOADING_BAR_W = 180, LOADING_BAR_H = 8; // bar geometry, diagram-svg coords

const TOPOLOGY = {
  buses: ['650', '632', '645', '646', '633', '634', '671', '680', '684', '611', '652', '692', '675'],
  coords: {
    '650': { x: 60,  y: 200 },
    '632': { x: 220, y: 200 },
    '671': { x: 520, y: 200 },
    '680': { x: 760, y: 200 },
    '633': { x: 220, y: 110 },
    '634': { x: 340, y: 110 },
    '645': { x: 220, y: 290 },
    '646': { x: 220, y: 370 },
    '692': { x: 520, y: 110 },
    '675': { x: 640, y: 60 },
    '684': { x: 520, y: 290 },
    '611': { x: 420, y: 370 },
    '652': { x: 620, y: 370 },
  },
  edges: [
    { from: '650', to: '632', length_ft: 2000, config: '601' },
    { from: '632', to: '645', length_ft: 500,  config: '603' },
    { from: '645', to: '646', length_ft: 300,  config: '603' },
    { from: '632', to: '633', length_ft: 500,  config: '602' },
    { from: '633', to: '634', length_ft: 0,    config: 'XFM-1' },
    { from: '632', to: '671', length_ft: 2000, config: '601' },
    { from: '671', to: '680', length_ft: 1000, config: '601' },
    { from: '671', to: '684', length_ft: 300,  config: '604' },
    { from: '684', to: '611', length_ft: 300,  config: '605' },
    { from: '684', to: '652', length_ft: 800,  config: '607' },
    { from: '671', to: '692', length_ft: 0,    config: 'switch' },
    { from: '692', to: '675', length_ft: 500,  config: '606' },
  ],
};

// =========================================================================
// Per-config line impedance data, transcribed from the official IEEE 13 Node
// Test Feeder package (raw self/mutual ohm/mile matrices), same source and
// same positive-sequence reduction used in generate_ieee13_feeder_data.m.
// R1/X1 below are the reduced positive-sequence-equivalent ohm/mile values
// actually used by the power-flow solver; "raw" is the official per-phase
// data as published, kept here only for reference in the hover tooltip.
// =========================================================================
const CONFIG_SPECS = {
  '601': {
    kind: 'Overhead, 3-phase (B-A-C-N)', R1: 0.18597, X1: 0.59677,
    raw: 'Zself: 0.3465+j1.0179, 0.3375+j1.0478, 0.3414+j1.0348<br>Zmutual: 0.1560+j0.5017, 0.1580+j0.4236, 0.1535+j0.3849',
  },
  '602': {
    kind: 'Overhead, 3-phase (C-A-B-N)', R1: 0.59207, X1: 0.76023,
    raw: 'Zself: 0.7526+j1.1814, 0.7475+j1.1983, 0.7436+j1.2112<br>Zmutual: 0.1580+j0.4236, 0.1560+j0.5017, 0.1535+j0.3849',
  },
  '603': {
    kind: 'Overhead, 2-phase B-C (C-B-N)', R1: 1.32660, X1: 1.35200,
    raw: 'Zbb: 1.3294+j1.3471<br>Zcc: 1.3238+j1.3569<br>(mutual between B/C ignored -- documented approximation)',
  },
  '604': {
    kind: 'Overhead, 2-phase A-C (A-C-N)', R1: 1.32660, X1: 1.35200,
    raw: 'Zaa: 1.3238+j1.3569<br>Zcc: 1.3294+j1.3471<br>(mutual between A/C ignored -- documented approximation)',
  },
  '605': {
    kind: 'Overhead, 1-phase C only', R1: 1.32920, X1: 1.34750,
    raw: 'Zcc: 1.3292+j1.3475 (exact, single phase present)',
  },
  '606': {
    kind: 'Underground, 3-phase (A-B-C-N)', R1: 0.48747, X1: 0.41513,
    raw: 'Zself: 0.7982+j0.4463, 0.7891+j0.4041, 0.7982+j0.4463<br>Zmutual: 0.3192+j0.0328, 0.2849-j0.0143, 0.3192+j0.0328',
  },
  '607': {
    kind: 'Underground, 1-phase A only', R1: 1.34250, X1: 0.51240,
    raw: 'Zaa: 1.3425+j0.5124 (exact, single phase present)',
  },
  'XFM-1': {
    kind: 'In-line step-down transformer (633-634)', R1: null, X1: null,
    raw: '500 kVA, 4.16 kV (high side), R=1.1%, X=2.0% (nameplate, referred to 4.16 kV base)',
  },
  'switch': {
    kind: 'Normally-closed switch (671-692)', R1: null, X1: null,
    raw: 'Modeled as ~0 impedance (near-zero epsilon, solver never divides by Z)',
  },
};

function edgeDetailHtml(edge) {
  const spec = CONFIG_SPECS[edge.config];
  const rows = [`<strong>${edge.from} – ${edge.to}</strong>`, `Config ${edge.config}: ${spec.kind}`, `Length: ${edge.length_ft} ft`];
  if (spec.R1 !== null) {
    rows.push(`Positive-seq: R1=${spec.R1} Ω/mi, X1=${spec.X1} Ω/mi`);
    const miles = edge.length_ft / 5280;
    rows.push(`This branch: R=${(spec.R1 * miles).toFixed(4)} Ω, X=${(spec.X1 * miles).toFixed(4)} Ω`);
  }
  rows.push(`<span style="color:var(--text-dim)">${spec.raw}</span>`);
  return rows.join('<br>');
}

// =========================================================================
// State
// =========================================================================
const state = {
  hours: [],
  resultsByHour: new Map(),   // hour -> {BaseLoad_kW, EVLoad_kW, TotalLoad_kW, FeederLoading_pct}
  nodesByHour: new Map(),     // hour -> Map(busName -> {P_kW, Q_kvar, Voltage_pu})
  resultsFileName: null,
  nodesFileName: null,
  currentIndex: 0,
  playTimer: null,
  pinnedBus: null,
  nodeEls: new Map(),         // busName -> {circle, group}
  chartXScale: null,
  chartYScale: null,
};

// =========================================================================
// Color scale: green >=1.00 pu, red <=0.95 pu, gradient through yellow
// =========================================================================
const COLOR_RED = [231, 76, 60];
const COLOR_YELLOW = [241, 196, 15];
const COLOR_GREEN = [46, 204, 113];

function lerpChannel(a, b, t) { return Math.round(a + (b - a) * t); }
function lerpColor(c1, c2, t) {
  return `rgb(${lerpChannel(c1[0], c2[0], t)}, ${lerpChannel(c1[1], c2[1], t)}, ${lerpChannel(c1[2], c2[2], t)})`;
}
function voltageColor(v) {
  const t = Math.min(1, Math.max(0, (v - VOLTAGE_PU_RED) / (VOLTAGE_PU_GREEN - VOLTAGE_PU_RED)));
  return t < 0.5 ? lerpColor(COLOR_RED, COLOR_YELLOW, t / 0.5)
                 : lerpColor(COLOR_YELLOW, COLOR_GREEN, (t - 0.5) / 0.5);
}
function loadingColor(pct) {
  if (pct <= 0) return lerpColor(COLOR_GREEN, COLOR_GREEN, 0);
  if (pct <= LOADING_PCT_YELLOW) return lerpColor(COLOR_GREEN, COLOR_YELLOW, pct / LOADING_PCT_YELLOW);
  if (pct <= LOADING_PCT_RED) return lerpColor(COLOR_YELLOW, COLOR_RED, (pct - LOADING_PCT_YELLOW) / (LOADING_PCT_RED - LOADING_PCT_YELLOW));
  return lerpColor(COLOR_RED, COLOR_RED, 0);
}

// =========================================================================
// Static network diagram (built once; never depends on scrub position)
// =========================================================================
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

function buildStaticDiagram() {
  const svg = document.getElementById('diagramSvg');
  svg.innerHTML = '';

  // Feeder loading readout, top-left of diagram (updated every scrub tick)
  const loadingLabel = svgEl('text', {
    id: 'loadingLabel', class: 'loading-label', x: LOADING_BAR_X, y: 12, 'text-anchor': 'start',
  });
  loadingLabel.textContent = 'Feeder loading: --';
  svg.appendChild(loadingLabel);

  // Time readout, top-right of diagram (updated every scrub tick)
  const timeLabel = svgEl('text', {
    id: 'diagramTimeLabel', class: 'loading-label', x: 890, y: 12, 'text-anchor': 'end',
  });
  timeLabel.textContent = '--:--';
  svg.appendChild(timeLabel);

  svg.appendChild(svgEl('rect', {
    class: 'loading-bar-track', x: LOADING_BAR_X, y: LOADING_BAR_Y,
    width: LOADING_BAR_W, height: LOADING_BAR_H, rx: 2,
  }));
  svg.appendChild(svgEl('rect', {
    id: 'loadingBarFill', class: 'loading-bar-fill', x: LOADING_BAR_X, y: LOADING_BAR_Y,
    width: 0, height: LOADING_BAR_H, rx: 2,
  }));
  for (let v = 0; v <= LOADING_BAR_MAX_PCT; v += LOADING_BAR_TICK_STEP) {
    const x = LOADING_BAR_X + (v / LOADING_BAR_MAX_PCT) * LOADING_BAR_W;
    svg.appendChild(svgEl('line', {
      class: 'loading-bar-tick', x1: x, x2: x,
      y1: LOADING_BAR_Y, y2: LOADING_BAR_Y + LOADING_BAR_H + 3,
    }));
    if (v % 50 === 0) {
      const label = svgEl('text', {
        class: 'loading-bar-label', x, y: LOADING_BAR_Y + LOADING_BAR_H + 13,
        'text-anchor': v === 0 ? 'start' : (v === LOADING_BAR_MAX_PCT ? 'end' : 'middle'),
      });
      label.textContent = v;
      svg.appendChild(label);
    }
  }

  // Edges (static: length + config label, drawn once)
  for (const edge of TOPOLOGY.edges) {
    const a = TOPOLOGY.coords[edge.from];
    const b = TOPOLOGY.coords[edge.to];
    svg.appendChild(svgEl('line', {
      class: 'edge-line', x1: a.x, y1: a.y, x2: b.x, y2: b.y,
    }));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const label = svgEl('text', {
      class: 'edge-label', x: mx, y: my - 4, 'text-anchor': 'middle',
    });
    label.textContent = `${edge.length_ft} ft, ${edge.config}`;
    svg.appendChild(label);

    // Wider invisible stroke on top, purely for a comfortable hover hit-target
    const hit = svgEl('line', {
      class: 'edge-hit', x1: a.x, y1: a.y, x2: b.x, y2: b.y,
    });
    hit.addEventListener('mousemove', (ev) => showTooltipHtml(edgeDetailHtml(edge), ev.clientX, ev.clientY));
    hit.addEventListener('mouseleave', hideTooltip);
    svg.appendChild(hit);
  }

  // Nodes
  for (const bus of TOPOLOGY.buses) {
    const c = TOPOLOGY.coords[bus];
    const group = svgEl('g', { class: 'node-group', 'data-bus': bus });

    const circle = svgEl('circle', {
      class: 'node-circle', cx: c.x, cy: c.y, r: 16, fill: '#888',
    });
    const label = svgEl('text', {
      class: 'node-label', x: c.x, y: c.y + 4, 'text-anchor': 'middle',
    });
    label.textContent = bus;

    group.appendChild(circle);
    group.appendChild(label);
    svg.appendChild(group);

    state.nodeEls.set(bus, { circle });

    group.addEventListener('mousemove', (ev) => showTooltip(bus, ev.clientX, ev.clientY));
    group.addEventListener('mouseleave', hideTooltip);
    group.addEventListener('click', (ev) => { ev.stopPropagation(); togglePin(bus); });
  }

  // Bus 650 is fixed voltage, never varies -- color it once, statically.
  state.nodeEls.get('650').circle.setAttribute('fill', voltageColor(SUBSTATION_V_PU));
}

// =========================================================================
// CSV parsing (schema has no embedded commas/quotes -- plain split is fine)
// =========================================================================
function parseCsvLines(text) {
  return text.split(/\r?\n/).filter((l) => l.trim().length > 0);
}

function detectAndParseCsv(fileName, text) {
  const lines = parseCsvLines(text);
  if (lines.length < 2) return { error: `${fileName}: file is empty or has no data rows.` };
  const header = lines[0].split(',').map((h) => h.trim());

  if (header.includes('BaseLoad_kW') && header.includes('TotalLoad_kW')) {
    return { type: 'results', data: parseResultsRows(header, lines) };
  }
  if (header.includes('Node') && header.includes('P_kW') && header.includes('Q_kvar')) {
    return { type: 'nodes', data: parseNodesRows(header, lines) };
  }
  return { error: `${fileName}: unrecognized CSV columns (expected a *_pf_results.csv or *_pf_nodes.csv from run_scenario_pf).` };
}

function parseResultsRows(header, lines) {
  const iHour = header.indexOf('Hour');
  const iBase = header.indexOf('BaseLoad_kW');
  const iEv = header.indexOf('EVLoad_kW');
  const iTotal = header.indexOf('TotalLoad_kW');
  const iVoltage = header.indexOf('Voltage_pu');
  const iLoading = header.indexOf('FeederLoading_pct');
  const byHour = new Map();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const hour = parseFloat(cols[iHour]);
    byHour.set(hour, {
      BaseLoad_kW: parseFloat(cols[iBase]),
      EVLoad_kW: parseFloat(cols[iEv]),
      TotalLoad_kW: parseFloat(cols[iTotal]),
      Voltage_pu: iVoltage >= 0 ? parseFloat(cols[iVoltage]) : null,
      FeederLoading_pct: iLoading >= 0 ? parseFloat(cols[iLoading]) : null,
    });
  }
  return byHour;
}

function parseNodesRows(header, lines) {
  const iHour = header.indexOf('Hour');
  const iNode = header.indexOf('Node');
  const iP = header.indexOf('P_kW');
  const iQ = header.indexOf('Q_kvar');
  const iV = header.indexOf('Voltage_pu');
  const byHour = new Map();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const hour = parseFloat(cols[iHour]);
    const nodeIdx = parseInt(cols[iNode], 10); // 1-12
    const busName = TOPOLOGY.buses[nodeIdx];   // buses[0]='650' is never indexed by this
    if (!busName) continue;
    if (!byHour.has(hour)) byHour.set(hour, new Map());
    byHour.get(hour).set(busName, {
      P_kW: parseFloat(cols[iP]),
      Q_kvar: parseFloat(cols[iQ]),
      Voltage_pu: parseFloat(cols[iV]),
    });
  }
  return byHour;
}

function scenarioNameFromFile(fileName) {
  return fileName.replace(/_pf_results\.csv$/i, '').replace(/_pf_nodes\.csv$/i, '');
}

// =========================================================================
// File loading (drag-drop + click-to-browse), auto-routes by CSV header
// =========================================================================
function handleFiles(fileList) {
  const files = Array.from(fileList).filter((f) => /\.csv$/i.test(f.name));
  if (files.length === 0) {
    setStatus('No CSV files found in drop.');
    return;
  }
  let pending = files.length;
  const errors = [];

  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = detectAndParseCsv(file.name, reader.result);
      if (result.error) {
        errors.push(result.error);
      } else if (result.type === 'results') {
        state.resultsByHour = result.data;
        state.resultsFileName = file.name;
      } else if (result.type === 'nodes') {
        state.nodesByHour = result.data;
        state.nodesFileName = file.name;
      }
      pending--;
      if (pending === 0) finishLoad(errors);
    };
    reader.onerror = () => {
      errors.push(`${file.name}: could not read file.`);
      pending--;
      if (pending === 0) finishLoad(errors);
    };
    reader.readAsText(file);
  });
}

function finishLoad(errors) {
  setStatus(errors.join(' '));

  if (state.resultsByHour.size === 0 || state.nodesByHour.size === 0) {
    setStatus((errors.join(' ') + ' Waiting on both a *_pf_results.csv and a *_pf_nodes.csv.').trim());
    return;
  }

  const resultsName = state.resultsFileName ? scenarioNameFromFile(state.resultsFileName) : null;
  const nodesName = state.nodesFileName ? scenarioNameFromFile(state.nodesFileName) : null;
  if (resultsName && nodesName && resultsName !== nodesName) {
    setStatus(`Warning: results file ("${resultsName}") and nodes file ("${nodesName}") look like different scenarios.`);
  }
  document.getElementById('scenarioLabel').textContent = resultsName || nodesName || 'Scenario loaded';

  state.hours = Array.from(state.resultsByHour.keys()).sort((a, b) => a - b);
  state.currentIndex = 0;

  const scrubber = document.getElementById('scrubber');
  scrubber.min = 0;
  scrubber.max = state.hours.length - 1;
  scrubber.value = 0;
  scrubber.disabled = false;
  document.getElementById('playBtn').disabled = false;

  buildChart();
  renderAtIndex(0);
}

function setStatus(msg) {
  document.getElementById('statusMsg').textContent = msg || '';
}

// =========================================================================
// Chart: stacked area (BaseLoad + EVLoad) with a scrub-tracking dot
// =========================================================================
const CHART_MARGIN = { left: 55, right: 15, top: 10, bottom: 24 };
const CHART_W = 900, CHART_H = 220;

function buildChart() {
  const svg = document.getElementById('chartSvg');
  svg.innerHTML = '';

  const plotW = CHART_W - CHART_MARGIN.left - CHART_MARGIN.right;
  const plotH = CHART_H - CHART_MARGIN.top - CHART_MARGIN.bottom;

  const hours = state.hours;
  const hMin = hours[0], hMax = hours[hours.length - 1];
  const maxTotal = Math.max(...hours.map((h) => {
    const r = state.resultsByHour.get(h);
    return r.BaseLoad_kW + r.EVLoad_kW;
  })) * 1.1 || 1;

  const xScale = (h) => CHART_MARGIN.left + ((h - hMin) / (hMax - hMin || 1)) * plotW;
  const yScale = (v) => CHART_MARGIN.top + plotH - (v / maxTotal) * plotH;
  state.chartXScale = xScale;
  state.chartYScale = yScale;
  state.chartHMin = hMin;
  state.chartHMax = hMax;
  state.chartPlotLeft = CHART_MARGIN.left;
  state.chartPlotW = plotW;

  // Axes
  svg.appendChild(svgEl('line', {
    class: 'chart-axis', x1: CHART_MARGIN.left, y1: CHART_MARGIN.top + plotH,
    x2: CHART_W - CHART_MARGIN.right, y2: CHART_MARGIN.top + plotH,
  }));
  svg.appendChild(svgEl('line', {
    class: 'chart-axis', x1: CHART_MARGIN.left, y1: CHART_MARGIN.top,
    x2: CHART_MARGIN.left, y2: CHART_MARGIN.top + plotH,
  }));

  // Y ticks
  const yTickCount = 4;
  for (let i = 0; i <= yTickCount; i++) {
    const v = (maxTotal / yTickCount) * i;
    const y = yScale(v);
    const t = svgEl('text', { class: 'chart-tick-label', x: CHART_MARGIN.left - 6, y: y + 3, 'text-anchor': 'end' });
    t.textContent = Math.round(v);
    svg.appendChild(t);
  }

  // X ticks every 4 hours
  for (let h = Math.ceil(hMin / 4) * 4; h <= hMax; h += 4) {
    const x = xScale(h);
    const t = svgEl('text', { class: 'chart-tick-label', x, y: CHART_MARGIN.top + plotH + 14, 'text-anchor': 'middle' });
    t.textContent = `${h}h`;
    svg.appendChild(t);
  }

  // Stacked area paths
  const basePts = hours.map((h) => [xScale(h), yScale(state.resultsByHour.get(h).BaseLoad_kW)]);
  const topPts = hours.map((h) => [xScale(h), yScale(state.resultsByHour.get(h).BaseLoad_kW + state.resultsByHour.get(h).EVLoad_kW)]);
  const bottomY = yScale(0);

  const baseAreaD = `M ${basePts.map((p) => p.join(',')).join(' L ')} L ${basePts[basePts.length - 1][0]},${bottomY} L ${basePts[0][0]},${bottomY} Z`;
  svg.appendChild(svgEl('path', { class: 'chart-area-base', d: baseAreaD }));

  const evAreaD = `M ${topPts.map((p) => p.join(',')).join(' L ')} L ${basePts.slice().reverse().map((p) => p.join(',')).join(' L ')} Z`;
  svg.appendChild(svgEl('path', { class: 'chart-area-ev', d: evAreaD }));

  // Legend
  const legend = svgEl('text', { x: CHART_MARGIN.left, y: 12, class: 'chart-tick-label' });
  legend.innerHTML = '';
  svg.appendChild(makeLegendSwatch(CHART_MARGIN.left, 12, '#4da3ff', 'Base load'));
  svg.appendChild(makeLegendSwatch(CHART_MARGIN.left + 90, 12, '#ff9f43', 'EV load'));

  // Track line + dot (position set by renderAtIndex)
  const trackLine = svgEl('line', { id: 'chartTrackLine', class: 'chart-track-line', x1: 0, y1: CHART_MARGIN.top, x2: 0, y2: CHART_MARGIN.top + plotH });
  const trackDot = svgEl('circle', { id: 'chartTrackDot', class: 'chart-track-dot', r: 5, cx: 0, cy: 0 });
  svg.appendChild(trackLine);
  svg.appendChild(trackDot);

  // Interactive overlay: click/drag anywhere on the chart to scrub, on top of everything else
  const interactive = svgEl('rect', {
    class: 'chart-interactive',
    x: CHART_MARGIN.left, y: 0, width: plotW, height: CHART_H,
  });
  svg.appendChild(interactive);
  interactive.addEventListener('pointerdown', (ev) => {
    interactive.setPointerCapture(ev.pointerId);
    scrubToClientX(svg, ev.clientX);
  });
  interactive.addEventListener('pointermove', (ev) => {
    if (ev.buttons & 1) scrubToClientX(svg, ev.clientX);
  });
}

function scrubToClientX(svg, clientX) {
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = 0;
  const local = pt.matrixTransform(svg.getScreenCTM().inverse());
  const frac = Math.min(1, Math.max(0, (local.x - state.chartPlotLeft) / (state.chartPlotW || 1)));
  const targetHour = state.chartHMin + frac * (state.chartHMax - state.chartHMin);

  let nearestIdx = 0, nearestDist = Infinity;
  state.hours.forEach((h, i) => {
    const d = Math.abs(h - targetHour);
    if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
  });

  stopPlaying();
  document.getElementById('scrubber').value = nearestIdx;
  renderAtIndex(nearestIdx);
}

function makeLegendSwatch(x, y, color, label) {
  const g = svgEl('g', {});
  g.appendChild(svgEl('rect', { x, y: y - 8, width: 10, height: 10, fill: color }));
  const t = svgEl('text', { class: 'chart-tick-label', x: x + 14, y, 'text-anchor': 'start' });
  t.textContent = label;
  g.appendChild(t);
  return g;
}

// =========================================================================
// Scrub rendering
// =========================================================================
function renderAtIndex(idx) {
  state.currentIndex = idx;
  const hour = state.hours[idx];
  const nodeData = state.nodesByHour.get(hour) || new Map();

  for (const bus of TOPOLOGY.buses) {
    if (bus === '650') continue; // fixed, colored once in buildStaticDiagram
    const info = nodeData.get(bus);
    const els = state.nodeEls.get(bus);
    if (!info) continue;
    els.circle.setAttribute('fill', voltageColor(info.Voltage_pu));
    els.circle.classList.toggle('pulse-alert', info.Voltage_pu <= 0.95);
  }

  const loadingPct = state.resultsByHour.get(hour).FeederLoading_pct;
  document.getElementById('loadingLabel').textContent = `Feeder loading: ${loadingPct.toFixed(1)}%`;
  const barFill = document.getElementById('loadingBarFill');
  const barWidth = Math.min(1, Math.max(0, loadingPct / LOADING_BAR_MAX_PCT)) * LOADING_BAR_W;
  barFill.setAttribute('width', barWidth);
  barFill.style.fill = loadingColor(loadingPct); // inline style beats the stylesheet's .loading-bar-fill rule

  if (state.chartXScale) {
    const r = state.resultsByHour.get(hour);
    const x = state.chartXScale(hour);
    const y = state.chartYScale(r.BaseLoad_kW + r.EVLoad_kW);
    const dot = document.getElementById('chartTrackDot');
    const line = document.getElementById('chartTrackLine');
    if (dot) { dot.setAttribute('cx', x); dot.setAttribute('cy', y); }
    if (line) { line.setAttribute('x1', x); line.setAttribute('x2', x); }
  }

  const hh = Math.floor(hour);
  const mm = Math.round((hour - hh) * 60);
  const hhmm = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  document.getElementById('hourLabel').textContent = hhmm;
  document.getElementById('diagramTimeLabel').textContent = hhmm;

  if (state.pinnedBus) updatePinnedPanel(state.pinnedBus);
}

// =========================================================================
// Tooltip (hover) + pinned panel (click)
// =========================================================================
function busDetailHtml(bus) {
  const hour = state.hours[state.currentIndex];
  let voltage, p, q;
  if (bus === '650') {
    voltage = SUBSTATION_V_PU; p = null; q = null;
  } else {
    const info = (state.nodesByHour.get(hour) || new Map()).get(bus);
    if (!info) return `<strong>Bus ${bus}</strong><br>no data`;
    voltage = info.Voltage_pu; p = info.P_kW; q = info.Q_kvar;
  }
  const rows = [`<strong>Bus ${bus}</strong>`, `Voltage: ${voltage.toFixed(4)} pu`];
  if (p !== null) rows.push(`P: ${p.toFixed(1)} kW`);
  if (q !== null) rows.push(`Q: ${q.toFixed(1)} kvar`);
  if (bus === '650') rows.push('(substation, fixed)');
  return rows.join('<br>');
}

function showTooltip(bus, clientX, clientY) {
  showTooltipHtml(busDetailHtml(bus), clientX, clientY);
}
function showTooltipHtml(html, clientX, clientY) {
  const tip = document.getElementById('tooltip');
  tip.innerHTML = html;
  tip.style.left = `${clientX + 14}px`;
  tip.style.top = `${clientY + 14}px`;
  tip.classList.remove('hidden');
}
function hideTooltip() {
  document.getElementById('tooltip').classList.add('hidden');
}

function togglePin(bus) {
  if (state.pinnedBus === bus) {
    state.pinnedBus = null;
    document.getElementById('pinnedPanel').classList.add('hidden');
  } else {
    state.pinnedBus = bus;
    updatePinnedPanel(bus);
    document.getElementById('pinnedPanel').classList.remove('hidden');
  }
}
function updatePinnedPanel(bus) {
  document.getElementById('pinnedContent').innerHTML = busDetailHtml(bus);
}

// =========================================================================
// Wiring
// =========================================================================
function initDropZone() {
  const zone = document.getElementById('dropZone');
  const input = document.getElementById('fileInput');

  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') input.click(); });
  input.addEventListener('change', () => { if (input.files.length) handleFiles(input.files); });

  ['dragenter', 'dragover'].forEach((evt) => zone.addEventListener(evt, (ev) => {
    ev.preventDefault(); zone.classList.add('dragover');
  }));
  ['dragleave', 'drop'].forEach((evt) => zone.addEventListener(evt, (ev) => {
    ev.preventDefault(); zone.classList.remove('dragover');
  }));
  zone.addEventListener('drop', (ev) => {
    if (ev.dataTransfer.files.length) handleFiles(ev.dataTransfer.files);
  });
}

function initScrubber() {
  const scrubber = document.getElementById('scrubber');
  scrubber.addEventListener('input', () => {
    stopPlaying();
    renderAtIndex(parseInt(scrubber.value, 10));
  });
}

function stopPlaying() {
  if (state.playTimer) { clearInterval(state.playTimer); state.playTimer = null; }
  document.getElementById('playBtn').innerHTML = '&#9654; Play';
}

function initPlayButton() {
  const btn = document.getElementById('playBtn');
  btn.addEventListener('click', () => {
    if (state.playTimer) {
      stopPlaying();
      return;
    }
    btn.innerHTML = '&#10074;&#10074; Pause';
    state.playTimer = setInterval(() => {
      const next = (state.currentIndex + 1) % state.hours.length;
      document.getElementById('scrubber').value = next;
      renderAtIndex(next);
    }, 150);
  });
}

function initPinnedClose() {
  document.getElementById('pinnedClose').addEventListener('click', () => {
    state.pinnedBus = null;
    document.getElementById('pinnedPanel').classList.add('hidden');
  });
}

function init() {
  buildStaticDiagram();
  initDropZone();
  initScrubber();
  initPlayButton();
  initPinnedClose();
}

document.addEventListener('DOMContentLoaded', init);
