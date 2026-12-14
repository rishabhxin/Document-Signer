(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  function analyzeVectors(a, b, opMode = 'add') {
    const rx = opMode === 'sub' ? a.x - b.x : a.x + b.x;
    const ry = opMode === 'sub' ? a.y - b.y : a.y + b.y;
    const rz = opMode === 'sub' ? a.z - b.z : a.z + b.z;
    const magA = Math.hypot(a.x, a.y, a.z);
    const magB = Math.hypot(b.x, b.y, b.z);
    const magR = Math.hypot(rx, ry, rz);
    const dot = a.x * b.x + a.y * b.y + a.z * b.z;
    const cx = a.y * b.z - a.z * b.y;
    const cy = a.z * b.x - a.x * b.z;
    const cz = a.x * b.y - a.y * b.x;
    const magCross = Math.hypot(cx, cy, cz);
    const cosAng = magA > 0 && magB > 0 ? Math.max(-1, Math.min(1, dot / (magA * magB))) : 1;
    const angleDeg = (Math.acos(cosAng) * 180) / Math.PI;
    const dirR = (Math.atan2(ry, rx) * 180) / Math.PI;

    return {
      resultant: { x: rx, y: ry, z: rz, mag: magR, dirDeg: dirR },
      magA, magB, dot,
      cross: { x: cx, y: cy, z: cz, mag: magCross },
      angleDeg,
    };
  }

  function renderVectorSvg(a, b, opMode = 'add', is3D = false) {
    const W = 560, H = 340, cx = W / 2, cy = H / 2, sc = 18;
    const res = analyzeVectors(a, b, opMode);
    const proj = (v) => is3D
      ? { x: cx + (v.x - v.z * 0.55) * sc, y: cy - (v.y - v.z * 0.35) * sc }
      : { x: cx + v.x * sc, y: cy - v.y * sc };

    const pa = proj(a), pb = proj(b), pr = proj(res.resultant);

    const arrowSvg = (x1, y1, x2, y2, col, lbl) => {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (len < 3) return '';
      const ux = dx / len, uy = dy / len, hl = 10;
      const p1x = x2 - hl * (ux + uy * 0.4), p1y = y2 - hl * (uy - ux * 0.4);
      const p2x = x2 - hl * (ux - uy * 0.4), p2y = y2 - hl * (uy + ux * 0.4);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>
        <polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${col}"/>
        <text x="${(x2 + 8).toFixed(1)}" y="${(y2 - 5).toFixed(1)}" font-size="11.5" font-weight="700" fill="${col}" font-family="Inter, sans-serif">${lbl}</text>`;
    };

    const zAxis = is3D ? `<line x1="${cx}" y1="${cy}" x2="${cx - 120}" y2="${cy + 78}" stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="4 3"/><text x="${cx - 134}" y="${cy + 88}" font-size="11" fill="#777F95">+Z</text>` : '';
    const compA = !is3D ? `<line x1="${pa.x.toFixed(1)}" y1="${pa.y.toFixed(1)}" x2="${pa.x.toFixed(1)}" y2="${cy}" stroke="#5557D9" stroke-opacity="0.35" stroke-dasharray="3 3"/>` : '';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#FFFFFF;border:1px solid #E7E9F0;border-radius:12px;display:block">
      <line x1="20" y1="${cy}" x2="${W - 20}" y2="${cy}" stroke="#CBD5E1" stroke-width="1.4"/>
      <line x1="${cx}" y1="18" x2="${cx}" y2="${H - 18}" stroke="#CBD5E1" stroke-width="1.4"/>
      ${zAxis}
      ${compA}
      <text x="${W - 34}" y="${cy - 8}" font-size="11" fill="#777F95">+X</text>
      <text x="${cx + 8}" y="30" font-size="11" fill="#777F95">+Y</text>
      ${arrowSvg(cx, cy, pa.x, pa.y, '#5557D9', 'A')}
      ${arrowSvg(cx, cy, pb.x, pb.y, '#2496AB', 'B')}
      ${arrowSvg(cx, cy, pr.x, pr.y, '#4D9B78', opMode === 'sub' ? 'A−B' : 'A+B')}
    </svg>`;

    return { svg, stats: res };
  }

  OP.Vectors = { analyzeVectors, renderVectorSvg };
})(typeof window !== 'undefined' ? window : globalThis);
