/**
 * ANDAL Dashboard – script.js
 * Automated Network for Data Acquisition and Logging
 *
 * Alur:
 *   ESP32 → Google Sheets → Apps Script (JSON) → Dashboard
 *
 * Fitur:
 *   - Auto fetch tiap FETCH_INTERVAL ms (default 8 detik)
 *   - Filter data hari ini berdasarkan field `date`
 *   - Update gauge progress bar + nilai
 *   - Statistik MIN/MAX/AVG per hari per parameter
 *   - Grafik gabungan & terpisah (Chart.js)
 *   - Tabel history + filter pencarian
 *   - Dark / Light mode toggle
 *   - Loading overlay + error banner
 */

/* ============================================================
   1. KONFIGURASI
   ============================================================ */
const CONFIG = {
  SHEET_URL:
    'https://script.google.com/macros/s/AKfycbzI8pPn32lA9po9Q0B95Yg2HtCZHSJpRUpVKvMG-COJnv4iw6Usp_1J_2W9UQaeAPdx/exec?action=read',
  FETCH_INTERVAL: 8000,   // ms  (8 detik)
  DATE_FIELD:     'date', // field yang digunakan untuk filter hari ini
};

/** Parameter definitions – consistent order across the entire app */
const PARAMS = [
  {
    key:      'temp',
    label:    'Temperature',
    unit:     '°C',
    color:    '#3b82f6',   // blue
    maxBar:   50,          // max value for progress bar scale
    decimals: 1,
  },
  {
    key:      'hum',
    label:    'Humidity',
    unit:     '%',
    color:    '#06b6d4',   // cyan
    maxBar:   100,
    decimals: 1,
  },
  {
    key:      'volume',
    label:    'Water Volume',
    unit:     'm³',
    color:    '#8b5cf6',   // purple
    maxBar:   10,
    decimals: 2,
  },
  {
    key:      'level',
    label:    'Water Level',
    unit:     '%',
    color:    '#22c55e',   // green
    maxBar:   100,
    decimals: 1,
  },
  {
    key:      'debit',
    label:    'Flow Rate',
    unit:     'm³/h',
    color:    '#f97316',   // orange
    maxBar:   50,
    decimals: 2,
  },
];

/* ============================================================
   2. STATE
   ============================================================ */
let rawData       = [];  // all raw data from API
let todayData     = [];  // today's data only
let chartAll      = null;
let chartSeparate = {};  // { temp, hum, volume, level, debit }
let isFirstLoad   = true;

/* ============================================================
   3. UTILITAS
   ============================================================ */

/**
 * Returns today's date string matching the JSON `date` field format.
 *
 * JSON format: "DD-MM-YY"  (example: "29-04-26" = 29 Apr 2026)
 *   DD = day (2 digits)
 *   MM = month (2 digits)
 *   YY = 2-digit year
 *
 * Sample from sheet: { "date": "29-04-26" }
 */
function getTodayDateString() {
  const now = new Date();
  const yy  = String(now.getFullYear()).slice(-2);   // "26"
  const mm  = String(now.getMonth() + 1).padStart(2, '0'); // "04"
  const dd  = String(now.getDate()).padStart(2, '0');      // "29"
  // ✅ Correct order: DD-MM-YY  → e.g. "29-04-26"
  return `${dd}-${mm}-${yy}`;
}

/** Format a number to a fixed decimal string; returns '–' for NaN */
function fmt(value, decimals = 1) {
  const n = Number(value);
  return isNaN(n) ? '–' : n.toFixed(decimals);
}

/** Compute min / max / avg statistics for an array of numbers */
function calcStats(arr) {
  if (!arr.length) return { min: null, max: null, avg: null };
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
  return { min, max, avg };
}

/** Trigger a flash animation on a value element when it updates */
function flashValue(el) {
  el.classList.remove('value-updated');
  void el.offsetWidth; // reflow
  el.classList.add('value-updated');
}

/** Parse timestamp "DD-MM-YY HH:MM:SS" → Date object */
function parseTimestamp(ts) {
  if (!ts) return new Date();
  // JSON timestamp format: "29-04-26 10:10:10" = DD-MM-YY HH:MM:SS
  const parts = ts.trim().split(' ');
  if (parts.length < 2) return new Date();
  const [datePart, timePart] = parts;
  const [dd, mm, yy] = datePart.split('-'); // ✅ DD-MM-YY
  const fullYear = '20' + yy;               // "2026"
  // Construct ISO string: "2026-04-29T10:10:10"
  return new Date(`${fullYear}-${mm}-${dd}T${timePart}`);
}

/** Format a date string (DD-MM-YY) to human-readable English */
function formatDateID(dateStr) {
  // dateStr: "DD-MM-YY" → e.g. "29-04-26"
  const parts = dateStr.split('-');
  if (parts.length < 3) return dateStr;
  const [dd, mm, yy] = parts; // ✅ correct destructuring order
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${dd} ${months[parseInt(mm, 10) - 1]} 20${yy}`;
}

/* ============================================================
   4. DOM REFERENCES
   ============================================================ */
const loadingOverlay = document.getElementById('loadingOverlay');
const statusBadge    = document.getElementById('statusBadge');
const statusDot      = document.getElementById('statusDot');
const statusLabel    = document.getElementById('statusLabel');
const lastUpdateEl   = document.getElementById('lastUpdate');
const errorBanner    = document.getElementById('errorBanner');
const errorMsg       = document.getElementById('errorMsg');
const errorClose     = document.getElementById('errorClose');
const dateTodayEl    = document.getElementById('dateToday');
const totalReadings  = document.getElementById('totalReadings');
const historyBody    = document.getElementById('historyBody');
const historySearch  = document.getElementById('historySearch');
const rowCount       = document.getElementById('rowCount');
const themeToggle    = document.getElementById('themeToggle');

/* ============================================================
   5. TEMA (DARK / LIGHT)
   ============================================================ */
(function initTheme() {
  const saved = localStorage.getItem('andal-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
})();

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('andal-theme', next);
  // Update chart colors after theme change
  updateChartTheme();
});

/* ============================================================
   6. ERROR BANNER
   ============================================================ */
function showError(msg) {
  errorMsg.textContent = msg;
  errorBanner.classList.add('visible');
  statusBadge.className = 'status-badge error';
  statusLabel.textContent = 'Error';
}

function hideError() {
  errorBanner.classList.remove('visible');
}

errorClose.addEventListener('click', hideError);

/* ============================================================
   7. STATUS BADGE
   ============================================================ */
function setStatus(state, text) {
  statusBadge.className = 'status-badge ' + state;
  statusLabel.textContent = text;
}

function updateLastUpdateTime() {
  const now = new Date();
  const hh  = String(now.getHours()).padStart(2, '0');
  const mm  = String(now.getMinutes()).padStart(2, '0');
  const ss  = String(now.getSeconds()).padStart(2, '0');
  lastUpdateEl.textContent = `Update: ${hh}:${mm}:${ss}`;
}

/* ============================================================
   8. GAUGE PROGRESS BAR UPDATE
   ============================================================ */
function updateGauge(param, value) {
  const valEl = document.getElementById(`val-${param.key}`);
  const barEl = document.getElementById(`bar-${param.key}`);
  if (!valEl || !barEl) return;

  const numVal  = isNaN(Number(value)) ? 0 : Number(value);
  const pct     = Math.min(100, Math.max(0, (numVal / param.maxBar) * 100));
  const display = fmt(value, param.decimals);

  // Animate value
  if (valEl.textContent !== display) {
    valEl.textContent = display;
    flashValue(valEl);
  }

  // Animate bar
  barEl.style.width = pct + '%';
  barEl.setAttribute('aria-valuenow', numVal);
}

function updateAllGauges(latest) {
  PARAMS.forEach(p => {
    updateGauge(p, latest[p.key] ?? '–');
  });
}

/* ============================================================
   9. STATISTIK (MIN / MAX / AVG)
   ============================================================ */
function updateStats(data) {
  PARAMS.forEach(p => {
    const arr    = data.map(d => Number(d[p.key])).filter(n => !isNaN(n));
    const stats  = calcStats(arr);
    const minEl  = document.getElementById(`min-${p.key}`);
    const maxEl  = document.getElementById(`max-${p.key}`);
    const avgEl  = document.getElementById(`avg-${p.key}`);
    if (minEl) minEl.textContent = stats.min !== null ? fmt(stats.min, p.decimals) : '–';
    if (maxEl) maxEl.textContent = stats.max !== null ? fmt(stats.max, p.decimals) : '–';
    if (avgEl) avgEl.textContent = stats.avg !== null ? fmt(stats.avg, p.decimals) : '–';
  });
}

/* ============================================================
   10. CHART.JS – KONFIGURASI UMUM
   ============================================================ */

/** Kembalikan warna teks sesuai tema aktif */
function themeTextColor() {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? '#8890b0'
    : '#5a6380';
}

function themeGridColor() {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'rgba(255,255,255,0.06)'
    : 'rgba(0,0,0,0.06)';
}

/** Opsi dasar line chart */
function baseLineOptions(yLabel = '') {
  return {
    responsive: true,
    maintainAspectRatio: true,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: {
          color: themeTextColor(),
          font:  { family: "'Inter', sans-serif", size: 12 },
          boxWidth: 12,
          padding:  14,
        },
      },
      tooltip: {
        backgroundColor: 'rgba(13,15,26,0.92)',
        titleColor:      '#f0f2ff',
        bodyColor:       '#8890b0',
        borderColor:     'rgba(255,255,255,0.1)',
        borderWidth:     1,
        padding:         10,
        cornerRadius:    8,
      },
    },
    scales: {
      x: {
        type:  'time',
        time:  { unit: 'minute', tooltipFormat: 'HH:mm:ss', displayFormats: { minute: 'HH:mm' } },
        grid:  { color: themeGridColor() },
        ticks: { color: themeTextColor(), font: { size: 11 } },
      },
      y: {
        beginAtZero: false,
        grid:  { color: themeGridColor() },
        ticks: { color: themeTextColor(), font: { size: 11 } },
        title: { display: !!yLabel, text: yLabel, color: themeTextColor(), font: { size: 11 } },
      },
    },
    animation: { duration: 600, easing: 'easeInOutCubic' },
  };
}

/** Buat dataset Chart.js dari PARAMS */
function buildDataset(param, data) {
  return {
    label:           `${param.label} (${param.unit})`,
    data:            data.map(d => ({ x: parseTimestamp(d.timestamp), y: Number(d[param.key]) })),
    borderColor:     param.color,
    backgroundColor: param.color + '22',
    borderWidth:     2,
    pointRadius:     2.5,
    pointHoverRadius: 5,
    fill:            false,
    tension:         0.35,
  };
}

/* ============================================================
   11. INISIALISASI CHARTS
   ============================================================ */
function initCharts() {
  // ---------- Combined Chart ----------
  const ctxAll = document.getElementById('chartAll');
  if (ctxAll) {
    chartAll = new Chart(ctxAll, {
      type: 'line',
      data: { datasets: [] },
      options: baseLineOptions(),
    });
  }

  // ---------- Separate Charts ----------
  PARAMS.forEach(p => {
    const ctx = document.getElementById(`chart${capitalize(p.key)}`);
    if (!ctx) return;
    chartSeparate[p.key] = new Chart(ctx, {
      type: 'line',
      data: { datasets: [] },
      options: baseLineOptions(p.unit),
    });
  });
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/* ============================================================
   12. UPDATE CHARTS
   ============================================================ */
function updateCharts(data) {
  if (!data.length) return;

  // Combined
  if (chartAll) {
    chartAll.data.datasets = PARAMS.map(p => buildDataset(p, data));
    chartAll.options = baseLineOptions();
    chartAll.update('none');
  }

  // Separate
  PARAMS.forEach(p => {
    const chart = chartSeparate[p.key];
    if (!chart) return;
    chart.data.datasets = [buildDataset(p, data)];
    chart.options = baseLineOptions(p.unit);
    chart.update('none');
  });
}

function updateChartTheme() {
  if (chartAll) {
    chartAll.options = baseLineOptions();
    chartAll.update('none');
  }
  PARAMS.forEach(p => {
    const chart = chartSeparate[p.key];
    if (chart) {
      chart.options = baseLineOptions(p.unit);
      chart.update('none');
    }
  });
}

/* ============================================================
   13. HISTORY TABLE
   ============================================================ */
let allHistoryRows = []; // disimpan untuk filter pencarian

function updateHistoryTable(data) {
  allHistoryRows = [...data].reverse(); // terbaru di atas
  renderHistoryRows(allHistoryRows);
}

function renderHistoryRows(rows) {
  rowCount.textContent = `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`;

  if (!rows.length) {
    historyBody.innerHTML = '<tr><td colspan="7" class="empty-row">No data to display</td></tr>';
    return;
  }

  historyBody.innerHTML = rows
    .map((d, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${d.timestamp || '–'}</td>
        <td>${fmt(d.temp, 1)}</td>
        <td>${fmt(d.hum, 1)}</td>
        <td>${fmt(d.volume, 2)}</td>
        <td>${fmt(d.level, 1)}</td>
        <td>${fmt(d.debit, 2)}</td>
      </tr>
    `)
    .join('');
}

historySearch.addEventListener('input', () => {
  const q = historySearch.value.trim().toLowerCase();
  const filtered = q
    ? allHistoryRows.filter(d => (d.timestamp || '').toLowerCase().includes(q))
    : allHistoryRows;
  renderHistoryRows(filtered);
});

/* ============================================================
   14. FILTER TODAY'S DATA
   ============================================================ */
/**
 * JSON `date` field uses "DD-MM-YY" format.
 * e.g. "29-04-26" = 29 April 2026
 * We compare directly against today's date string.
 */
function filterToday(data) {
  const todayStr = getTodayDateString();
  console.log('[ANDAL] Filtering for date:', todayStr, '| Total records:', data.length);
  const filtered = data.filter(d => d[CONFIG.DATE_FIELD] === todayStr);
  console.log('[ANDAL] Records matching today:', filtered.length);
  return filtered;
}

/* ============================================================
   15. MAIN: FETCH & UPDATE
   ============================================================ */
async function fetchData() {
  setStatus('', 'Fetching data…');
  try {
    // Cache-busting timestamp prevents stale responses on GitHub Pages / CDNs
    const url = `${CONFIG.SHEET_URL}&_cb=${Date.now()}`;
    const res = await fetch(url, {
      method:   'GET',
      mode:     'cors',
      redirect: 'follow',
      headers:  { 'Accept': 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawData   = await res.json();
    todayData = filterToday(rawData);

    hideError();
    setStatus('online', 'Online');
    updateLastUpdateTime();

    // Update summary bar
    totalReadings.textContent = todayData.length;

    // Display today date
    const todayStr = getTodayDateString();
    dateTodayEl.textContent = formatDateID(todayStr);

    if (todayData.length) {
      const latest = todayData[todayData.length - 1];
      updateAllGauges(latest);
      updateStats(todayData);
      updateCharts(todayData);
      updateHistoryTable(todayData);
    } else {
      // No data today – clear displays
      clearDashboard();
    }

    // Hide loading overlay after first successful load
    if (isFirstLoad) {
      isFirstLoad = false;
      setTimeout(() => loadingOverlay.classList.add('hidden'), 500);
    }

  } catch (err) {
    console.error('[ANDAL] Fetch error:', err);
    showError(`Failed to fetch data: ${err.message}`);
    setStatus('error', 'Error');

    // Still hide loading overlay after first attempt fails
    if (isFirstLoad) {
      isFirstLoad = false;
      setTimeout(() => loadingOverlay.classList.add('hidden'), 1000);
    }
  }
}

/** Reset tampilan gauge/stats saat tidak ada data hari ini */
function clearDashboard() {
  PARAMS.forEach(p => {
    const valEl = document.getElementById(`val-${p.key}`);
    const barEl = document.getElementById(`bar-${p.key}`);
    if (valEl) valEl.textContent = '–';
    if (barEl) barEl.style.width = '0%';
    ['min', 'max', 'avg'].forEach(stat => {
      const el = document.getElementById(`${stat}-${p.key}`);
      if (el) el.textContent = '–';
    });
  });
  historyBody.innerHTML = '<tr><td colspan="7" class="empty-row">No data for today yet</td></tr>';
  rowCount.textContent = '0 entries';
  totalReadings.textContent = '0';
}

/* ============================================================
   16. TAB SWITCHING (Combined / Individual Charts)
   ============================================================ */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;

    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    document.getElementById(`panel-${tab}`).classList.add('active');
  });
});

/* ============================================================
   17. BOOTSTRAP
   ============================================================ */
initCharts();
fetchData();
setInterval(fetchData, CONFIG.FETCH_INTERVAL);
