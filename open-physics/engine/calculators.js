(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const CATEGORIES = ['All', 'Mechanics', 'Electricity & Magnetism', 'Waves & Optics', 'Thermodynamics', 'Modern Physics'];

  const CALCULATORS = [
    /* ---------- MECHANICS ---------- */
    {
      id: 'calc-kinematics',
      category: 'Mechanics',
      title: 'Kinematics (Constant Acceleration)',
      desc: 'Compute final velocity and displacement under uniform linear acceleration.',
      formula: 'v = u + a·t   |   s = u·t + ½·a·t²',
      assumptions: '1D motion with constant acceleration; air drag ignored.',
      fields: [
        { key: 'u', label: 'Initial velocity u', def: 5, qty: 'velocity', unit: 'm/s' },
        { key: 'a', label: 'Acceleration a', def: 2, qty: 'acceleration', unit: 'm/s²' },
        { key: 't', label: 'Time t', def: 6, qty: 'time', unit: 's' },
      ],
      compute({ u, a, t }) {
        if (t < 0) throw new Error('Elapsed time t must be non-negative.');
        const v = u + a * t;
        const s = u * t + 0.5 * a * t * t;
        return {
          primary: `${OP.Units.formatNumber(s)} m`,
          secondary: `Final velocity v = ${OP.Units.formatNumber(v)} m/s`,
          steps: [
            `v = u + a·t = ${u.toFixed(3)} + (${a.toFixed(3)})(${t.toFixed(3)}) = ${v.toFixed(4)} m/s`,
            `s = u·t + ½·a·t² = (${u.toFixed(3)})(${t.toFixed(3)}) + 0.5(${a.toFixed(3)})(${t.toFixed(3)})² = ${s.toFixed(4)} m`,
          ],
          related: ['calc-force', 'calc-projectile', 'calc-energy'],
        };
      },
    },
    {
      id: 'calc-force',
      category: 'Mechanics',
      title: 'Newton’s Second Law (Force)',
      desc: 'Calculate net force from mass and acceleration.',
      formula: 'F = m · a',
      assumptions: 'Constant mass in an inertial reference frame (non-relativistic).',
      fields: [
        { key: 'm', label: 'Mass m', def: 12, qty: 'mass', unit: 'kg' },
        { key: 'a', label: 'Acceleration a', def: 3.5, qty: 'acceleration', unit: 'm/s²' },
      ],
      compute({ m, a }) {
        if (m <= 0) throw new Error('Mass m must be strictly positive.');
        const F = m * a;
        return {
          primary: `${OP.Units.formatNumber(F)} N`,
          secondary: `Dimensional check: [M][L T⁻²] = [M L T⁻²] (N)`,
          steps: [`F = m · a = (${m.toFixed(4)} kg) × (${a.toFixed(4)} m/s²) = ${F.toFixed(4)} N`],
          related: ['calc-momentum', 'calc-work', 'calc-centripetal'],
        };
      },
    },
    {
      id: 'calc-momentum',
      category: 'Mechanics',
      title: 'Momentum & Impulse',
      desc: 'Calculate linear momentum and impulse from force and contact time.',
      formula: 'p = m·v   |   J = F·Δt',
      assumptions: 'Classical (v ≪ c) constant-mass object.',
      fields: [
        { key: 'm', label: 'Mass m', def: 4, qty: 'mass', unit: 'kg' },
        { key: 'v', label: 'Velocity v', def: 15, qty: 'velocity', unit: 'm/s' },
        { key: 'dt', label: 'Impact duration Δt', def: 0.2, qty: 'time', unit: 's' },
      ],
      compute({ m, v, dt }) {
        if (m <= 0 || dt <= 0) throw new Error('Mass and impact duration must be > 0.');
        const p = m * v;
        const Favg = p / dt;
        return {
          primary: `${OP.Units.formatNumber(p)} kg·m/s`,
          secondary: `Avg stopping force F_avg = ${OP.Units.formatNumber(Favg)} N`,
          steps: [
            `p = m · v = ${m} × ${v} = ${p.toFixed(4)} kg·m/s`,
            `F_avg = Δp / Δt = ${p.toFixed(4)} / ${dt} = ${Favg.toFixed(4)} N`,
          ],
          related: ['calc-force', 'calc-energy'],
        };
      },
    },
    {
      id: 'calc-work',
      category: 'Mechanics',
      title: 'Work & Power',
      desc: 'Calculate mechanical work done at an angle and average power.',
      formula: 'W = F · d · cos(θ)   |   P = W / t',
      assumptions: 'Constant force along a straight displacement.',
      fields: [
        { key: 'F', label: 'Force F', def: 80, qty: 'force', unit: 'N' },
        { key: 'd', label: 'Displacement d', def: 12, qty: 'length', unit: 'm' },
        { key: 'theta', label: 'Angle θ', def: 30, qty: 'angle', unit: 'deg' },
        { key: 't', label: 'Time t', def: 4, qty: 'time', unit: 's' },
      ],
      compute({ F, d, theta, t }) {
        if (t <= 0) throw new Error('Time t must be greater than zero.');
        const W = F * d * Math.cos(theta);
        const P = W / t;
        return {
          primary: `${OP.Units.formatNumber(W)} J`,
          secondary: `Power P = ${OP.Units.formatNumber(P)} W`,
          steps: [
            `W = F·d·cos(θ) = ${F} × ${d} × cos(${(theta * 180 / Math.PI).toFixed(2)}°) = ${W.toFixed(4)} J`,
            `P = W / t = ${W.toFixed(4)} / ${t} = ${P.toFixed(4)} W`,
          ],
          related: ['calc-energy', 'calc-force'],
        };
      },
    },
    {
      id: 'calc-energy',
      category: 'Mechanics',
      title: 'Kinetic & Potential Energy',
      desc: 'Compute translational kinetic energy and gravitational potential energy.',
      formula: 'KE = ½·m·v²   |   PE = m·g·h',
      assumptions: 'Uniform gravitational field near Earth surface (g = 9.80665 m/s²).',
      fields: [
        { key: 'm', label: 'Mass m', def: 5, qty: 'mass', unit: 'kg' },
        { key: 'v', label: 'Speed v', def: 10, qty: 'velocity', unit: 'm/s' },
        { key: 'h', label: 'Height h', def: 8, qty: 'length', unit: 'm' },
      ],
      compute({ m, v, h }) {
        if (m <= 0) throw new Error('Mass must be > 0.');
        const g = OP.Units.CONSTANTS.g;
        const ke = 0.5 * m * v * v;
        const pe = m * g * h;
        return {
          primary: `${OP.Units.formatNumber(ke + pe)} J (Total)`,
          secondary: `KE = ${OP.Units.formatNumber(ke)} J  |  PE = ${OP.Units.formatNumber(pe)} J`,
          steps: [
            `KE = 0.5 × ${m} × ${v}² = ${ke.toFixed(4)} J`,
            `PE = ${m} × ${g.toFixed(4)} × ${h} = ${pe.toFixed(4)} J`,
            `E_total = KE + PE = ${(ke + pe).toFixed(4)} J`,
          ],
          related: ['calc-work', 'calc-projectile'],
        };
      },
    },
    {
      id: 'calc-projectile',
      category: 'Mechanics',
      title: 'Projectile Motion',
      desc: 'Compute flight time, maximum height, and horizontal range.',
      formula: 'H = h₀ + v₀²sin²θ/(2g)   |   T = (v₀sinθ + √(v₀²sin²θ + 2gh₀))/g',
      assumptions: 'Ideal vacuum (zero air drag), flat ground, constant gravity g.',
      fields: [
        { key: 'v0', label: 'Initial speed v₀', def: 25, qty: 'velocity', unit: 'm/s' },
        { key: 'theta', label: 'Launch angle θ', def: 45, qty: 'angle', unit: 'deg' },
        { key: 'h0', label: 'Initial height h₀', def: 0, qty: 'length', unit: 'm' },
        { key: 'g', label: 'Gravity g', def: 9.81, qty: 'acceleration', unit: 'm/s²' },
      ],
      compute({ v0, theta, h0, g }) {
        if (v0 < 0 || h0 < 0 || g <= 0) throw new Error('Require v₀ ≥ 0, h₀ ≥ 0, and g > 0.');
        const vx = v0 * Math.cos(theta);
        const vy = v0 * Math.sin(theta);
        const T = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h0))) / g;
        const H = h0 + (vy > 0 ? (vy * vy) / (2 * g) : 0);
        const R = vx * T;
        return {
          primary: `Range = ${OP.Units.formatNumber(R)} m`,
          secondary: `Max Height = ${OP.Units.formatNumber(H)} m  |  Flight Time = ${OP.Units.formatNumber(T)} s`,
          steps: [
            `v_x = ${vx.toFixed(3)} m/s,  v_y = ${vy.toFixed(3)} m/s`,
            `T = (${vy.toFixed(3)} + √(${(vy * vy).toFixed(2)} + 2·${g.toFixed(2)}·${h0})) / ${g.toFixed(2)} = ${T.toFixed(4)} s`,
            `H_max = ${H.toFixed(4)} m,   Range R = v_x · T = ${R.toFixed(4)} m`,
          ],
          related: ['calc-kinematics', 'calc-energy'],
        };
      },
    },
    {
      id: 'calc-centripetal',
      category: 'Mechanics',
      title: 'Circular Motion & Centripetal Force',
      desc: 'Find centripetal acceleration, centripetal force, angular velocity and period.',
      formula: 'a_c = v²/r   |   F_c = m·v²/r   |   ω = v/r',
      assumptions: 'Uniform circular motion at constant speed v and radius r.',
      fields: [
        { key: 'm', label: 'Mass m', def: 2, qty: 'mass', unit: 'kg' },
        { key: 'v', label: 'Tangential speed v', def: 8, qty: 'velocity', unit: 'm/s' },
        { key: 'r', label: 'Radius r', def: 4, qty: 'length', unit: 'm' },
      ],
      compute({ m, v, r }) {
        if (m <= 0 || r <= 0) throw new Error('Mass and radius must be > 0.');
        const ac = (v * v) / r;
        const Fc = m * ac;
        const omega = v / r;
        const T = omega > 0 ? (2 * Math.PI) / omega : Infinity;
        return {
          primary: `F_c = ${OP.Units.formatNumber(Fc)} N`,
          secondary: `a_c = ${OP.Units.formatNumber(ac)} m/s²  |  ω = ${OP.Units.formatNumber(omega)} rad/s  |  T = ${OP.Units.formatNumber(T)} s`,
          steps: [
            `a_c = v² / r = ${v}² / ${r} = ${ac.toFixed(4)} m/s²`,
            `F_c = m · a_c = ${m} × ${ac.toFixed(4)} = ${Fc.toFixed(4)} N`,
          ],
          related: ['calc-torque', 'calc-gravitation'],
        };
      },
    },
    {
      id: 'calc-torque',
      category: 'Mechanics',
      title: 'Torque & Rotational Dynamics',
      desc: 'Calculate torque from lever arm, applied force and angle.',
      formula: 'τ = r · F · sin(θ)',
      assumptions: 'Rigid body rotating about a fixed pivot axis.',
      fields: [
        { key: 'r', label: 'Lever arm r', def: 0.4, qty: 'length', unit: 'm' },
        { key: 'F', label: 'Applied force F', def: 50, qty: 'force', unit: 'N' },
        { key: 'theta', label: 'Angle θ', def: 90, qty: 'angle', unit: 'deg' },
      ],
      compute({ r, F, theta }) {
        if (r < 0) throw new Error('Lever arm r must be ≥ 0.');
        const tau = r * F * Math.sin(theta);
        return {
          primary: `${OP.Units.formatNumber(tau)} N·m`,
          secondary: `sin(${(theta * 180 / Math.PI).toFixed(1)}°) = ${Math.sin(theta).toFixed(4)}`,
          steps: [`τ = r · F · sin(θ) = ${r} × ${F} × ${Math.sin(theta).toFixed(4)} = ${tau.toFixed(4)} N·m`],
          related: ['calc-centripetal', 'calc-force'],
        };
      },
    },
    {
      id: 'calc-gravitation',
      category: 'Mechanics',
      title: 'Universal Gravitation & Escape Velocity',
      desc: 'Compute gravitational force between two masses and escape velocity.',
      formula: 'F = G·m₁·m₂ / r²   |   v_e = √(2·G·M / R)',
      assumptions: 'Spherical symmetric point masses; G = 6.67430×10⁻¹¹ N·m²/kg².',
      fields: [
        { key: 'm1', label: 'Mass M₁ (e.g. Earth)', def: 5.972e24, qty: 'mass', unit: 'kg' },
        { key: 'm2', label: 'Mass m₂', def: 1000, qty: 'mass', unit: 'kg' },
        { key: 'r', label: 'Separation r', def: 6.371e6, qty: 'length', unit: 'm' },
      ],
      compute({ m1, m2, r }) {
        if (m1 <= 0 || m2 <= 0 || r <= 0) throw new Error('Masses and distance r must be > 0.');
        const G = OP.Units.CONSTANTS.G;
        const F = (G * m1 * m2) / (r * r);
        const ve = Math.sqrt((2 * G * m1) / r);
        return {
          primary: `F = ${OP.Units.formatNumber(F)} N`,
          secondary: `Escape velocity from M₁: v_e = ${OP.Units.formatNumber(ve)} m/s`,
          steps: [
            `F = (6.6743×10⁻¹¹ × ${m1} × ${m2}) / (${r})² = ${OP.Units.formatNumber(F)} N`,
            `v_e = √(2GM₁/r) = ${OP.Units.formatNumber(ve)} m/s`,
          ],
          related: ['calc-centripetal', 'calc-shm'],
        };
      },
    },
    {
      id: 'calc-shm',
      category: 'Mechanics',
      title: 'Simple Harmonic Motion (Spring & Pendulum)',
      desc: 'Calculate natural angular frequency, period and frequency of a spring-mass oscillator.',
      formula: 'ω = √(k/m)   |   T = 2π√(m/k)   |   f = 1/T',
      assumptions: 'Ideal Hookean massless spring with zero damping.',
      fields: [
        { key: 'k', label: 'Spring constant k (N/m)', def: 40, qty: null, unit: 'N/m' },
        { key: 'm', label: 'Mass m', def: 1.6, qty: 'mass', unit: 'kg' },
        { key: 'A', label: 'Amplitude A', def: 0.2, qty: 'length', unit: 'm' },
      ],
      compute({ k, m, A }) {
        if (k <= 0 || m <= 0 || A < 0) throw new Error('Require k > 0, m > 0, A ≥ 0.');
        const omega = Math.sqrt(k / m);
        const T = (2 * Math.PI) / omega;
        const f = 1 / T;
        const vmax = omega * A;
        const E = 0.5 * k * A * A;
        return {
          primary: `T = ${OP.Units.formatNumber(T)} s`,
          secondary: `f = ${OP.Units.formatNumber(f)} Hz  |  v_max = ${OP.Units.formatNumber(vmax)} m/s  |  E = ${OP.Units.formatNumber(E)} J`,
          steps: [
            `ω = √(k/m) = √(${k}/${m}) = ${omega.toFixed(4)} rad/s`,
            `T = 2π/ω = ${T.toFixed(4)} s,   f = ${f.toFixed(4)} Hz,   E = ½kA² = ${E.toFixed(4)} J`,
          ],
          related: ['calc-energy', 'calc-wave'],
        };
      },
    },

    /* ---------- ELECTRICITY & MAGNETISM ---------- */
    {
      id: 'calc-ohm',
      category: 'Electricity & Magnetism',
      title: 'Ohm’s Law & Electrical Power',
      desc: 'Calculate current, electrical power and energy dissipated across a resistor.',
      formula: 'I = V / R   |   P = V·I = V²/R   |   E = P·t',
      assumptions: 'Ohmic linear resistor at constant temperature.',
      fields: [
        { key: 'V', label: 'Voltage V', def: 12, qty: 'voltage', unit: 'V' },
        { key: 'R', label: 'Resistance R', def: 6, qty: 'resistance', unit: 'Ω' },
        { key: 't', label: 'Duration t', def: 60, qty: 'time', unit: 's' },
      ],
      compute({ V, R, t }) {
        if (R <= 0 || t < 0) throw new Error('Resistance must be > 0 and time ≥ 0.');
        const I = V / R;
        const P = V * I;
        const E = P * t;
        return {
          primary: `I = ${OP.Units.formatNumber(I)} A`,
          secondary: `Power P = ${OP.Units.formatNumber(P)} W  |  Energy = ${OP.Units.formatNumber(E)} J`,
          steps: [
            `I = V / R = ${V} / ${R} = ${I.toFixed(4)} A`,
            `P = V · I = ${V} × ${I.toFixed(4)} = ${P.toFixed(4)} W`,
            `E = P · t = ${P.toFixed(4)} × ${t} = ${E.toFixed(4)} J`,
          ],
          related: ['calc-resistors', 'calc-capacitor'],
        };
      },
    },
    {
      id: 'calc-resistors',
      category: 'Electricity & Magnetism',
      title: 'Series & Parallel Resistance',
      desc: 'Calculate equivalent resistance for two resistors in series and parallel.',
      formula: 'R_series = R₁ + R₂   |   R_parallel = (R₁·R₂)/(R₁ + R₂)',
      assumptions: 'Ideal lumped resistors with negligible wire resistance.',
      fields: [
        { key: 'r1', label: 'Resistor R₁', def: 100, qty: 'resistance', unit: 'Ω' },
        { key: 'r2', label: 'Resistor R₂', def: 200, qty: 'resistance', unit: 'Ω' },
      ],
      compute({ r1, r2 }) {
        if (r1 <= 0 || r2 <= 0) throw new Error('Resistances must be > 0.');
        const rs = r1 + r2;
        const rp = (r1 * r2) / (r1 + r2);
        return {
          primary: `R_parallel = ${OP.Units.formatNumber(rp)} Ω`,
          secondary: `R_series = ${OP.Units.formatNumber(rs)} Ω`,
          steps: [
            `R_series = ${r1} + ${r2} = ${rs.toFixed(4)} Ω`,
            `R_parallel = (${r1} × ${r2}) / (${r1} + ${r2}) = ${rp.toFixed(4)} Ω`,
          ],
          related: ['calc-ohm', 'calc-capacitor'],
        };
      },
    },
    {
      id: 'calc-coulomb',
      category: 'Electricity & Magnetism',
      title: 'Coulomb’s Law, Electric Field & Potential',
      desc: 'Calculate electrostatic force, field magnitude and electric potential.',
      formula: 'F = k_e·|q₁q₂|/(ε_r·r²)   |   E = k_e·|q₁|/(ε_r·r²)   |   V = k_e·q₁/(ε_r·r)',
      assumptions: 'Static point charges in a homogeneous dielectric medium.',
      fields: [
        { key: 'q1', label: 'Charge q₁', def: 2, qty: 'charge', unit: 'uC' },
        { key: 'q2', label: 'Charge q₂', def: -3, qty: 'charge', unit: 'uC' },
        { key: 'r', label: 'Distance r', def: 0.5, qty: 'length', unit: 'm' },
        { key: 'er', label: 'Relative permittivity ε_r', def: 1, qty: null, unit: '' },
      ],
      compute({ q1, q2, r, er }) {
        if (r <= 0 || er <= 0) throw new Error('Distance r and ε_r must be > 0.');
        const ke = OP.Units.CONSTANTS.ke;
        const F = (ke * Math.abs(q1 * q2)) / (er * r * r);
        const E = (ke * Math.abs(q1)) / (er * r * r);
        const V = (ke * q1) / (er * r);
        const nature = q1 * q2 === 0 ? 'Zero force' : q1 * q2 < 0 ? 'Attractive' : 'Repulsive';
        return {
          primary: `F = ${OP.Units.formatNumber(F)} N (${nature})`,
          secondary: `E(q₁) = ${OP.Units.formatNumber(E)} N/C  |  V(q₁) = ${OP.Units.formatNumber(V)} V`,
          steps: [
            `F = (8.9876×10⁹ × |${q1.toExponential(2)} × ${q2.toExponential(2)}|) / (${er} × ${r}²) = ${OP.Units.formatNumber(F)} N`,
            `Sign of q₁·q₂ indicates: ${nature}`,
          ],
          related: ['calc-capacitor', 'calc-ohm'],
        };
      },
    },
    {
      id: 'calc-capacitor',
      category: 'Electricity & Magnetism',
      title: 'Capacitor Charge, Energy & RC Time Constant',
      desc: 'Calculate stored charge, electrostatic energy and RC time constant τ.',
      formula: 'Q = C·V   |   U = ½·C·V²   |   τ = R·C',
      assumptions: 'Ideal linear capacitor with zero leakage current.',
      fields: [
        { key: 'C', label: 'Capacitance C', def: 100, qty: 'capacitance', unit: 'uF' },
        { key: 'V', label: 'Voltage V', def: 12, qty: 'voltage', unit: 'V' },
        { key: 'R', label: 'Series resistance R', def: 10, qty: 'resistance', unit: 'kΩ' },
      ],
      compute({ C, V, R }) {
        if (C <= 0 || R < 0) throw new Error('Capacitance must be > 0 and resistance ≥ 0.');
        const Q = C * V;
        const U = 0.5 * C * V * V;
        const tau = R * C;
        return {
          primary: `τ = ${OP.Units.formatNumber(tau)} s`,
          secondary: `Q = ${OP.Units.formatNumber(Q)} C  |  U = ${OP.Units.formatNumber(U)} J`,
          steps: [
            `Q = C·V = ${C.toExponential(3)} × ${V} = ${OP.Units.formatNumber(Q)} C`,
            `U = ½CV² = ${OP.Units.formatNumber(U)} J,   τ = R·C = ${tau.toFixed(4)} s`,
          ],
          related: ['calc-ohm', 'calc-induction'],
        };
      },
    },
    {
      id: 'calc-induction',
      category: 'Electricity & Magnetism',
      title: 'Magnetic Force, Flux & Induced EMF',
      desc: 'Compute magnetic flux and Faraday’s law induced EMF across a coil.',
      formula: 'Φ = B·A·cos(θ)   |   ε = -N · (ΔΦ / Δt)',
      assumptions: 'Uniform magnetic field perpendicular to coil cross-section (θ = 0°).',
      fields: [
        { key: 'N', label: 'Number of turns N', def: 200, qty: null, unit: 'turns' },
        { key: 'dB', label: 'Change in magnetic field ΔB', def: 0.4, qty: 'magneticField', unit: 'T' },
        { key: 'A', label: 'Coil area A (m²)', def: 0.02, qty: null, unit: 'm²' },
        { key: 'dt', label: 'Time interval Δt', def: 0.05, qty: 'time', unit: 's' },
      ],
      compute({ N, dB, A, dt }) {
        if (N <= 0 || A <= 0 || dt <= 0) throw new Error('Turns N, area A, and Δt must be > 0.');
        const dPhi = dB * A;
        const emf = Math.abs(N * (dPhi / dt));
        return {
          primary: `|ε| = ${OP.Units.formatNumber(emf)} V`,
          secondary: `ΔΦ = ${OP.Units.formatNumber(dPhi)} Wb`,
          steps: [
            `ΔΦ = ΔB · A = ${dB} × ${A} = ${dPhi.toExponential(3)} Wb`,
            `|ε| = N · |ΔΦ/Δt| = ${N} × (${dPhi.toExponential(3)} / ${dt}) = ${emf.toFixed(4)} V`,
          ],
          related: ['calc-ohm', 'calc-capacitor'],
        };
      },
    },

    /* ---------- WAVES & OPTICS ---------- */
    {
      id: 'calc-wave',
      category: 'Waves & Optics',
      title: 'Wave Speed, Frequency, Wavelength & Period',
      desc: 'Compute wave speed and period from frequency and wavelength.',
      formula: 'v = f · λ   |   T = 1 / f',
      assumptions: 'Non-dispersive linear homogeneous medium.',
      fields: [
        { key: 'f', label: 'Frequency f', def: 440, qty: 'frequency', unit: 'Hz' },
        { key: 'lam', label: 'Wavelength λ', def: 0.78, qty: 'length', unit: 'm' },
      ],
      compute({ f, lam }) {
        if (f <= 0 || lam <= 0) throw new Error('Frequency and wavelength must be > 0.');
        const v = f * lam;
        const T = 1 / f;
        return {
          primary: `v = ${OP.Units.formatNumber(v)} m/s`,
          secondary: `Period T = ${OP.Units.formatNumber(T)} s`,
          steps: [`v = f · λ = ${f} × ${lam} = ${v.toFixed(4)} m/s`, `T = 1 / f = ${OP.Units.formatNumber(T)} s`],
          related: ['calc-lens', 'calc-snell', 'calc-photon'],
        };
      },
    },
    {
      id: 'calc-lens',
      category: 'Waves & Optics',
      title: 'Thin Lens & Mirror Formula',
      desc: 'Calculate image distance and magnification using the Cartesian sign convention.',
      formula: '1/f = 1/v − 1/u   (Lens)   |   m = v / u',
      assumptions: 'Paraxial rays, thin lens; object placed on left (u < 0), convex f > 0, concave f < 0.',
      fields: [
        { key: 'f', label: 'Focal length f (+convex / −concave)', def: 15, qty: 'length', unit: 'cm' },
        { key: 'uMag', label: 'Object distance |u|', def: 30, qty: 'length', unit: 'cm' },
      ],
      compute({ f, uMag }) {
        if (f === 0 || uMag <= 0) throw new Error('Require f ≠ 0 and |u| > 0.');
        const u = -uMag;
        const invV = (1 / f) + (1 / u);
        if (Math.abs(invV) < 1e-12) {
          return { primary: 'v → ∞ (Image at infinity)', secondary: 'Object is exactly at the focal point.', steps: ['1/v = 1/f + 1/u = 0 ⇒ rays emerge parallel.'], related: ['calc-snell'] };
        }
        const v = 1 / invV;
        const m = v / u;
        const nature = v > 0 ? 'Real & Inverted' : 'Virtual & Upright';
        return {
          primary: `v = ${OP.Units.formatNumber(v * 100)} cm (${nature})`,
          secondary: `Magnification m = ${m.toFixed(3)}×`,
          steps: [
            `Using u = -${(uMag * 100).toFixed(2)} cm, f = ${(f * 100).toFixed(2)} cm`,
            `1/v = 1/f + 1/u ⇒ v = ${(v * 100).toFixed(3)} cm`,
            `m = v / u = ${m.toFixed(3)} (${nature})`,
          ],
          related: ['calc-snell', 'calc-interference'],
        };
      },
    },
    {
      id: 'calc-snell',
      category: 'Waves & Optics',
      title: 'Snell’s Law & Critical Angle (TIR)',
      desc: 'Find refracted angle and check for Total Internal Reflection.',
      formula: 'n₁ · sin(θ₁) = n₂ · sin(θ₂)   |   θ_c = arcsin(n₂/n₁)',
      assumptions: 'Smooth planar dielectric boundary with monochromatic ray.',
      fields: [
        { key: 'n1', label: 'Refractive index n₁', def: 1.5, qty: null, unit: '' },
        { key: 'n2', label: 'Refractive index n₂', def: 1.0, qty: null, unit: '' },
        { key: 'th1', label: 'Incident angle θ₁', def: 30, qty: 'angle', unit: 'deg' },
      ],
      compute({ n1, n2, th1 }) {
        if (n1 < 1 || n2 < 1) throw new Error('Refractive indices must be ≥ 1.0.');
        const sin2 = (n1 / n2) * Math.sin(th1);
        const crit = n1 > n2 ? `${(Math.asin(n2 / n1) * 180 / Math.PI).toFixed(2)}°` : 'None (n₁ ≤ n₂)';
        if (Math.abs(sin2) > 1) {
          return {
            primary: 'Total Internal Reflection (TIR)',
            secondary: `Critical angle θ_c = ${crit}`,
            steps: [`sin(θ₂) = (n₁/n₂)sin(θ₁) = ${sin2.toFixed(4)} > 1 ⇒ ray reflects completely.`],
            related: ['calc-lens', 'calc-wave'],
          };
        }
        const th2Deg = (Math.asin(sin2) * 180) / Math.PI;
        return {
          primary: `θ₂ = ${th2Deg.toFixed(2)}°`,
          secondary: `Critical angle θ_c = ${crit}`,
          steps: [`sin(θ₂) = (${n1}/${n2})·sin(${(th1 * 180 / Math.PI).toFixed(1)}°) = ${sin2.toFixed(4)} ⇒ θ₂ = ${th2Deg.toFixed(2)}°`],
          related: ['calc-lens', 'calc-interference'],
        };
      },
    },
    {
      id: 'calc-interference',
      category: 'Waves & Optics',
      title: 'Young’s Double-Slit Fringe Width',
      desc: 'Calculate interference fringe spacing on a distant screen.',
      formula: 'β = λ · D / d',
      assumptions: 'Coherent monochromatic source; D ≫ d (small-angle far-field approximation).',
      fields: [
        { key: 'lam', label: 'Wavelength λ', def: 550, qty: 'length', unit: 'nm' },
        { key: 'D', label: 'Screen distance D', def: 1.5, qty: 'length', unit: 'm' },
        { key: 'd', label: 'Slit separation d', def: 0.5, qty: 'length', unit: 'mm' },
      ],
      compute({ lam, D, d }) {
        if (lam <= 0 || D <= 0 || d <= 0) throw new Error('All optical distances must be > 0.');
        const beta = (lam * D) / d;
        return {
          primary: `β = ${OP.Units.formatNumber(beta * 1000)} mm`,
          secondary: `SI value: ${OP.Units.formatNumber(beta)} m`,
          steps: [`β = (${lam.toExponential(3)} × ${D}) / ${d.toExponential(3)} = ${(beta * 1000).toFixed(4)} mm`],
          related: ['calc-wave', 'calc-photon'],
        };
      },
    },

    /* ---------- THERMODYNAMICS ---------- */
    {
      id: 'calc-ideal-gas',
      category: 'Thermodynamics',
      title: 'Ideal Gas Law (PV = nRT)',
      desc: 'Calculate pressure of an ideal gas from moles, temperature and volume.',
      formula: 'P = n · R · T / V',
      assumptions: 'Ideal gas (point particles, zero intermolecular forces); R = 8.3145 J/(mol·K).',
      fields: [
        { key: 'n', label: 'Amount n (mol)', def: 1, qty: null, unit: 'mol' },
        { key: 'T', label: 'Temperature T', def: 300, qty: 'temperature', unit: 'K' },
        { key: 'V', label: 'Volume V (m³)', def: 0.025, qty: null, unit: 'm³' },
      ],
      compute({ n, T, V }) {
        if (n <= 0 || T <= 0 || V <= 0) throw new Error('Require n > 0, T > 0 K, and V > 0.');
        const P = (n * OP.Units.CONSTANTS.R * T) / V;
        return {
          primary: `P = ${OP.Units.formatNumber(P)} Pa`,
          secondary: `${(P / 101325).toFixed(4)} atm  |  ${(P / 1000).toFixed(2)} kPa`,
          steps: [`P = (${n} × 8.3145 × ${T.toFixed(2)}) / ${V} = ${P.toFixed(2)} Pa`],
          related: ['calc-heat', 'calc-carnot'],
        };
      },
    },
    {
      id: 'calc-heat',
      category: 'Thermodynamics',
      title: 'Specific Heat & Calorimetry',
      desc: 'Calculate thermal energy transferred during a temperature change.',
      formula: 'Q = m · c · ΔT',
      assumptions: 'No phase transition; constant specific heat capacity c.',
      fields: [
        { key: 'm', label: 'Mass m', def: 2, qty: 'mass', unit: 'kg' },
        { key: 'c', label: 'Specific heat c (J/kg·K)', def: 4186, qty: null, unit: 'J/(kg·K)' },
        { key: 'dT', label: 'Temp change ΔT (K or °C)', def: 25, qty: null, unit: 'K' },
      ],
      compute({ m, c, dT }) {
        if (m <= 0 || c <= 0) throw new Error('Mass and specific heat must be > 0.');
        const Q = m * c * dT;
        return {
          primary: `Q = ${OP.Units.formatNumber(Q)} J`,
          secondary: `${(Q / 1000).toFixed(3)} kJ  |  ${(Q / 4184).toFixed(3)} kcal`,
          steps: [`Q = ${m} × ${c} × ${dT} = ${Q.toFixed(2)} J`],
          related: ['calc-ideal-gas', 'calc-carnot'],
        };
      },
    },
    {
      id: 'calc-carnot',
      category: 'Thermodynamics',
      title: 'Carnot Heat Engine Efficiency',
      desc: 'Compute maximum theoretical thermodynamic efficiency between two reservoirs.',
      formula: 'η_max = 1 − (T_cold / T_hot)',
      assumptions: 'Ideal reversible Carnot cycle; temperatures must be in Kelvin (T_hot > T_cold > 0).',
      fields: [
        { key: 'Th', label: 'Hot reservoir T_H', def: 600, qty: 'temperature', unit: 'K' },
        { key: 'Tc', label: 'Cold reservoir T_C', def: 300, qty: 'temperature', unit: 'K' },
      ],
      compute({ Th, Tc }) {
        if (Th <= 0 || Tc <= 0 || Tc >= Th) throw new Error('Require T_hot > T_cold > 0 K.');
        const eta = 1 - Tc / Th;
        return {
          primary: `η = ${(eta * 100).toFixed(2)}%`,
          secondary: `Upper theoretical limit (real engines have lower efficiency)`,
          steps: [`η = 1 − (${Tc.toFixed(2)} / ${Th.toFixed(2)}) = ${eta.toFixed(4)} = ${(eta * 100).toFixed(2)}%`],
          related: ['calc-ideal-gas', 'calc-heat'],
        };
      },
    },

    /* ---------- MODERN PHYSICS ---------- */
    {
      id: 'calc-photon',
      category: 'Modern Physics',
      title: 'Photon Energy & Photoelectric Effect',
      desc: 'Calculate photon energy, frequency, and maximum ejected electron kinetic energy.',
      formula: 'E = h·c / λ   |   K_max = E − φ',
      assumptions: 'Single-photon absorption in vacuum; h = 6.626×10⁻³⁴ J·s.',
      fields: [
        { key: 'lam', label: 'Wavelength λ', def: 400, qty: 'length', unit: 'nm' },
        { key: 'phi', label: 'Work function φ', def: 2.1, qty: 'energy', unit: 'eV' },
      ],
      compute({ lam, phi }) {
        if (lam <= 0 || phi < 0) throw new Error('Wavelength must be > 0 and work function ≥ 0.');
        const { h, c, e } = OP.Units.CONSTANTS;
        const E = (h * c) / lam;
        const Eev = E / e;
        const phiEv = phi / e;
        const KmaxEv = Eev - phiEv;
        return {
          primary: `E = ${Eev.toFixed(3)} eV (${OP.Units.formatNumber(E)} J)`,
          secondary: KmaxEv > 0 ? `Photoelectron K_max = ${KmaxEv.toFixed(3)} eV (Emission occurs)` : `Below threshold (E < φ: No photoelectrons emitted)`,
          steps: [
            `E = hc/λ = (6.626×10⁻³⁴ × 2.998×10⁸) / ${lam.toExponential(3)} = ${E.toExponential(3)} J = ${Eev.toFixed(3)} eV`,
            `K_max = E − φ = ${Eev.toFixed(3)} − ${phiEv.toFixed(3)} = ${KmaxEv > 0 ? KmaxEv.toFixed(3) + ' eV' : '0 eV (below cutoff)'}`,
          ],
          related: ['calc-debroglie', 'calc-relativity'],
        };
      },
    },
    {
      id: 'calc-debroglie',
      category: 'Modern Physics',
      title: 'de Broglie Wavelength',
      desc: 'Calculate matter-wave wavelength of a moving particle.',
      formula: 'λ = h / (m · v)',
      assumptions: 'Non-relativistic particle speed (v ≪ c).',
      fields: [
        { key: 'm', label: 'Particle mass m', def: 9.109e-31, qty: 'mass', unit: 'kg' },
        { key: 'v', label: 'Speed v', def: 2.2e6, qty: 'velocity', unit: 'm/s' },
      ],
      compute({ m, v }) {
        if (m <= 0 || v <= 0) throw new Error('Mass and speed must be > 0.');
        if (v >= OP.Units.CONSTANTS.c) throw new Error('Speed v must be less than speed of light c.');
        const lam = OP.Units.CONSTANTS.h / (m * v);
        return {
          primary: `λ = ${OP.Units.formatNumber(lam)} m`,
          secondary: `${(lam * 1e9).toPrecision(4)} nm`,
          steps: [`λ = h / (m·v) = 6.626×10⁻³⁴ / (${m.toExponential(3)} × ${v.toExponential(3)}) = ${lam.toExponential(4)} m`],
          related: ['calc-photon', 'calc-decay'],
        };
      },
    },
    {
      id: 'calc-decay',
      category: 'Modern Physics',
      title: 'Radioactive Decay & Half-Life',
      desc: 'Calculate remaining nuclei and decay constant after elapsed time.',
      formula: 'N(t) = N₀ · (½)^(t / t½)   |   λ = ln(2) / t½',
      assumptions: 'First-order stochastic nuclear decay (large sample N₀).',
      fields: [
        { key: 'N0', label: 'Initial quantity N₀', def: 1000, qty: null, unit: 'nuclei' },
        { key: 'tHalf', label: 'Half-life t½', def: 5, qty: 'time', unit: 's' },
        { key: 't', label: 'Elapsed time t', def: 15, qty: 'time', unit: 's' },
      ],
      compute({ N0, tHalf, t }) {
        if (N0 <= 0 || tHalf <= 0 || t < 0) throw new Error('Require N₀ > 0, t½ > 0, and t ≥ 0.');
        const lam = Math.LN2 / tHalf;
        const Nt = N0 * Math.pow(0.5, t / tHalf);
        return {
          primary: `N(t) = ${OP.Units.formatNumber(Nt)}`,
          secondary: `Remaining: ${((Nt / N0) * 100).toFixed(2)}%  |  λ = ${OP.Units.formatNumber(lam)} s⁻¹`,
          steps: [
            `λ = ln(2) / ${tHalf} = ${lam.toFixed(5)} s⁻¹`,
            `N(t) = ${N0} × (0.5)^(${t}/${tHalf}) = ${Nt.toFixed(4)}`,
          ],
          related: ['calc-relativity', 'calc-photon'],
        };
      },
    },
    {
      id: 'calc-relativity',
      category: 'Modern Physics',
      title: 'Mass-Energy & Special Relativity (γ)',
      desc: 'Calculate Lorentz factor, rest energy E₀ = mc² and relativistic total energy.',
      formula: 'γ = 1/√(1 − v²/c²)   |   E = γ·m·c²',
      assumptions: 'Inertial frame in flat Minkowski spacetime (v < c).',
      fields: [
        { key: 'm', label: 'Rest mass m', def: 1, qty: 'mass', unit: 'kg' },
        { key: 'beta', label: 'Speed fraction v/c (0 to 0.999)', def: 0.6, qty: null, unit: 'c' },
      ],
      compute({ m, beta }) {
        if (m <= 0) throw new Error('Mass must be > 0.');
        if (beta < 0 || beta >= 1) throw new Error('Speed fraction v/c must satisfy 0 ≤ v/c < 1.');
        const c = OP.Units.CONSTANTS.c;
        const gamma = 1 / Math.sqrt(1 - beta * beta);
        const E0 = m * c * c;
        const Etot = gamma * E0;
        return {
          primary: `γ = ${gamma.toFixed(4)}`,
          secondary: `E₀ = ${OP.Units.formatNumber(E0)} J  |  E_total = ${OP.Units.formatNumber(Etot)} J`,
          steps: [
            `γ = 1 / √(1 − ${beta}²) = ${gamma.toFixed(5)}`,
            `E₀ = m·c² = ${E0.toExponential(4)} J,   E = γ·E₀ = ${Etot.toExponential(4)} J`,
          ],
          related: ['calc-photon', 'calc-debroglie'],
        };
      },
    },
  ];

  OP.Calculators = {
    CATEGORIES,
    LIST: CALCULATORS,
    getById: (id) => CALCULATORS.find((c) => c.id === id) || CALCULATORS[0],
  };
})(typeof window !== 'undefined' ? window : globalThis);
