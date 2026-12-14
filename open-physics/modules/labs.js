(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const LABS = [
    {
      id: 'lab-gravity',
      category: 'Mechanics',
      title: 'Determine Acceleration Due to Gravity (Simple Pendulum)',
      objective: 'Measure the oscillation period T of a simple pendulum across varying lengths L and determine g from the slope of T² vs L.',
      theory: 'For small angular displacements (θ₀ < 12°), T = 2π√(L/g) ⇒ T² = (4π²/g)·L. Plotting T² against L yields a straight line with slope m = 4π²/g, so g = 4π²/m.',
      procedure: [
        'Select pendulum length L between 0.4 m and 2.0 m.',
        'Click "Run Simulated Trial" to record simulated oscillation time T (includes realistic ±0.8% timing jitter).',
        'Repeat for at least 4 distinct lengths and inspect the fitted T² vs L graph.',
        'Compare calculated g_sim against standard g = 9.81 m/s² and export your PDF lab report.',
      ],
      xName: 'Length L (m)',
      yName: 'T² (s²)',
      paramLabel: 'Pendulum Length L (m)',
      paramMin: 0.4, paramMax: 2.0, paramStep: 0.2, paramDef: 1.0,
      measure(L) {
        const gTrue = 9.80665;
        const jitter = 1 + (Math.random() - 0.5) * 0.016;
        const T = 2 * Math.PI * Math.sqrt(L / gTrue) * jitter;
        const T2 = T * T;
        const gCalc = (4 * Math.PI * Math.PI * L) / T2;
        return { x: L, y: Number(T2.toFixed(4)), extra: `T = ${T.toFixed(3)} s`, derived: gCalc, derivedUnit: 'm/s²', theoretical: gTrue };
      },
      summarize(rows) {
        const reg = OP.Graphs.linearRegression(rows);
        const gFromSlope = reg && reg.slope > 0 ? (4 * Math.PI * Math.PI) / reg.slope : rows.reduce((s, r) => s + r.derived, 0) / rows.length;
        const err = Math.abs((gFromSlope - 9.80665) / 9.80665) * 100;
        return { result: `g_simulated = ${gFromSlope.toFixed(3)} m/s² (Theoretical: 9.807 m/s², Diff: ${err.toFixed(2)}%)`, conclusion: `Linear regression of simulated T² vs L (R² = ${reg ? reg.r2.toFixed(4) : '—'}) confirms T² ∝ L under small-angle conditions.` };
      },
    },
    {
      id: 'lab-ohm',
      category: 'Electricity',
      title: 'Verification of Ohm’s Law',
      objective: 'Verify the linear V–I relationship across an Ohmic resistor and determine its resistance R from the V vs I slope.',
      theory: 'At constant temperature, Ohm’s Law states V = I·R. The slope of V against I directly gives resistance R in Ohms.',
      procedure: [
        'Vary the DC supply voltage V from 2 V to 12 V.',
        'Click "Run Simulated Trial" to read simulated ammeter current I.',
        'Collect 4+ pairs and examine the linear fit slope R = ΔV/ΔI.',
      ],
      xName: 'Current I (A)',
      yName: 'Voltage V (V)',
      paramLabel: 'Supply Voltage V (V)',
      paramMin: 2, paramMax: 12, paramStep: 2, paramDef: 6,
      measure(V) {
        const Rtrue = 47.0;
        const jitter = 1 + (Math.random() - 0.5) * 0.02;
        const I = (V / Rtrue) * jitter;
        return { x: Number(I.toFixed(4)), y: V, extra: `P = ${(V * I).toFixed(3)} W`, derived: V / I, derivedUnit: 'Ω', theoretical: Rtrue };
      },
      summarize(rows) {
        const reg = OP.Graphs.linearRegression(rows);
        const Rexp = reg ? reg.slope : rows.reduce((s, r) => s + r.derived, 0) / rows.length;
        const err = Math.abs((Rexp - 47) / 47) * 100;
        return { result: `R_simulated = ${Rexp.toFixed(2)} Ω (Nominal: 47.0 Ω, Diff: ${err.toFixed(2)}%)`, conclusion: `Simulated V–I measurements follow a straight line through the origin (R² = ${reg ? reg.r2.toFixed(4) : '—'}), confirming Ohmic behaviour.` };
      },
    },
    {
      id: 'lab-hooke',
      category: 'Mechanics',
      title: 'Spring Constant Determination (Hooke’s Law)',
      objective: 'Measure spring extension x for hanging loads F = mg and determine spring constant k = ΔF/Δx.',
      theory: 'Within the elastic limit, restoring force F = k·x. The slope of Force (N) vs Extension (m) equals spring stiffness k (N/m).',
      procedure: [
        'Adjust hanging mass m from 0.1 kg to 1.0 kg.',
        'Record simulated extension x for each load.',
        'Determine k from the fitted linear slope and compare with nominal k = 25 N/m.',
      ],
      xName: 'Extension x (m)',
      yName: 'Load Force F (N)',
      paramLabel: 'Hanging Mass m (kg)',
      paramMin: 0.1, paramMax: 1.0, paramStep: 0.1, paramDef: 0.4,
      measure(m) {
        const kTrue = 25.0, F = m * 9.81;
        const jitter = 1 + (Math.random() - 0.5) * 0.02;
        const x = (F / kTrue) * jitter;
        return { x: Number(x.toFixed(4)), y: Number(F.toFixed(3)), extra: `m = ${m.toFixed(1)} kg`, derived: F / x, derivedUnit: 'N/m', theoretical: kTrue };
      },
      summarize(rows) {
        const reg = OP.Graphs.linearRegression(rows);
        const kExp = reg ? reg.slope : rows.reduce((s, r) => s + r.derived, 0) / rows.length;
        return { result: `k_simulated = ${kExp.toFixed(2)} N/m (Nominal: 25.0 N/m)`, conclusion: `Linear F vs x trend (R² = ${reg ? reg.r2.toFixed(4) : '—'}) verifies Hooke’s law in the elastic region.` };
      },
    },
    {
      id: 'lab-lens',
      category: 'Optics',
      title: 'Focal Length of a Convex Lens (u–v Method)',
      objective: 'Record image distance v for varied object distances u and compute focal length f = (u·v)/(u + v).',
      theory: 'From thin-lens formula 1/f = 1/v − 1/u (with u < 0 for real object), |f| = (|u|·v)/(|u| + v).',
      procedure: [
        'Choose object distance |u| greater than focal length (25 cm to 60 cm).',
        'Run simulated optical bench trial to find sharp screen position v.',
        'Compute average focal length f across trials and compare against f = 15.0 cm.',
      ],
      xName: '1/|u| (cm⁻¹)',
      yName: '1/v (cm⁻¹)',
      paramLabel: 'Object Distance |u| (cm)',
      paramMin: 22, paramMax: 60, paramStep: 4, paramDef: 30,
      measure(u) {
        const fTrue = 15.0;
        const jitter = 1 + (Math.random() - 0.5) * 0.02;
        const v = (1 / (1 / fTrue - 1 / u)) * jitter;
        const fCalc = (u * v) / (u + v);
        return { x: Number((1 / u).toFixed(4)), y: Number((1 / v).toFixed(4)), extra: `u=${u} cm, v=${v.toFixed(1)} cm`, derived: fCalc, derivedUnit: 'cm', theoretical: fTrue };
      },
      summarize(rows) {
        const avg = rows.reduce((s, r) => s + r.derived, 0) / rows.length;
        return { result: `f_simulated = ${avg.toFixed(2)} cm (Nominal: 15.00 cm)`, conclusion: 'Inverse-distance relation 1/v + 1/|u| = 1/f holds across all simulated bench trials.' };
      },
    },
    {
      id: 'lab-boyle',
      category: 'Thermodynamics',
      title: 'Boyle’s Law (Isothermal P–V Experiment)',
      objective: 'Verify inverse proportionality P ∝ 1/V at constant temperature T = 300 K.',
      theory: 'For an ideal gas at constant n and T, P·V = nRT = constant, so P plotted against 1/V is linear.',
      procedure: [
        'Set syringe gas volume V from 15 L to 50 L.',
        'Record simulated pressure gauge reading P (kPa).',
        'Inspect the P vs 1/V line and evaluate PV constancy.',
      ],
      xName: '1/V (L⁻¹)',
      yName: 'Pressure P (kPa)',
      paramLabel: 'Gas Volume V (L)',
      paramMin: 15, paramMax: 50, paramStep: 5, paramDef: 25,
      measure(V) {
        const pvTrue = 2494.3; // 1 mol * 8.3145 * 300 K
        const jitter = 1 + (Math.random() - 0.5) * 0.015;
        const P = (pvTrue / V) * jitter;
        return { x: Number((1 / V).toFixed(4)), y: Number(P.toFixed(2)), extra: `V = ${V} L`, derived: P * V, derivedUnit: 'kPa·L', theoretical: pvTrue };
      },
      summarize(rows) {
        const avg = rows.reduce((s, r) => s + r.derived, 0) / rows.length;
        return { result: `Mean P·V = ${avg.toFixed(1)} kPa·L (Theoretical nRT = 2494.3 kPa·L)`, conclusion: 'Simulated isothermal pressure varies inversely with volume as predicted by Boyle’s law.' };
      },
    },
  ];

  OP.Labs = {
    LIST: LABS,
    getById: (id) => LABS.find((l) => l.id === id) || LABS[0],
  };
})(typeof window !== 'undefined' ? window : globalThis);
