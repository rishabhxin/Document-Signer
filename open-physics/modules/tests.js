(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const CASES = [
    {
      name: 'Projectile Motion Reference (v₀=25 m/s, θ=45°, g=9.81 m/s² -> R ≈ 63.71 m)',
      run() {
        const calc = OP.Calculators.getById('calc-projectile');
        const out = calc.compute({ v0: 25, theta: Math.PI / 4, h0: 0, g: 9.81 });
        if (!out.primary.includes('63.71')) throw new Error(`Expected ~63.71 m, got ${out.primary}`);
        return out.primary + ' | ' + out.secondary;
      },
    },
    {
      name: 'Ohm’s Law & Power (12 V, 6 Ω -> 2 A, 24 W)',
      run() {
        const out = OP.Calculators.getById('calc-ohm').compute({ V: 12, R: 6, t: 10 });
        if (!out.primary.includes('2 A') || !out.secondary.includes('24 W')) throw new Error(`Unexpected: ${out.primary}`);
        return `${out.primary} | ${out.secondary}`;
      },
    },
    {
      name: 'Snell’s Law Total Internal Reflection (Glass n₁=1.5 -> Air n₂=1.0, θ₁=50°)',
      run() {
        const out = OP.Calculators.getById('calc-snell').compute({ n1: 1.5, n2: 1.0, th1: (50 * Math.PI) / 180 });
        if (!out.primary.includes('Total Internal Reflection')) throw new Error(`Expected TIR, got ${out.primary}`);
        return `${out.primary} (${out.secondary})`;
      },
    },
    {
      name: 'Photon Energy Reference (λ = 500 nm -> ≈ 2.480 eV)',
      run() {
        const out = OP.Calculators.getById('calc-photon').compute({ lam: 500e-9, phi: 2.0 * OP.Units.CONSTANTS.e });
        if (!out.primary.includes('2.480')) throw new Error(`Expected 2.480 eV, got ${out.primary}`);
        return out.primary;
      },
    },
    {
      name: 'Unit Conversion & Dimensional Analysis (100 km/h -> 27.78 m/s; F = ma consistent)',
      run() {
        const ms = OP.Units.convert('velocity', 100, 'km/h', 'm/s');
        if (Math.abs(ms - 27.7778) > 0.01) throw new Error(`100 km/h mismatch: ${ms}`);
        const dim = OP.Units.checkEquationDimensions('force', [{ key: 'mass', power: 1 }, { key: 'acceleration', power: 1 }]);
        if (!dim.valid) throw new Error(dim.message);
        return `100 km/h = ${ms.toFixed(2)} m/s | ${dim.message}`;
      },
    },
    {
      name: 'Safe Math Expression Parser & Graph Integration (∫₀⁴ 2x dx = 16)',
      run() {
        const v = OP.Units.evalMathExpr('2*x^2 + sin(pi/2)', 3);
        if (Math.abs(v - 19) > 1e-6) throw new Error(`Expected 19, got ${v}`);
        const g = OP.Graphs.renderGraphSvg({ fnExpr: '2*x', xMin: 0, xMax: 4 });
        if (Math.abs(g.area - 16) > 0.05) throw new Error(`Expected area 16, got ${g.area}`);
        return `f(3)=19 | Trapezoidal ∫₀⁴ 2x dx = ${g.area.toFixed(3)}`;
      },
    },
    {
      name: 'Deterministic Problem Solver (Newton’s 2nd Law & Thin Lens)',
      run() {
        const s1 = OP.Solver.solveQuestion('A car of mass 1200 kg accelerates at 2.5 m/s^2. Find the force.');
        const s2 = OP.Solver.solveQuestion('A convex lens has focal length 15 cm and object distance 30 cm. Find image distance.');
        if (!s1.ok || !s1.answer.includes('3000 N')) throw new Error(`Solver F=ma failed: ${s1.answer}`);
        if (!s2.ok || !s2.answer.includes('30 cm')) throw new Error(`Solver lens failed: ${s2.answer}`);
        return `${s1.answer} | ${s2.answer}`;
      },
    },
    {
      name: 'Vector 3D Dot & Cross Product ((1,0,0) × (0,1,0) = (0,0,1))',
      run() {
        const r = OP.Vectors.analyzeVectors({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 'add');
        if (r.dot !== 0 || r.cross.z !== 1 || Math.abs(r.angleDeg - 90) > 0.01) throw new Error('Vector cross/dot failed');
        return `A·B = 0, A×B = (0, 0, 1), θ = 90°`;
      },
    },
  ];

  function runAll() {
    return CASES.map((c) => {
      try { return { name: c.name, passed: true, detail: c.run() }; }
      catch (err) { return { name: c.name, passed: false, detail: err.message || String(err) }; }
    });
  }

  OP.Tests = { CASES, runAll };
})(typeof window !== 'undefined' ? window : globalThis);
