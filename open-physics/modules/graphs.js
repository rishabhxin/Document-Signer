(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const PRESETS = [
    { name: 'Position–Time (Uniform Accel.)', xLabel: 'Time t (s)', yLabel: 'Position x (m)', fn: '2*x + 0.5*3*x^2', xMin: 0, xMax: 10 },
    { name: 'Damped Harmonic Motion', xLabel: 'Time t (s)', yLabel: 'Displacement y (m)', fn: '4*exp(-0.2*x)*cos(3*x)', xMin: 0, xMax: 12 },
    { name: 'Velocity–Time', xLabel: 'Time t (s)', yLabel: 'Velocity v (m/s)', fn: '5 + 2.5*x', xMin: 0, xMax: 10 },
    { name: 'Isothermal P–V Curve', xLabel: 'Volume V (L)', yLabel: 'Pressure P (kPa)', fn: '2500 / x', xMin: 5, xMax: 60 },
    { name: 'Double-Slit Intensity', xLabel: 'Screen Pos y (mm)', yLabel: 'Intensity I/I₀', fn: 'cos(x)^2', xMin: -6, xMax: 6 },
  ];

  function parseCsvPoints(text) {
    const pts = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || /^[a-zA-Z#]/.test(line)) continue;
      const parts = line.split(/[,\t;\s]+/).map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        pts.push({ x: parts[0], y: parts[1] });
      }
    }
    return pts.sort((a, b) => a.x - b.x);
  }

  function linearRegression(pts) {
    if (!pts || pts.length < 2) return null;
    const n = pts.length;
    const sx = pts.reduce((s, p) => s + p.x, 0);
    const sy = pts.reduce((s, p) => s + p.y, 0);
    const sxy = pts.reduce((s, p) => s + p.x * p.y, 0);
    const sxx = pts.reduce((s, p) => s + p.x * p.x, 0);
    const den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-12) return null;
    const m = (n * sxy - sx * sy) / den;
    const b = (sy - m * sx) / n;
    const meanY = sy / n;
    const ssTot = pts.reduce((s, p) => s + Math.pow(p.y - meanY, 2), 0);
    const ssRes = pts.reduce((s, p) => s + Math.pow(p.y - (m * p.x + b), 2), 0);
    const r2 = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 1;
    return { slope: m, intercept: b, r2 };
  }

  function trapezoidalArea(pts) {
    if (!pts || pts.length < 2) return 0;
    let area = 0;
    for (let i = 1; i < pts.length; i++) {
      area += 0.5 * (pts[i - 1].y + pts[i].y) * (pts[i].x - pts[i - 1].x);
    }
    return area;
  }

  function renderGraphSvg({ title = 'Scientific Plot', xLabel = 'x', yLabel = 'y', fnExpr = '', fn2Expr = '', dataPts = [], xMin = 0, xMax = 10, showTrend = true }) {
    const W = 720, H = 370, padL = 62, padR = 26, padT = 36, padB = 48;
    const pW = W - padL - padR, pH = H - padT - padB;
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const fnPts = [];
    const fn2Pts = [];
    const steps = 160;
    const spanX = Math.max(1e-6, xMax - xMin);

    if (fnExpr && fnExpr.trim()) {
      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * spanX;
        const y = OP.Units.evalMathExpr(fnExpr, x);
        if (Number.isFinite(y) && Math.abs(y) < 1e7) fnPts.push({ x, y });
      }
    }
    if (fn2Expr && fn2Expr.trim()) {
      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * spanX;
        const y = OP.Units.evalMathExpr(fn2Expr, x);
        if (Number.isFinite(y) && Math.abs(y) < 1e7) fn2Pts.push({ x, y });
      }
    }

    const allPts = [...fnPts, ...fn2Pts, ...dataPts];
    let yMin = allPts.length ? Math.min(...allPts.map((p) => p.y)) : 0;
    let yMax = allPts.length ? Math.max(...allPts.map((p) => p.y)) : 10;
    if (Math.abs(yMax - yMin) < 1e-6) { yMin -= 1; yMax += 1; }
    const yPad = (yMax - yMin) * 0.1;
    yMin -= yPad; yMax += yPad;

    const sx = (x) => padL + ((x - xMin) / spanX) * pW;
    const sy = (y) => padT + pH - ((y - yMin) / (yMax - yMin)) * pH;

    let grid = '';
    for (let i = 0; i <= 5; i++) {
      const gx = padL + (i / 5) * pW;
      const xv = xMin + (i / 5) * spanX;
      grid += `<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + pH}" stroke="#EEF0F6" stroke-width="1"/>`;
      grid += `<text x="${gx.toFixed(1)}" y="${padT + pH + 17}" text-anchor="middle" font-size="10.5" fill="#777F95" font-family="Inter, sans-serif">${OP.Units.formatNumber(xv, 3)}</text>`;

      const gy = padT + pH - (i / 5) * pH;
      const yv = yMin + (i / 5) * (yMax - yMin);
      grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + pW}" y2="${gy.toFixed(1)}" stroke="#EEF0F6" stroke-width="1"/>`;
      grid += `<text x="${padL - 8}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#777F95" font-family="Inter, sans-serif">${OP.Units.formatNumber(yv, 3)}</text>`;
    }

    const pathFrom = (pts, col, sw = 2.4) => {
      if (pts.length < 2) return '';
      const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
    };

    const reg = showTrend && dataPts.length >= 2 ? linearRegression(dataPts) : null;
    let trendSvg = '';
    if (reg) {
      const tx1 = dataPts[0].x, tx2 = dataPts[dataPts.length - 1].x;
      trendSvg = `<line x1="${sx(tx1).toFixed(1)}" y1="${sy(reg.slope * tx1 + reg.intercept).toFixed(1)}" x2="${sx(tx2).toFixed(1)}" y2="${sy(reg.slope * tx2 + reg.intercept).toFixed(1)}" stroke="#4D9B78" stroke-width="2" stroke-dasharray="6 4"/>`;
    }

    const dotsSvg = dataPts.map((p) => `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="4.5" fill="#5557D9" stroke="#FFFFFF" stroke-width="1.6"/>`).join('');
    const areaVal = fnPts.length >= 2 ? trapezoidalArea(fnPts) : trapezoidalArea(dataPts);
    const midIdx = Math.floor(fnPts.length / 2);
    const midSlope = fnPts.length > 3 ? (fnPts[midIdx + 1].y - fnPts[midIdx - 1].y) / (fnPts[midIdx + 1].x - fnPts[midIdx - 1].x) : (reg ? reg.slope : NaN);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#FFFFFF;border:1px solid #E7E9F0;border-radius:12px;display:block">
      <rect width="${W}" height="${H}" fill="#FFFFFF" rx="12"/>
      ${grid}
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#20243A" stroke-width="1.6"/>
      <line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#20243A" stroke-width="1.6"/>
      ${pathFrom(fnPts, '#5557D9', 2.6)}
      ${pathFrom(fn2Pts, '#2496AB', 2.2)}
      ${trendSvg}
      ${dotsSvg}
      <text x="${W / 2}" y="22" text-anchor="middle" font-size="13.5" font-weight="700" fill="#20243A" font-family="Manrope, sans-serif">${esc(title)}</text>
      <text x="${padL + pW / 2}" y="${H - 10}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#20243A" font-family="Inter, sans-serif">${esc(xLabel)}</text>
      <text x="16" y="${padT + pH / 2}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#20243A" font-family="Inter, sans-serif" transform="rotate(-90 16 ${padT + pH / 2})">${esc(yLabel)}</text>
    </svg>`;

    return { svg, area: areaVal, midSlope, regression: reg, pointCount: dataPts.length || fnPts.length };
  }

  OP.Graphs = { PRESETS, parseCsvPoints, linearRegression, trapezoidalArea, renderGraphSvg };
})(typeof window !== 'undefined' ? window : globalThis);
