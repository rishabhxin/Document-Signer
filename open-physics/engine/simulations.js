(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const SIM_CATEGORIES = ['All', 'Mechanics', 'Electricity & Magnetism', 'Optics', 'Waves', 'Thermodynamics', 'Modern Physics'];

  function drawArrow(ctx, x1, y1, x2, y2, color, label = '', lw = 2.4) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;
    const ux = dx / len, uy = dy / len;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const hl = Math.min(10, len * 0.35);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * (ux + uy * 0.45), y2 - hl * (uy - ux * 0.45));
    ctx.lineTo(x2 - hl * (ux - uy * 0.45), y2 - hl * (uy + ux * 0.45));
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = '600 11.5px Inter, sans-serif';
      ctx.fillText(label, x2 + 6, y2 - 4);
    }
    ctx.restore();
  }

  function clearBg(ctx, W, H, dark) {
    ctx.fillStyle = dark ? '#141827' : '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.06)' : '#EEF0F6';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  const SIMS = [
    /* ================= 1. PROJECTILE MOTION ================= */
    {
      id: 'sim-projectile',
      category: 'Mechanics',
      title: 'Projectile Motion',
      shortDesc: 'Explore 2D parabolic motion with velocity vectors and optional quadratic air drag.',
      modelType: 'Analytical + RK4 Air Drag',
      formula: 'x(t) = v₀cos(θ)·t  |  y(t) = h₀ + v₀sin(θ)·t − ½gt²',
      assumptions: 'Flat ground, constant gravitational acceleration g. Set Drag k > 0 to compare RK4 quadratic air resistance against ideal vacuum.',
      guided: 'Try this: Keep v₀ = 25 m/s and h₀ = 0 m, then sweep angle θ from 30° to 60°. Notice 45° achieves maximum range in vacuum, while air drag lowers the optimal angle.',
      controls: [
        { key: 'v0', label: 'Initial Speed v₀', min: 5, max: 45, step: 1, def: 25, unit: 'm/s' },
        { key: 'angle', label: 'Launch Angle θ', min: 5, max: 85, step: 1, def: 45, unit: '°' },
        { key: 'h0', label: 'Initial Height h₀', min: 0, max: 30, step: 1, def: 0, unit: 'm' },
        { key: 'g', label: 'Gravity g', min: 1.6, max: 20, step: 0.1, def: 9.81, unit: 'm/s²' },
        { key: 'drag', label: 'Air Drag Coeff. k', min: 0, max: 0.06, step: 0.005, def: 0, unit: 'm⁻¹' },
      ],
      init(p) {
        const rad = (p.angle * Math.PI) / 180;
        const vx = p.v0 * Math.cos(rad), vy = p.v0 * Math.sin(rad);
        // Precompute full RK4 path for scaling & comparison
        const path = [{ x: 0, y: p.h0, vx, vy, t: 0 }];
        let x = 0, y = p.h0, cvx = vx, cvy = vy, t = 0;
        const dt = 0.02;
        let maxY = p.h0;
        for (let i = 0; i < 1600; i++) {
          const sp = Math.hypot(cvx, cvy);
          const ax = -p.drag * sp * cvx;
          const ay = -p.g - p.drag * sp * cvy;
          cvx += ax * dt; cvy += ay * dt;
          x += cvx * dt; y += cvy * dt; t += dt;
          if (y > maxY) maxY = y;
          if (y <= 0 && t > 0.03) { path.push({ x, y: 0, vx: cvx, vy: cvy, t }); break; }
          path.push({ x, y, vx: cvx, vy: cvy, t });
        }
        return { t: 0, path, maxY: Math.max(10, maxY), range: Math.max(10, path[path.length - 1].x), totalT: path[path.length - 1].t };
      },
      step(st, p, dt) {
        st.t += dt;
        if (st.t > st.totalT) st.t = 0;
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const padL = 48, padB = 40, padT = 26, padR = 26;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const scale = Math.min(plotW / (st.range * 1.12), plotH / (st.maxY * 1.18));
        const sx = (x) => padL + x * scale;
        const sy = (y) => H - padB - y * scale;

        // Ground & axes
        ctx.strokeStyle = dark ? '#94A3B8' : '#20243A';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();

        // Ideal vacuum reference (dashed when drag > 0)
        if (p.drag > 0) {
          const rad = (p.angle * Math.PI) / 180;
          const vx0 = p.v0 * Math.cos(rad), vy0 = p.v0 * Math.sin(rad);
          const Tv = (vy0 + Math.sqrt(vy0 * vy0 + 2 * p.g * p.h0)) / p.g;
          ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#63C7D9'; ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let k = 0; k <= 60; k++) {
            const tt = (k / 60) * Tv;
            const px = sx(vx0 * tt), py = sy(p.h0 + vy0 * tt - 0.5 * p.g * tt * tt);
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke(); ctx.restore();
        }

        // Actual trajectory
        ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        st.path.forEach((pt, idx) => {
          const px = sx(pt.x), py = sy(pt.y);
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();

        // Current projectile state
        const idx = Math.min(st.path.length - 1, Math.floor((st.t / Math.max(0.01, st.totalT)) * (st.path.length - 1)));
        const cur = st.path[idx] || st.path[0];
        const bx = sx(cur.x), by = sy(cur.y);
        drawArrow(ctx, bx, by, bx + cur.vx * 2.1, by, '#4D9B78', 'vₓ', 2);
        drawArrow(ctx, bx, by, bx, by - cur.vy * 2.1, '#D69B43', 'vᵧ', 2);
        drawArrow(ctx, bx, by, bx + cur.vx * 2.1, by - cur.vy * 2.1, '#5557D9', 'v', 2.4);

        ctx.fillStyle = '#5557D9';
        ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2; ctx.stroke();

        return [
          { label: 'Range R', value: `${st.range.toFixed(2)} m` },
          { label: 'Max Height H', value: `${st.maxY.toFixed(2)} m` },
          { label: 'Flight Time T', value: `${st.totalT.toFixed(2)} s` },
          { label: 'Current (x, y)', value: `(${cur.x.toFixed(1)}, ${cur.y.toFixed(1)}) m` },
          { label: 'Speed |v|', value: `${Math.hypot(cur.vx, cur.vy).toFixed(2)} m/s` },
        ];
      },
    },

    /* ================= 2. SIMPLE PENDULUM ================= */
    {
      id: 'sim-pendulum',
      category: 'Mechanics',
      title: 'Simple Pendulum (General vs Small-Angle)',
      shortDesc: 'Compare exact RK4 nonlinear pendulum dynamics against the small-angle formula.',
      modelType: 'RK4 Numerical ODE + Small-Angle Comparison',
      formula: 'θ̈ = −(g/L)·sin(θ) − b·θ̇   |   T_small = 2π√(L/g)',
      assumptions: 'Point bob on a rigid massless rod; optional viscous damping b.',
      guided: 'Predict: Increase initial angle θ₀ from 10° to 80°. Notice how the true nonlinear period grows longer than the small-angle approximation T = 2π√(L/g).',
      controls: [
        { key: 'L', label: 'Pendulum Length L', min: 0.4, max: 3.0, step: 0.1, def: 1.5, unit: 'm' },
        { key: 'theta0', label: 'Initial Angle θ₀', min: 5, max: 85, step: 1, def: 35, unit: '°' },
        { key: 'g', label: 'Gravity g', min: 1.6, max: 20, step: 0.1, def: 9.81, unit: 'm/s²' },
        { key: 'damp', label: 'Damping b', min: 0, max: 0.6, step: 0.02, def: 0, unit: 's⁻¹' },
      ],
      init(p) {
        const rad = (p.theta0 * Math.PI) / 180;
        return { th: rad, w: 0, thSmall: rad, wSmall: 0, t: 0 };
      },
      step(st, p, dt) {
        const sub = 4, h = dt / sub;
        for (let i = 0; i < sub; i++) {
          const acc = (th, w) => -(p.g / p.L) * Math.sin(th) - p.damp * w;
          const k1t = st.w, k1w = acc(st.th, st.w);
          const k2t = st.w + 0.5 * h * k1w, k2w = acc(st.th + 0.5 * h * k1t, k2t);
          const k3t = st.w + 0.5 * h * k2w, k3w = acc(st.th + 0.5 * h * k2t, k3t);
          const k4t = st.w + h * k3w, k4w = acc(st.th + h * k3t, k4t);
          st.th += (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
          st.w += (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
          // Small-angle harmonic ghost
          const aS = -(p.g / p.L) * st.thSmall - p.damp * st.wSmall;
          st.wSmall += aS * h;
          st.thSmall += st.wSmall * h;
          st.t += h;
        }
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const ox = W * 0.44, oy = 46;
        const lenPx = Math.min(H - 96, 85 + p.L * 68);
        const gx = ox + lenPx * Math.sin(st.thSmall), gy = oy + lenPx * Math.cos(st.thSmall);
        const bx = ox + lenPx * Math.sin(st.th), by = oy + lenPx * Math.cos(st.th);

        // Pivot & vertical reference
        ctx.strokeStyle = dark ? '#64748B' : '#CBD5E1'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox, oy + lenPx + 18); ctx.stroke(); ctx.setLineDash([]);

        // Small-angle ghost bob
        ctx.strokeStyle = 'rgba(99,199,217,0.65)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(gx, gy); ctx.stroke();
        ctx.fillStyle = 'rgba(99,199,217,0.45)';
        ctx.beginPath(); ctx.arc(gx, gy, 11, 0, Math.PI * 2); ctx.fill();

        // Exact nonlinear bob
        ctx.strokeStyle = dark ? '#E2E8F0' : '#20243A'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(bx, by); ctx.stroke();
        ctx.fillStyle = '#5557D9';
        ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = dark ? '#F8FAFC' : '#20243A';
        ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();

        // Energy bar indicators on right (m = 1 kg normalized)
        const v = p.L * st.w;
        const ke = 0.5 * v * v;
        const pe = p.g * p.L * (1 - Math.cos(st.th));
        const maxE = Math.max(0.01, p.g * p.L * (1 - Math.cos((p.theta0 * Math.PI) / 180)));
        const ex = W - 120, ey = 70, bh = 160;
        ctx.fillStyle = dark ? '#E2E8F0' : '#20243A';
        ctx.font = '600 11px Inter, sans-serif';
        ctx.fillText('KE', ex, ey - 8); ctx.fillText('PE', ex + 44, ey - 8);
        ctx.fillStyle = '#4D9B78'; ctx.fillRect(ex, ey + bh - (ke / maxE) * bh, 26, (ke / maxE) * bh);
        ctx.fillStyle = '#5557D9'; ctx.fillRect(ex + 44, ey + bh - (pe / maxE) * bh, 26, (pe / maxE) * bh);

        const Tsmall = 2 * Math.PI * Math.sqrt(p.L / p.g);
        const rad0 = (p.theta0 * Math.PI) / 180;
        const Texact = Tsmall * (1 + (1 / 16) * rad0 * rad0 + (11 / 3072) * Math.pow(rad0, 4));

        return [
          { label: 'Angle θ', value: `${(st.th * 180 / Math.PI).toFixed(1)}°` },
          { label: 'T (Small-Angle)', value: `${Tsmall.toFixed(3)} s` },
          { label: 'T (Exact)', value: `${Texact.toFixed(3)} s` },
          { label: 'KE / PE (1 kg)', value: `${ke.toFixed(2)} / ${pe.toFixed(2)} J` },
        ];
      },
    },

    /* ================= 3. NEWTON'S LAWS & FREE-BODY DIAGRAM ================= */
    {
      id: 'sim-newton',
      category: 'Mechanics',
      title: 'Newton’s Laws & Free-Body Diagram',
      shortDesc: 'Apply forces on a block with friction and incline angle while inspecting live FBD vectors.',
      modelType: 'Exact Analytical Rigid-Body Dynamics',
      formula: 'F_net = F_app − mg·sin(θ) − μ·N  |  N = mg·cos(θ)  |  a = F_net / m',
      assumptions: 'Rigid block sliding without tipping; kinetic friction coefficient μ.',
      guided: 'Experiment: Set incline θ = 20° and increase applied force F until the net force overcomes gravity + friction and reverses motion up the slope.',
      controls: [
        { key: 'm', label: 'Block Mass m', min: 1, max: 25, step: 1, def: 5, unit: 'kg' },
        { key: 'Fapp', label: 'Applied Force F', min: 0, max: 180, step: 2, def: 55, unit: 'N' },
        { key: 'mu', label: 'Friction Coeff. μ', min: 0, max: 0.8, step: 0.05, def: 0.2, unit: '' },
        { key: 'inc', label: 'Incline Angle θ', min: 0, max: 40, step: 1, def: 15, unit: '°' },
      ],
      init() { return { pos: 0, vel: 0 }; },
      step(st, p, dt) {
        const g = 9.81, rad = (p.inc * Math.PI) / 180;
        const N = p.m * g * Math.cos(rad);
        const fMax = p.mu * N;
        const drive = p.Fapp - p.m * g * Math.sin(rad);
        let fNet = 0;
        if (Math.abs(st.vel) < 0.05 && Math.abs(drive) <= fMax) { st.vel = 0; fNet = 0; }
        else {
          const dir = Math.abs(st.vel) >= 0.05 ? Math.sign(st.vel) : Math.sign(drive);
          fNet = drive - dir * fMax;
        }
        const a = fNet / p.m;
        st.vel += a * dt;
        st.pos += st.vel * dt;
        if (st.pos > 16 || st.pos < -8) { st.pos = 0; st.vel = 0; }
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const g = 9.81, rad = (p.inc * Math.PI) / 180;
        const N = p.m * g * Math.cos(rad);
        const fk = p.mu * N;
        const drive = p.Fapp - p.m * g * Math.sin(rad);
        const fNet = Math.abs(st.vel) < 0.05 && Math.abs(drive) <= fk ? 0 : drive - Math.sign(st.vel || drive) * fk;
        const a = fNet / p.m;

        ctx.save();
        ctx.translate(W * 0.28, H * 0.72);
        ctx.rotate(-rad);
        // Ramp surface
        ctx.strokeStyle = dark ? '#94A3B8' : '#20243A'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(W * 0.72, 0); ctx.stroke();

        // Moving block
        const bx = 90 + (st.pos % 14) * 18;
        ctx.fillStyle = '#E9E9FF'; ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.4;
        ctx.fillRect(bx - 28, -46, 56, 46); ctx.strokeRect(bx - 28, -46, 56, 46);
        ctx.fillStyle = '#20243A'; ctx.font = '700 12px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${p.m} kg`, bx, -19); ctx.textAlign = 'left';

        // Free-Body Diagram Vectors
        const sc = 0.75;
        drawArrow(ctx, bx, -23, bx + p.Fapp * sc, -23, '#5557D9', 'F_app', 2.4);
        drawArrow(ctx, bx, -23, bx, -23 - N * sc, '#4D9B78', 'N', 2.2);
        if (fk > 0.5) drawArrow(ctx, bx, -6, bx - Math.sign(st.vel || drive || 1) * fk * sc, -6, '#D69B43', 'f_k', 2.2);
        // Weight mg straight down in world frame
        drawArrow(ctx, bx, -23, bx - p.m * g * Math.sin(rad) * sc, -23 + p.m * g * Math.cos(rad) * sc, '#C94A59', 'mg', 2.2);
        ctx.restore();

        return [
          { label: 'Normal N', value: `${N.toFixed(1)} N` },
          { label: 'Friction f_k', value: `${fk.toFixed(1)} N` },
          { label: 'Net Force', value: `${fNet.toFixed(1)} N` },
          { label: 'Accel. a', value: `${a.toFixed(2)} m/s²` },
          { label: 'Velocity v', value: `${st.vel.toFixed(2)} m/s` },
        ];
      },
    },

    /* ================= 4. COLLISION SIMULATOR ================= */
    {
      id: 'sim-collision',
      category: 'Mechanics',
      title: '1D Elastic & Inelastic Collisions',
      shortDesc: 'Test momentum conservation and kinetic energy loss across elastic and inelastic impacts.',
      modelType: 'Exact Conservation of Momentum',
      formula: 'm₁u₁ + m₂u₂ = m₁v₁ + m₂v₂   |   e = (v₂ − v₁)/(u₁ − u₂)',
      assumptions: 'Isolated frictionless 1D horizontal track; e = 1 (elastic), e = 0 (perfectly inelastic).',
      guided: 'Compare: Run with e = 1.0 (Elastic — KE conserved) vs e = 0.0 (Perfectly Inelastic — blocks stick together, momentum conserved while KE drops).',
      controls: [
        { key: 'm1', label: 'Mass m₁', min: 1, max: 10, step: 0.5, def: 3, unit: 'kg' },
        { key: 'u1', label: 'Velocity u₁', min: -10, max: 12, step: 1, def: 6, unit: 'm/s' },
        { key: 'm2', label: 'Mass m₂', min: 1, max: 10, step: 0.5, def: 5, unit: 'kg' },
        { key: 'u2', label: 'Velocity u₂', min: -10, max: 10, step: 1, def: -2, unit: 'm/s' },
        { key: 'e', label: 'Restitution e', min: 0, max: 1, step: 0.1, def: 1.0, unit: '' },
      ],
      init(p) {
        return { x1: 160, x2: 420, v1: p.u1, v2: p.u2, collided: false, keBefore: 0.5 * p.m1 * p.u1 * p.u1 + 0.5 * p.m2 * p.u2 * p.u2 };
      },
      step(st, p, dt) {
        const pxPerM = 28;
        st.x1 += st.v1 * pxPerM * dt;
        st.x2 += st.v2 * pxPerM * dt;
        const r1 = 20 + p.m1 * 1.8, r2 = 20 + p.m2 * 1.8;
        if (!st.collided && st.x1 + r1 >= st.x2 - r2 && st.v1 > st.v2) {
          const v1f = (p.m1 * st.v1 + p.m2 * st.v2 - p.m2 * p.e * (st.v1 - st.v2)) / (p.m1 + p.m2);
          const v2f = (p.m1 * st.v1 + p.m2 * st.v2 + p.m1 * p.e * (st.v1 - st.v2)) / (p.m1 + p.m2);
          st.v1 = v1f; st.v2 = v2f; st.collided = true;
        }
        if (st.x1 < 30 || st.x2 > 680 || st.x1 > 680 || st.x2 < 30) {
          st.x1 = 160; st.x2 = 420; st.v1 = p.u1; st.v2 = p.u2; st.collided = false;
        }
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const y = H * 0.58;
        ctx.strokeStyle = dark ? '#94A3B8' : '#20243A'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(24, y + 32); ctx.lineTo(W - 24, y + 32); ctx.stroke();
        const r1 = 20 + p.m1 * 1.8, r2 = 20 + p.m2 * 1.8;
        const x1 = Math.max(40, Math.min(W - 40, (st.x1 / 700) * W));
        const x2 = Math.max(40, Math.min(W - 40, (st.x2 / 700) * W));

        ctx.fillStyle = '#5557D9'; ctx.fillRect(x1 - r1, y + 32 - r1 * 1.6, r1 * 2, r1 * 1.6);
        ctx.fillStyle = '#2496AB'; ctx.fillRect(x2 - r2, y + 32 - r2 * 1.6, r2 * 2, r2 * 1.6);
        ctx.fillStyle = '#FFFFFF'; ctx.font = '700 12px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`m₁=${p.m1}`, x1, y + 20 - r1 * 0.6);
        ctx.fillText(`m₂=${p.m2}`, x2, y + 20 - r2 * 0.6); ctx.textAlign = 'left';

        drawArrow(ctx, x1, y - r1 * 1.1, x1 + st.v1 * 9, y - r1 * 1.1, '#5557D9', `v₁=${st.v1.toFixed(1)}`, 2.2);
        drawArrow(ctx, x2, y - r2 * 1.1, x2 + st.v2 * 9, y - r2 * 1.1, '#2496AB', `v₂=${st.v2.toFixed(1)}`, 2.2);

        const pTot = p.m1 * st.v1 + p.m2 * st.v2;
        const keNow = 0.5 * p.m1 * st.v1 * st.v1 + 0.5 * p.m2 * st.v2 * st.v2;
        return [
          { label: 'Total Momentum', value: `${pTot.toFixed(2)} kg·m/s` },
          { label: 'KE Before', value: `${st.keBefore.toFixed(2)} J` },
          { label: 'KE Current', value: `${keNow.toFixed(2)} J` },
          { label: 'Status', value: st.collided ? (p.e === 1 ? 'Elastic Impact' : 'Inelastic Impact') : 'Approaching' },
        ];
      },
    },

    /* ================= 5. CIRCULAR MOTION ================= */
    {
      id: 'sim-circular',
      category: 'Mechanics',
      title: 'Uniform Circular Motion',
      shortDesc: 'Visualise tangential velocity, inward centripetal acceleration, and force.',
      modelType: 'Exact Analytical Kinematics',
      formula: 'a_c = v²/r = ω²r   |   F_c = m·v²/r   |   T = 2πr/v',
      assumptions: 'Constant speed v along a circular path of constant radius r.',
      guided: 'Try this: Double the tangential velocity v while keeping radius r fixed. Observe centripetal force F_c quadruple (F_c ∝ v²).',
      controls: [
        { key: 'r', label: 'Radius r', min: 1, max: 10, step: 0.5, def: 4, unit: 'm' },
        { key: 'v', label: 'Tangential Speed v', min: 1, max: 16, step: 0.5, def: 6, unit: 'm/s' },
        { key: 'm', label: 'Mass m', min: 0.5, max: 10, step: 0.5, def: 2, unit: 'kg' },
      ],
      init() { return { theta: 0 }; },
      step(st, p, dt) { st.theta = (st.theta + (p.v / p.r) * dt) % (2 * Math.PI); },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const cx = W / 2, cy = H / 2;
        const radPx = Math.min(W, H) * 0.22 + p.r * 9;
        ctx.strokeStyle = dark ? '#475569' : '#CBD5E1'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.arc(cx, cy, radPx, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);

        const bx = cx + radPx * Math.cos(st.theta), by = cy - radPx * Math.sin(st.theta);
        ctx.strokeStyle = dark ? '#94A3B8' : '#777F95'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.stroke();

        // Tangential velocity (perpendicular) & Centripetal acceleration (inward)
        const tx = -Math.sin(st.theta), ty = -Math.cos(st.theta);
        const ix = -Math.cos(st.theta), iy = Math.sin(st.theta);
        drawArrow(ctx, bx, by, bx + tx * (24 + p.v * 3), by + ty * (24 + p.v * 3), '#4D9B78', 'v', 2.4);
        drawArrow(ctx, bx, by, bx + ix * Math.min(radPx * 0.78, 22 + (p.v * p.v / p.r) * 2.5), by + iy * Math.min(radPx * 0.78, 22 + (p.v * p.v / p.r) * 2.5), '#5557D9', 'F_c / a_c', 2.4);

        ctx.fillStyle = '#5557D9'; ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = dark ? '#F8FAFC' : '#20243A'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();

        const ac = (p.v * p.v) / p.r, Fc = p.m * ac, omega = p.v / p.r, T = (2 * Math.PI) / omega;
        return [
          { label: 'Centripetal a_c', value: `${ac.toFixed(2)} m/s²` },
          { label: 'Centripetal F_c', value: `${Fc.toFixed(2)} N` },
          { label: 'Angular ω', value: `${omega.toFixed(2)} rad/s` },
          { label: 'Period T', value: `${T.toFixed(2)} s` },
        ];
      },
    },

    /* ================= 6. SPRING-MASS SYSTEM (SHM) ================= */
    {
      id: 'sim-spring',
      category: 'Mechanics',
      title: 'Spring-Mass Oscillator (SHM)',
      shortDesc: 'Simulate Hookean harmonic oscillation with damping, energy exchange and displacement graph.',
      modelType: 'RK4 Damped Harmonic Oscillator',
      formula: 'm·ẍ + c·ẋ + k·x = 0   |   KE = ½mv²   |   PE = ½kx²',
      assumptions: 'Ideal Hookean spring (F = −kx) on a frictionless rail with optional linear viscous damping c.',
      guided: 'Experiment: Set damping c = 0 to watch total mechanical energy remain constant; then raise c to observe underdamped and critically damped decay.',
      controls: [
        { key: 'k', label: 'Spring Constant k', min: 5, max: 80, step: 5, def: 25, unit: 'N/m' },
        { key: 'm', label: 'Mass m', min: 0.5, max: 8, step: 0.5, def: 2, unit: 'kg' },
        { key: 'x0', label: 'Initial Displacement', min: 0.2, max: 2.0, step: 0.1, def: 1.2, unit: 'm' },
        { key: 'c', label: 'Damping c', min: 0, max: 6, step: 0.2, def: 0.4, unit: 'N·s/m' },
      ],
      init(p) { return { x: p.x0, v: 0, hist: [] }; },
      step(st, p, dt) {
        const sub = 4, h = dt / sub;
        for (let i = 0; i < sub; i++) {
          const acc = (x, v) => (-p.k * x - p.c * v) / p.m;
          const k1x = st.v, k1v = acc(st.x, st.v);
          const k2x = st.v + 0.5 * h * k1v, k2v = acc(st.x + 0.5 * h * k1x, k2x);
          const k3x = st.v + 0.5 * h * k2v, k3v = acc(st.x + 0.5 * h * k2x, k3x);
          const k4x = st.v + h * k3v, k4v = acc(st.x + h * k3x, k4x);
          st.x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
          st.v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        }
        st.hist.push(st.x);
        if (st.hist.length > 160) st.hist.shift();
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const wallX = 46, midY = H * 0.34, eqX = W * 0.52;
        const bx = eqX + st.x * 64;

        // Wall
        ctx.fillStyle = dark ? '#334155' : '#E7E9F0'; ctx.fillRect(28, midY - 46, 18, 92);
        // Zig-zag spring coils
        ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(wallX, midY);
        const coils = 12, span = Math.max(24, bx - 26 - wallX);
        for (let i = 1; i <= coils; i++) {
          ctx.lineTo(wallX + (i / coils) * span, midY + (i % 2 === 0 ? -14 : 14));
        }
        ctx.lineTo(bx - 26, midY); ctx.stroke();

        // Mass block
        ctx.fillStyle = '#E9E9FF'; ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.4;
        ctx.fillRect(bx - 26, midY - 26, 52, 52); ctx.strokeRect(bx - 26, midY - 26, 52, 52);

        // Displacement-Time Trace below
        const gy = H * 0.74;
        ctx.strokeStyle = dark ? '#475569' : '#CBD5E1'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(36, gy); ctx.lineTo(W - 24, gy); ctx.stroke();
        ctx.strokeStyle = '#2496AB'; ctx.lineWidth = 2.2; ctx.beginPath();
        st.hist.forEach((v, i) => {
          const px = 36 + (i / 160) * (W - 60), py = gy - v * 28;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();

        const ke = 0.5 * p.m * st.v * st.v, pe = 0.5 * p.k * st.x * st.x;
        const T0 = 2 * Math.PI * Math.sqrt(p.m / p.k);
        return [
          { label: 'Displacement x', value: `${st.x.toFixed(3)} m` },
          { label: 'Velocity v', value: `${st.v.toFixed(2)} m/s` },
          { label: 'KE / PE', value: `${ke.toFixed(2)} / ${pe.toFixed(2)} J` },
          { label: 'Natural Period T₀', value: `${T0.toFixed(3)} s` },
        ];
      },
    },

    /* ================= 7. ELECTRIC FIELD & COULOMB'S LAW ================= */
    {
      id: 'sim-efield',
      category: 'Electricity & Magnetism',
      title: 'Electric Field & Coulomb’s Law',
      shortDesc: 'Visualise 2D electrostatic field vectors, potential cues, and Coulomb forces between charges.',
      modelType: 'Exact Electrostatic Superposition',
      formula: 'E = Σ k_e·qᵢ·r̂ᵢ / rᵢ²   |   F = k_e·|q₁q₂| / r²',
      assumptions: 'Static point charges in vacuum (ε_r = 1). Vector arrows show direction of E-field (outward from +, inward to −).',
      guided: 'Try this: Switch q₂ from negative (−3 µC dipole) to positive (+3 µC) and watch the electric field lines repel at the midpoint.',
      controls: [
        { key: 'q1', label: 'Charge q₁', min: -8, max: 8, step: 1, def: 4, unit: 'µC' },
        { key: 'q2', label: 'Charge q₂', min: -8, max: 8, step: 1, def: -4, unit: 'µC' },
        { key: 'dist', label: 'Separation r', min: 0.2, max: 1.4, step: 0.1, def: 0.6, unit: 'm' },
      ],
      init() { return {}; },
      step() {},
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const cy = H / 2, sepPx = p.dist * 210;
        const x1 = W / 2 - sepPx / 2, x2 = W / 2 + sepPx / 2;

        // Vector field grid
        for (let gx = 36; gx < W - 24; gx += 36) {
          for (let gy = 34; gy < H - 24; gy += 34) {
            const dx1 = gx - x1, dy1 = gy - cy, r1sq = dx1 * dx1 + dy1 * dy1;
            const dx2 = gx - x2, dy2 = gy - cy, r2sq = dx2 * dx2 + dy2 * dy2;
            if (r1sq < 520 || r2sq < 520) continue;
            const ex = (p.q1 * dx1) / Math.pow(r1sq, 1.5) + (p.q2 * dx2) / Math.pow(r2sq, 1.5);
            const ey = (p.q1 * dy1) / Math.pow(r1sq, 1.5) + (p.q2 * dy2) / Math.pow(r2sq, 1.5);
            const mag = Math.hypot(ex, ey);
            if (mag < 1e-9) continue;
            const len = Math.min(20, 9 + Math.log10(1 + mag * 1e5) * 4);
            const col = dark ? 'rgba(99,199,217,0.75)' : 'rgba(85,87,217,0.68)';
            drawArrow(ctx, gx - (ex / mag) * len * 0.4, gy - (ey / mag) * len * 0.4, gx + (ex / mag) * len * 0.6, gy + (ey / mag) * len * 0.6, col, '', 1.5);
          }
        }

        // Draw point charges
        const drawQ = (x, q, lbl) => {
          ctx.fillStyle = q > 0 ? '#C94A59' : q < 0 ? '#5557D9' : '#777F95';
          ctx.beginPath(); ctx.arc(x, cy, 18, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FFFFFF'; ctx.font = '700 13px Inter, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(q > 0 ? `+${q}` : `${q}`, x, cy + 5); ctx.textAlign = 'left';
        };
        drawQ(x1, p.q1, 'q₁'); drawQ(x2, p.q2, 'q₂');

        const ke = OP.Units.CONSTANTS.ke;
        const F = (ke * Math.abs(p.q1 * 1e-6 * p.q2 * 1e-6)) / (p.dist * p.dist);
        const nature = p.q1 * p.q2 === 0 ? 'Neutral' : p.q1 * p.q2 < 0 ? 'Attractive' : 'Repulsive';
        const Emid = Math.abs((ke * (p.q1 * 1e-6 - p.q2 * 1e-6)) / Math.pow(p.dist / 2, 2));
        return [
          { label: 'Coulomb Force F', value: `${F.toFixed(3)} N` },
          { label: 'Interaction', value: nature },
          { label: 'E-Field at Midpoint', value: `${OP.Units.formatNumber(Emid)} N/C` },
          { label: 'Separation r', value: `${p.dist.toFixed(1)} m` },
        ];
      },
    },

    /* ================= 8. CIRCUIT BUILDER & RC CAPACITOR ================= */
    {
      id: 'sim-circuit',
      category: 'Electricity & Magnetism',
      title: 'DC Circuit Topology & RC Capacitor',
      shortDesc: 'Solve Series, Parallel, Mixed resistor circuits and RC Capacitor charging curves.',
      modelType: 'Exact Kirchhoff / Ohm Topology Solver',
      formula: 'I = V/R_eq  |  P = V·I  |  V_C(t) = V₀(1 − e^(−t/RC))',
      assumptions: 'Ideal voltage source with zero internal resistance and ideal lumped components.',
      guided: 'Experiment: Switch Mode from Series (1) to Parallel (2) to see equivalent resistance drop and total current increase, or select RC Charging (4) to inspect τ = R·C.',
      controls: [
        { key: 'mode', label: 'Mode (1:Ser 2:Par 3:Mix 4:RC)', min: 1, max: 4, step: 1, def: 4, unit: '' },
        { key: 'V', label: 'Source Voltage V', min: 1, max: 24, step: 1, def: 12, unit: 'V' },
        { key: 'R1', label: 'Resistor R₁', min: 10, max: 500, step: 10, def: 100, unit: 'Ω' },
        { key: 'R2', label: 'Resistor R₂', min: 10, max: 500, step: 10, def: 200, unit: 'Ω' },
        { key: 'C', label: 'Capacitance C (RC Mode)', min: 100, max: 5000, step: 100, def: 1000, unit: 'µF' },
      ],
      init() { return { t: 0, phase: 0 }; },
      step(st, p, dt) {
        st.t += dt;
        const tau = p.R1 * (p.C * 1e-6);
        if (st.t > Math.max(0.4, 5.5 * tau)) st.t = 0;
        st.phase = (st.phase + dt * 45) % 24;
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const ink = dark ? '#E2E8F0' : '#20243A';
        if (p.mode === 4) {
          // RC Capacitor Charging & Discharging Curve
          const tau = p.R1 * (p.C * 1e-6);
          const tMax = 5 * tau;
          const padL = 56, padB = 44, padT = 32, padR = 28;
          const pW = W - padL - padR, pH = H - padT - padB;
          ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();

          // Charging curve
          ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.8; ctx.beginPath();
          for (let k = 0; k <= 80; k++) {
            const tt = (k / 80) * tMax;
            const vc = p.V * (1 - Math.exp(-tt / tau));
            const px = padL + (tt / tMax) * pW, py = H - padB - (vc / p.V) * pH;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Current marker
          const tc = Math.min(tMax, st.t);
          const vcNow = p.V * (1 - Math.exp(-tc / tau));
          const iNow = (p.V / p.R1) * Math.exp(-tc / tau);
          const mx = padL + (tc / tMax) * pW, my = H - padB - (vcNow / p.V) * pH;
          ctx.fillStyle = '#2496AB'; ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = ink; ctx.font = '600 12px Inter, sans-serif';
          ctx.fillText(`RC Charging Curve (τ = ${(tau * 1000).toFixed(1)} ms)`, padL + 10, padT + 14);

          return [
            { label: 'Time Constant τ', value: `${(tau * 1000).toFixed(1)} ms` },
            { label: 'Capacitor V_C(t)', value: `${vcNow.toFixed(2)} V` },
            { label: 'Current I(t)', value: `${(iNow * 1000).toFixed(1)} mA` },
            { label: 'Stored Charge Q', value: `${(vcNow * p.C).toFixed(0)} µC` },
          ];
        }

        // DC Resistor Network Schematic
        const Req = p.mode === 1 ? p.R1 + p.R2
          : p.mode === 2 ? (p.R1 * p.R2) / (p.R1 + p.R2)
          : p.R1 + (p.R2 * p.R2) / (p.R2 + p.R2);
        const I = p.V / Req;
        const P = p.V * I;

        ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.6;
        ctx.strokeRect(110, 80, W - 220, H - 160);
        // Battery symbol left
        ctx.fillStyle = dark ? '#141827' : '#FFFFFF'; ctx.fillRect(92, H / 2 - 22, 36, 44);
        ctx.strokeStyle = '#C94A59'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(96, H / 2 - 10); ctx.lineTo(124, H / 2 - 10); ctx.stroke();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(103, H / 2 + 10); ctx.lineTo(117, H / 2 + 10); ctx.stroke();

        // Resistors box top
        ctx.fillStyle = '#E9E9FF'; ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2;
        ctx.fillRect(W / 2 - 74, 62, 148, 36); ctx.strokeRect(W / 2 - 74, 62, 148, 36);
        ctx.fillStyle = '#20243A'; ctx.font = '700 12px Inter, sans-serif'; ctx.textAlign = 'center';
        const modeName = p.mode === 1 ? 'Series R₁ + R₂' : p.mode === 2 ? 'Parallel R₁ ∥ R₂' : 'Mixed R₁ + (R₂∥R₂)';
        ctx.fillText(modeName, W / 2, 85); ctx.textAlign = 'left';

        // Animated current dots scaled proportionally to I
        ctx.fillStyle = '#2496AB';
        const nDots = Math.min(12, Math.max(3, Math.round(I * 40)));
        for (let k = 0; k < nDots; k++) {
          const frac = ((k / nDots) + st.phase / 120) % 1;
          const x = 110 + frac * (W - 220);
          ctx.beginPath(); ctx.arc(x, H - 80, 4.5, 0, Math.PI * 2); ctx.fill();
        }

        return [
          { label: 'Topology', value: modeName },
          { label: 'Equiv. R_eq', value: `${Req.toFixed(1)} Ω` },
          { label: 'Total Current I', value: `${(I * 1000).toFixed(1)} mA` },
          { label: 'Total Power P', value: `${P.toFixed(2)} W` },
        ];
      },
    },

    /* ================= 9. OPTICS: LENS, MIRROR & SNELL'S LAW ================= */
    {
      id: 'sim-optics',
      category: 'Optics',
      title: 'Optics Lab: Thin Lens, Mirror & Refraction',
      shortDesc: 'Trace principal rays through convex/concave lenses, mirrors, or Snell’s law & TIR.',
      modelType: 'Exact Paraxial Ray Tracing + Snell’s Law',
      formula: '1/f = 1/v − 1/u   |   m = v/u   |   n₁sin(θ₁) = n₂sin(θ₂)',
      assumptions: 'Thin paraxial lens/mirror or smooth planar refractive boundary.',
      guided: 'Try this: Move object distance u closer than focal length f for a Convex Lens (Mode 1) and watch the real inverted image flip into a magnified virtual upright image.',
      controls: [
        { key: 'mode', label: 'Mode (1:Convex 2:Concave 3:Snell)', min: 1, max: 3, step: 1, def: 1, unit: '' },
        { key: 'f', label: 'Focal Length |f|', min: 5, max: 35, step: 1, def: 15, unit: 'cm' },
        { key: 'u', label: 'Object Dist. / Angle θ₁', min: 5, max: 75, step: 1, def: 30, unit: 'cm/°' },
        { key: 'n1', label: 'Index n₁ (Snell Mode)', min: 1.0, max: 2.4, step: 0.05, def: 1.5, unit: '' },
      ],
      init() { return {}; },
      step() {},
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const cx = W / 2, cy = H / 2;
        const ink = dark ? '#E2E8F0' : '#20243A';

        if (p.mode === 3) {
          // Snell's Law & TIR
          const n1 = p.n1, n2 = 1.0, th1 = (Math.min(85, p.u) * Math.PI) / 180;
          ctx.fillStyle = dark ? 'rgba(99,199,217,0.12)' : 'rgba(99,199,217,0.2)';
          ctx.fillRect(0, cy, W, H - cy);
          ctx.strokeStyle = ink; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
          ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx, 20); ctx.lineTo(cx, H - 20); ctx.stroke(); ctx.setLineDash([]);

          const R = Math.min(W, H) * 0.4;
          drawArrow(ctx, cx - R * Math.sin(th1), cy + R * Math.cos(th1), cx, cy, '#5557D9', `θ₁=${p.u}°`, 2.6);
          drawArrow(ctx, cx, cy, cx + R * Math.sin(th1), cy + R * Math.cos(th1), '#D69B43', 'Reflected', 2);

          const sin2 = (n1 / n2) * Math.sin(th1);
          const crit = n1 > n2 ? `${(Math.asin(n2 / n1) * 180 / Math.PI).toFixed(1)}°` : 'None';
          if (sin2 <= 1) {
            const th2 = Math.asin(sin2);
            drawArrow(ctx, cx, cy, cx + R * Math.sin(th2), cy - R * Math.cos(th2), '#4D9B78', `θ₂=${(th2 * 180 / Math.PI).toFixed(1)}°`, 2.6);
            return [
              { label: 'Incident θ₁', value: `${p.u}° (n₁=${n1.toFixed(2)})` },
              { label: 'Refracted θ₂', value: `${(th2 * 180 / Math.PI).toFixed(2)}° (n₂=1.00)` },
              { label: 'Critical Angle θ_c', value: crit },
              { label: 'Regime', value: 'Refraction' },
            ];
          }
          return [
            { label: 'Incident θ₁', value: `${p.u}° (n₁=${n1.toFixed(2)})` },
            { label: 'Refracted θ₂', value: 'None (TIR)' },
            { label: 'Critical Angle θ_c', value: crit },
            { label: 'Regime', value: 'Total Internal Reflection' },
          ];
        }

        // Convex (1) or Concave (2) Thin Lens Ray Diagram
        const fSigned = p.mode === 1 ? p.f : -p.f;
        const uSigned = -p.u;
        const invV = (1 / fSigned) + (1 / uSigned);
        const v = Math.abs(invV) < 1e-6 ? 9999 : 1 / invV;
        const m = v / uSigned;
        const sc = 4.2;

        // Principal axis & Lens
        ctx.strokeStyle = dark ? '#64748B' : '#94A3B8'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(20, cy); ctx.lineTo(W - 20, cy); ctx.stroke();
        ctx.strokeStyle = '#2496AB'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx, 44); ctx.lineTo(cx, H - 44); ctx.stroke();

        // Focal points F
        [cx - p.f * sc, cx + p.f * sc].forEach((fx) => {
          ctx.fillStyle = '#5557D9'; ctx.beginPath(); ctx.arc(fx, cy, 4, 0, Math.PI * 2); ctx.fill();
        });

        // Object arrow
        const ox = cx - p.u * sc, oh = 48;
        drawArrow(ctx, ox, cy, ox, cy - oh, '#5557D9', 'Object', 3);

        // Principal Ray 1 (parallel -> focal) & Ray 2 (through center)
        const ix = cx + v * sc, ih = oh * m;
        ctx.strokeStyle = '#D69B43'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ox, cy - oh); ctx.lineTo(cx, cy - oh);
        if (Math.abs(v) < 400) ctx.lineTo(ix, cy - ih);
        ctx.stroke();

        ctx.strokeStyle = '#4D9B78';
        ctx.beginPath(); ctx.moveTo(ox, cy - oh); ctx.lineTo(cx, cy);
        if (Math.abs(v) < 400) ctx.lineTo(ix, cy - ih);
        ctx.stroke();

        if (Math.abs(v) < 400) {
          drawArrow(ctx, ix, cy, ix, cy - ih, '#C94A59', v > 0 ? 'Real Image' : 'Virtual Image', 3);
        }

        return [
          { label: 'Lens Type', value: p.mode === 1 ? 'Convex (+f)' : 'Concave (−f)' },
          { label: 'Image Distance v', value: Math.abs(v) > 900 ? '∞' : `${v.toFixed(2)} cm` },
          { label: 'Magnification m', value: Math.abs(v) > 900 ? '∞' : `${m.toFixed(2)}×` },
          { label: 'Image Nature', value: v > 0 ? 'Real & Inverted' : 'Virtual & Upright' },
        ];
      },
    },

    /* ================= 10. WAVES, SUPERPOSITION & DOUBLE-SLIT ================= */
    {
      id: 'sim-waves',
      category: 'Waves',
      title: 'Waves, Superposition & Interference',
      shortDesc: 'Explore travelling waves, beats/superposition, standing waves, and double-slit fringes.',
      modelType: 'Exact Harmonic Wave Superposition',
      formula: 'y(x,t) = A₁sin(k₁x − ω₁t) + A₂sin(k₂x − ω₂t + φ)',
      assumptions: 'Linear non-dispersive medium obeying the principle of superposition.',
      guided: 'Try this: Set Mode 2 (Superposition) with f₁ = 2.0 Hz and f₂ = 2.4 Hz to observe acoustic beat envelopes at f_beat = |f₁ − f₂| = 0.4 Hz.',
      controls: [
        { key: 'mode', label: 'Mode (1:Wave 2:Beats 3:Stand 4:Slits)', min: 1, max: 4, step: 1, def: 2, unit: '' },
        { key: 'f1', label: 'Frequency f₁', min: 0.5, max: 5.0, step: 0.2, def: 2.0, unit: 'Hz' },
        { key: 'f2', label: 'Frequency f₂', min: 0.5, max: 5.0, step: 0.2, def: 2.4, unit: 'Hz' },
        { key: 'amp', label: 'Amplitude A', min: 10, max: 60, step: 5, def: 40, unit: 'px' },
      ],
      init() { return { t: 0 }; },
      step(st, p, dt) { st.t += dt; },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const cy = H / 2;

        if (p.mode === 4) {
          // Young's Double Slit Intensity Profile I = cos^2(...)
          const lamScale = 6 - p.f1;
          for (let x = 24; x < W - 24; x++) {
            const u = ((x - W / 2) / (26 * lamScale)) * Math.PI;
            const env = Math.pow(Math.sin(u * 0.25) / (u * 0.25 || 1), 2);
            const inten = Math.pow(Math.cos(u), 2) * env;
            ctx.fillStyle = `rgba(85, 87, 217, ${inten.toFixed(3)})`;
            ctx.fillRect(x, 40, 2, H * 0.34);
          }
          ctx.strokeStyle = '#2496AB'; ctx.lineWidth = 2.4; ctx.beginPath();
          for (let x = 24; x < W - 24; x += 2) {
            const u = ((x - W / 2) / (26 * lamScale)) * Math.PI;
            const env = Math.pow(Math.sin(u * 0.25) / (u * 0.25 || 1), 2);
            const inten = Math.pow(Math.cos(u), 2) * env;
            const py = H - 36 - inten * (H * 0.38);
            if (x === 24) ctx.moveTo(x, py); else ctx.lineTo(x, py);
          }
          ctx.stroke();
          return [
            { label: 'Pattern', value: 'Double-Slit Interference' },
            { label: 'Intensity Law', value: 'I = I₀·cos²(δ/2)' },
            { label: 'Fringe Scale', value: `${(lamScale * 0.45).toFixed(2)} mm` },
          ];
        }

        ctx.strokeStyle = dark ? '#475569' : '#CBD5E1'; ctx.beginPath(); ctx.moveTo(20, cy); ctx.lineTo(W - 20, cy); ctx.stroke();
        ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.6; ctx.beginPath();
        for (let x = 20; x <= W - 20; x += 2) {
          const xn = (x - 20) / (W - 40);
          let y = 0;
          if (p.mode === 1) y = p.amp * Math.sin(2 * Math.PI * (p.f1 * xn * 2 - p.f1 * st.t * 0.4));
          else if (p.mode === 2) y = p.amp * 0.65 * (Math.sin(2 * Math.PI * (p.f1 * xn * 3 - p.f1 * st.t * 0.35)) + Math.sin(2 * Math.PI * (p.f2 * xn * 3 - p.f2 * st.t * 0.35)));
          else y = p.amp * 1.15 * Math.sin(Math.PI * Math.round(p.f1 * 2) * xn) * Math.cos(2 * Math.PI * p.f1 * st.t * 0.5);
          if (x === 20) ctx.moveTo(x, cy - y); else ctx.lineTo(x, cy - y);
        }
        ctx.stroke();

        return [
          { label: 'Mode', value: p.mode === 1 ? 'Travelling Wave' : p.mode === 2 ? 'Superposition / Beats' : 'Standing Wave' },
          { label: 'Frequency f₁', value: `${p.f1.toFixed(1)} Hz` },
          { label: 'Beat Freq |f₁−f₂|', value: `${Math.abs(p.f1 - p.f2).toFixed(1)} Hz` },
          { label: 'Period T₁', value: `${(1 / p.f1).toFixed(2)} s` },
        ];
      },
    },

    /* ================= 11. THERMODYNAMICS: IDEAL GAS & P-V ================= */
    {
      id: 'sim-thermo',
      category: 'Thermodynamics',
      title: 'Thermodynamics: Ideal Gas & P–V Diagram',
      shortDesc: 'Compress or heat an ideal gas cylinder and inspect live isothermal/adiabatic P–V curves.',
      modelType: 'Ideal Gas Law (PV = nRT) + Kinetic Model',
      formula: 'P·V = n·R·T   |   W_iso = nRT·ln(V₂/V₁)   |   PV^γ = const',
      assumptions: 'Monatomic ideal gas (γ = 5/3 = 1.67); elastic wall collisions.',
      guided: 'Experiment: Raise Temperature T and compress Volume V to watch particle RMS speed and pressure P climb along the live P–V curve.',
      controls: [
        { key: 'V', label: 'Volume V', min: 10, max: 60, step: 2, def: 30, unit: 'L' },
        { key: 'T', label: 'Temperature T', min: 150, max: 700, step: 10, def: 300, unit: 'K' },
        { key: 'n', label: 'Moles n', min: 0.5, max: 3.0, step: 0.5, def: 1.0, unit: 'mol' },
      ],
      init() {
        const pts = [];
        for (let i = 0; i < 28; i++) {
          const ang = (i * 2.39996);
          pts.push({ x: (i * 37) % 100, y: (i * 53) % 100, vx: Math.cos(ang), vy: Math.sin(ang) });
        }
        return { pts };
      },
      step(st, p, dt) {
        const spd = Math.sqrt(p.T / 300) * 85;
        for (const pt of st.pts) {
          pt.x += pt.vx * spd * dt; pt.y += pt.vy * spd * dt;
          if (pt.x < 4) { pt.x = 4; pt.vx = Math.abs(pt.vx); }
          if (pt.x > 96) { pt.x = 96; pt.vx = -Math.abs(pt.vx); }
          if (pt.y < 4) { pt.y = 4; pt.vy = Math.abs(pt.vy); }
          if (pt.y > 96) { pt.y = 96; pt.vy = -Math.abs(pt.vy); }
        }
      },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const ink = dark ? '#E2E8F0' : '#20243A';
        // Left: Gas Cylinder with movable piston
        const cx = 32, cy = 44, cW = Math.min(220, W * 0.36), cH = H - 88;
        const gasH = (p.V / 60) * (cH - 26);
        const pistonY = cy + cH - gasH;
        ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.strokeRect(cx, cy, cW, cH);
        ctx.fillStyle = '#5557D9'; ctx.fillRect(cx + 2, pistonY - 12, cW - 4, 12);

        const count = Math.round(p.n * 10);
        ctx.fillStyle = '#2496AB';
        for (let i = 0; i < Math.min(st.pts.length, count); i++) {
          const pt = st.pts[i];
          ctx.beginPath(); ctx.arc(cx + 8 + (pt.x / 100) * (cW - 16), pistonY + 6 + (pt.y / 100) * (gasH - 12), 4.2, 0, Math.PI * 2); ctx.fill();
        }

        // Right: Live P-V Diagram (Isotherm + Adiabat)
        const gx = cx + cW + 48, gW = W - gx - 26, gH = H - 94, gy = H - 48;
        ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(gx, 42); ctx.lineTo(gx, gy); ctx.lineTo(gx + gW, gy); ctx.stroke();

        const R = OP.Units.CONSTANTS.R;
        const Pcur = (p.n * R * p.T) / (p.V * 1e-3); // Pa
        const Pmax = 8e5;

        // Isotherm curve
        ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.4; ctx.beginPath();
        for (let vL = 10; vL <= 60; vL += 1) {
          const Pv = (p.n * R * p.T) / (vL * 1e-3);
          const px = gx + ((vL - 10) / 50) * gW;
          const py = gy - Math.min(1, Pv / Pmax) * gH;
          if (vL === 10) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Current state dot
        const mx = gx + ((p.V - 10) / 50) * gW, my = gy - Math.min(1, Pcur / Pmax) * gH;
        ctx.fillStyle = '#C94A59'; ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ink; ctx.font = '600 11px Inter, sans-serif';
        ctx.fillText('P–V Isotherm', gx + 10, 56);

        const U = 1.5 * p.n * R * p.T;
        return [
          { label: 'Pressure P', value: `${(Pcur / 1000).toFixed(1)} kPa` },
          { label: 'Pressure (atm)', value: `${(Pcur / 101325).toFixed(2)} atm` },
          { label: 'Internal Energy U', value: `${(U / 1000).toFixed(2)} kJ` },
          { label: 'Temp / Vol', value: `${p.T} K / ${p.V} L` },
        ];
      },
    },

    /* ================= 12. MODERN PHYSICS: PHOTOELECTRIC & DECAY ================= */
    {
      id: 'sim-modern',
      category: 'Modern Physics',
      title: 'Modern Physics: Photoelectric Effect & Decay',
      shortDesc: 'Visualise Einstein’s threshold frequency for electron emission and radioactive half-life.',
      modelType: 'Educational Quantum / Nuclear Model',
      formula: 'K_max = hc/λ − φ   |   N(t) = N₀·(½)^(t/t½)',
      assumptions: 'Educational model of single-photon photoelectric emission & first-order nuclear decay; not a full QED/wavefunction simulation.',
      guided: 'Predict: Increase wavelength λ above the cutoff threshold hc/φ. Notice that even bright red light ejects zero electrons once E_photon < φ.',
      controls: [
        { key: 'mode', label: 'Mode (1:Photoelectric 2:Decay)', min: 1, max: 2, step: 1, def: 1, unit: '' },
        { key: 'lam', label: 'Wavelength λ (Photoelectric)', min: 200, max: 750, step: 10, def: 380, unit: 'nm' },
        { key: 'phi', label: 'Work Function φ', min: 1.5, max: 5.0, step: 0.1, def: 2.3, unit: 'eV' },
        { key: 'tHalf', label: 'Half-Life t½ (Decay Mode)', min: 1, max: 10, step: 0.5, def: 3, unit: 's' },
      ],
      init() { return { t: 0 }; },
      step(st, p, dt) { st.t = (st.t + dt) % 14; },
      render(ctx, W, H, st, p, dark) {
        clearBg(ctx, W, H, dark);
        const ink = dark ? '#E2E8F0' : '#20243A';
        if (p.mode === 2) {
          // Radioactive Decay Curve N(t)
          const padL = 54, padB = 42, padT = 32, padR = 24, pW = W - padL - padR, pH = H - padT - padB;
          ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();
          ctx.strokeStyle = '#5557D9'; ctx.lineWidth = 2.8; ctx.beginPath();
          for (let k = 0; k <= 80; k++) {
            const tt = (k / 80) * 14;
            const frac = Math.pow(0.5, tt / p.tHalf);
            const px = padL + (tt / 14) * pW, py = H - padB - frac * pH;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
          const curFrac = Math.pow(0.5, st.t / p.tHalf);
          ctx.fillStyle = '#2496AB';
          ctx.beginPath(); ctx.arc(padL + (st.t / 14) * pW, H - padB - curFrac * pH, 7, 0, Math.PI * 2); ctx.fill();
          return [
            { label: 'Half-Life t½', value: `${p.tHalf.toFixed(1)} s` },
            { label: 'Decay Const. λ', value: `${(Math.LN2 / p.tHalf).toFixed(3)} s⁻¹` },
            { label: 'Remaining N(t)/N₀', value: `${(curFrac * 100).toFixed(1)}%` },
            { label: 'Elapsed Time t', value: `${st.t.toFixed(1)} s` },
          ];
        }

        // Photoelectric Chamber
        const { h, c, e } = OP.Units.CONSTANTS;
        const Eev = (h * c) / (p.lam * 1e-9 * e);
        const Kmax = Math.max(0, Eev - p.phi);
        const emits = Eev > p.phi;
        const cutoffNm = (h * c) / (p.phi * e) * 1e9;

        // Metal cathode & collector anode
        ctx.fillStyle = '#5557D9'; ctx.fillRect(64, 64, 20, H - 128);
        ctx.fillStyle = dark ? '#475569' : '#CBD5E1'; ctx.fillRect(W - 84, 64, 16, H - 128);

        // Photon color approx by wavelength
        const pCol = p.lam < 380 ? '#7C3AED' : p.lam < 490 ? '#3B82F6' : p.lam < 570 ? '#10B981' : p.lam < 610 ? '#F59E0B' : '#EF4444';
        for (let i = 0; i < 4; i++) {
          const prog = (st.t * 0.7 + i * 0.25) % 1;
          const px = 210 - prog * 126, py = 44 + i * 32 + prog * 90;
          drawArrow(ctx, px + 26, py - 18, px, py, pCol, i === 0 ? 'hν' : '', 2.2);
        }

        // Emitted photoelectrons only when E > phi!
        if (emits) {
          const spd = Math.sqrt(Kmax) * 0.45;
          ctx.fillStyle = '#2496AB';
          for (let i = 0; i < 6; i++) {
            const prog = (st.t * spd + i * 0.17) % 1;
            const ex = 88 + prog * (W - 180), ey = 96 + i * ((H - 192) / 5);
            ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          ctx.fillStyle = '#C94A59'; ctx.font = '700 13px Inter, sans-serif';
          ctx.fillText('Below Threshold Frequency — Zero Electrons Ejected', 120, H / 2);
        }

        return [
          { label: 'Photon Energy E', value: `${Eev.toFixed(2)} eV` },
          { label: 'Work Function φ', value: `${p.phi.toFixed(1)} eV` },
          { label: 'Max Kinetic K_max', value: `${Kmax.toFixed(2)} eV` },
          { label: 'Cutoff λ₀', value: `${cutoffNm.toFixed(0)} nm` },
        ];
      },
    },
  ];

  OP.Simulations = {
    CATEGORIES: SIM_CATEGORIES,
    LIST: SIMS,
    getById: (id) => SIMS.find((s) => s.id === id) || SIMS[0],
  };
})(typeof window !== 'undefined' ? window : globalThis);
