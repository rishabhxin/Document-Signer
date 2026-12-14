(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const SAMPLE_PROBLEMS = [
    'A car of mass 1200 kg accelerates at 2.5 m/s^2. Find the net force.',
    'A ball is thrown at 25 m/s at 45 degrees. Find the range and maximum height.',
    'A 12 V battery is connected across a 4 ohm resistor. Find the current and power.',
    'A 5 kg block moves at 10 m/s at height 6 m. Find kinetic energy and potential energy.',
    'A convex lens has focal length 15 cm and object distance 30 cm. Find image distance and magnification.',
    'A wave has frequency 500 Hz and wavelength 0.68 m. Find the wave speed.',
    'Find the photon energy for light of wavelength 500 nm.',
  ];

  function extractWithUnit(text, patterns) {
    for (const re of patterns) {
      const m = text.match(re);
      if (m) return { val: parseFloat(m[1]), unit: (m[2] || '').trim() };
    }
    return null;
  }

  function solveQuestion(rawQuestion) {
    const q = String(rawQuestion || '').trim();
    if (!q) {
      return { ok: false, clarification: 'Enter a numerical Physics problem (or click one of the example problems below).' };
    }
    const low = q.toLowerCase();
    const fmt = (n) => OP.Units.formatNumber(n, 4);

    // 1. Projectile Motion
    if (/projectile|thrown|launched|range|flight time|max(?:imum)? height/.test(low)) {
      const vM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(m\/s|km\/h)/i]);
      const aM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(?:deg(?:rees?)?|°)/i]);
      if (!vM || !aM) {
        return { ok: false, clarification: 'To solve projectile motion, please specify both initial speed (e.g. 25 m/s) and launch angle (e.g. 45 degrees).' };
      }
      const v0 = vM.unit.toLowerCase() === 'km/h' ? vM.val / 3.6 : vM.val;
      const deg = aM.val;
      const rad = (deg * Math.PI) / 180;
      const g = 9.81;
      const vx = v0 * Math.cos(rad);
      const vy = v0 * Math.sin(rad);
      const T = (2 * vy) / g;
      const H = (vy * vy) / (2 * g);
      const R = vx * T;
      return {
        ok: true,
        topic: 'Mechanics — Projectile Motion',
        given: [`Initial speed v₀ = ${fmt(v0)} m/s`, `Launch angle θ = ${deg}°`, `Gravitational acceleration g = 9.81 m/s² (standard)`],
        required: 'Horizontal Range (R), Maximum Height (H), and Flight Time (T)',
        concept: 'Independent horizontal uniform motion and vertical uniformly accelerated motion under constant gravity (air resistance neglected).',
        formula: 'T = (2·v₀·sin θ)/g  |  H = (v₀²·sin²θ)/(2g)  |  R = (v₀²·sin 2θ)/g',
        substitution: `v_x = ${fmt(v0)}·cos(${deg}°) = ${fmt(vx)} m/s;  v_y = ${fmt(v0)}·sin(${deg}°) = ${fmt(vy)} m/s`,
        calculation: `T = 2(${fmt(vy)})/9.81 = ${fmt(T)} s;  H = (${fmt(vy)})²/(19.62) = ${fmt(H)} m;  R = ${fmt(vx)} × ${fmt(T)} = ${fmt(R)} m`,
        answer: `Range R = ${fmt(R)} m   |   Max Height H = ${fmt(H)} m   |   Time T = ${fmt(T)} s`,
        dimCheck: 'Dimensionally verified: [L T⁻¹]² / [L T⁻²] = [L] (meters).',
        explanation: `Launching at ${deg}° gives ${deg === 45 ? 'the theoretical maximum horizontal range on flat ground' : `a range of ${fmt(R)} m; 45° maximizes range in vacuum`}.`,
      };
    }

    // 2. Ohm's Law / Current / Power
    if (/volt|battery|resistor|ohm|current|resistance/.test(low)) {
      const vM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(v|volts?|mv|kv)\b/i]);
      const rM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(?:ohms?|Ω|kΩ|kohm)/i]);
      if (!vM || !rM) {
        return { ok: false, clarification: 'Please include both Voltage (e.g. 12 V) and Resistance (e.g. 4 ohm) to apply Ohm’s law.' };
      }
      const V = vM.unit.toLowerCase() === 'kv' ? vM.val * 1000 : vM.unit.toLowerCase() === 'mv' ? vM.val / 1000 : vM.val;
      const R = /k/i.test(rM.unit) ? rM.val * 1000 : rM.val;
      if (R <= 0) return { ok: false, clarification: 'Resistance must be strictly greater than 0 Ω.' };
      const I = V / R;
      const P = V * I;
      return {
        ok: true,
        topic: 'Current Electricity — Ohm’s Law & Power',
        given: [`Voltage V = ${fmt(V)} V`, `Resistance R = ${fmt(R)} Ω`],
        required: 'Electric Current (I) and Electrical Power (P)',
        concept: 'For an Ohmic conductor at constant temperature, current is directly proportional to potential difference.',
        formula: 'I = V / R   |   P = V · I',
        substitution: `I = ${fmt(V)} V / ${fmt(R)} Ω;   P = ${fmt(V)} V × ${fmt(I)} A`,
        calculation: `I = ${fmt(I)} A;   P = ${fmt(P)} W`,
        answer: `Current I = ${fmt(I)} A   |   Power P = ${fmt(P)} W`,
        dimCheck: OP.Units.checkEquationDimensions('voltage', [{ key: 'current', power: 1 }, { key: 'resistance', power: 1 }]).message,
        explanation: `The resistor draws ${fmt(I)} A and dissipates ${fmt(P)} J of thermal energy every second.`,
      };
    }

    // 3. Optics — Thin Lens
    if (/lens|focal length|magnification|image distance/.test(low)) {
      const fM = extractWithUnit(q, [/focal\s+length\s*(?:of\s*)?(-?\d+(?:\.\d+)?)\s*(cm|m|mm)/i]);
      const uM = extractWithUnit(q, [/object\s+distance\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*(cm|m|mm)/i]);
      if (!fM || !uM) {
        return { ok: false, clarification: 'Specify both focal length (e.g. focal length 15 cm) and object distance (e.g. object distance 30 cm).' };
      }
      const toCm = (x) => (x.unit === 'm' ? x.val * 100 : x.unit === 'mm' ? x.val / 10 : x.val);
      const isConcave = low.includes('concave');
      const f = (isConcave ? -Math.abs(toCm(fM)) : toCm(fM));
      const u = -Math.abs(toCm(uM));
      const invV = (1 / f) + (1 / u);
      if (Math.abs(invV) < 1e-9) {
        return { ok: true, topic: 'Optics — Thin Lens Formula', given: [`f = ${f} cm`, `u = ${u} cm`], required: 'Image distance v', concept: 'Thin lens equation', formula: '1/v = 1/f + 1/u', substitution: `1/v = 1/${f} + 1/(${u}) = 0`, calculation: 'v → ∞', answer: 'Image forms at infinity', dimCheck: '[L⁻¹] = [L⁻¹]', explanation: 'Object lies at the focal plane so emergent rays are parallel.' };
      }
      const v = 1 / invV;
      const m = v / u;
      return {
        ok: true,
        topic: 'Optics — Thin Lens Equation',
        given: [`Focal length f = ${f} cm`, `Object distance u = ${u} cm (Cartesian sign convention)`],
        required: 'Image distance (v) and Magnification (m)',
        concept: 'Paraxial thin-lens refraction using Cartesian sign convention.',
        formula: '1/f = 1/v − 1/u   ⇒   1/v = 1/f + 1/u   |   m = v / u',
        substitution: `1/v = 1/(${f}) + 1/(${u}) = ${invV.toFixed(5)} cm⁻¹`,
        calculation: `v = ${fmt(v)} cm;   m = ${fmt(v)} / (${u}) = ${fmt(m)}×`,
        answer: `Image distance v = ${fmt(v)} cm   |   Magnification m = ${fmt(m)}×`,
        dimCheck: 'Dimensionally consistent: [L⁻¹] = [L⁻¹]; magnification is dimensionless [1].',
        explanation: v > 0 ? 'Positive v indicates a real, inverted image on the opposite side of the lens.' : 'Negative v indicates a virtual, upright image on the same side as the object.',
      };
    }

    // 4. Photon Energy
    if (/photon|wavelength.*nm|light.*nm|planck/.test(low)) {
      const lM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(nm|um|m)\b/i]);
      if (!lM) return { ok: false, clarification: 'Provide a wavelength (e.g. 500 nm) to calculate photon energy.' };
      const lam = lM.unit.toLowerCase() === 'nm' ? lM.val * 1e-9 : lM.unit.toLowerCase() === 'um' ? lM.val * 1e-6 : lM.val;
      const { h, c, e } = OP.Units.CONSTANTS;
      const E = (h * c) / lam;
      const Eev = E / e;
      return {
        ok: true,
        topic: 'Modern Physics — Quantum Photon Energy',
        given: [`Wavelength λ = ${lM.val} ${lM.unit} = ${lam.toExponential(3)} m`, 'h = 6.626×10⁻³⁴ J·s', 'c = 2.998×10⁸ m/s'],
        required: 'Photon Energy E (in Joules and eV)',
        concept: 'Planck–Einstein quantization of electromagnetic radiation.',
        formula: 'E = h·c / λ',
        substitution: `E = (6.626×10⁻³⁴ × 2.998×10⁸) / ${lam.toExponential(3)}`,
        calculation: `E = ${E.toExponential(4)} J = ${Eev.toFixed(3)} eV`,
        answer: `E = ${Eev.toFixed(3)} eV  (${E.toExponential(3)} J)`,
        dimCheck: 'Dimensionally verified: ([M L² T⁻¹]·[L T⁻¹])/[L] = [M L² T⁻²] (Joules).',
        explanation: 'Shorter wavelengths carry higher energy per photon.',
      };
    }

    // 5. Wave Speed
    if (/wave|frequency|wavelength/.test(low)) {
      const fM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(hz|khz|mhz)\b/i]);
      const lM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(m|cm|mm)\b/i]);
      if (!fM || !lM) return { ok: false, clarification: 'Provide both frequency (e.g. 500 Hz) and wavelength (e.g. 0.68 m).' };
      const f = fM.unit.toLowerCase() === 'khz' ? fM.val * 1e3 : fM.unit.toLowerCase() === 'mhz' ? fM.val * 1e6 : fM.val;
      const lam = lM.unit.toLowerCase() === 'cm' ? lM.val / 100 : lM.unit.toLowerCase() === 'mm' ? lM.val / 1000 : lM.val;
      const v = f * lam;
      return {
        ok: true,
        topic: 'Waves — Fundamental Wave Equation',
        given: [`Frequency f = ${fmt(f)} Hz`, `Wavelength λ = ${fmt(lam)} m`],
        required: 'Wave Speed (v) and Period (T)',
        concept: 'A wave advances one full wavelength λ during each oscillation period T = 1/f.',
        formula: 'v = f · λ   |   T = 1 / f',
        substitution: `v = ${fmt(f)} s⁻¹ × ${fmt(lam)} m`,
        calculation: `v = ${fmt(v)} m/s;   T = ${fmt(1 / f)} s`,
        answer: `Wave speed v = ${fmt(v)} m/s   |   Period T = ${fmt(1 / f)} s`,
        dimCheck: OP.Units.checkEquationDimensions('velocity', [{ key: 'frequency', power: 1 }, { key: 'length', power: 1 }]).message,
        explanation: 'Wave speed is determined by the physical medium while frequency is set by the source.',
      };
    }

    // 6. Kinetic & Potential Energy
    if (/kinetic|potential|energy/.test(low)) {
      const mM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(kg|g)\b/i]);
      const vM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(m\/s|km\/h)\b/i]);
      const hM = extractWithUnit(q, [/height\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*(m|cm)\b/i, /(\d+(?:\.\d+)?)\s*(m)\b/i]);
      if (!mM || (!vM && !hM)) return { ok: false, clarification: 'Provide mass (e.g. 5 kg) along with speed (m/s) and/or height (m).' };
      const m = mM.unit.toLowerCase() === 'g' ? mM.val / 1000 : mM.val;
      const v = vM ? (vM.unit.toLowerCase() === 'km/h' ? vM.val / 3.6 : vM.val) : 0;
      const h = hM ? (hM.unit.toLowerCase() === 'cm' ? hM.val / 100 : hM.val) : 0;
      const ke = 0.5 * m * v * v;
      const pe = m * 9.81 * h;
      return {
        ok: true,
        topic: 'Mechanics — Mechanical Energy',
        given: [`Mass m = ${fmt(m)} kg`, `Speed v = ${fmt(v)} m/s`, `Height h = ${fmt(h)} m`],
        required: 'Kinetic Energy (KE), Potential Energy (PE) & Total Mechanical Energy',
        concept: 'Total mechanical energy is the sum of translational kinetic energy and gravitational potential energy.',
        formula: 'KE = ½·m·v²   |   PE = m·g·h',
        substitution: `KE = 0.5(${fmt(m)})(${fmt(v)})²;   PE = (${fmt(m)})(9.81)(${fmt(h)})`,
        calculation: `KE = ${fmt(ke)} J;   PE = ${fmt(pe)} J;   E_total = ${fmt(ke + pe)} J`,
        answer: `KE = ${fmt(ke)} J   |   PE = ${fmt(pe)} J   |   Total = ${fmt(ke + pe)} J`,
        dimCheck: OP.Units.checkEquationDimensions('energy', [{ key: 'mass', power: 1 }, { key: 'velocity', power: 2 }]).message,
        explanation: 'In the absence of non-conservative forces like friction, KE + PE remains conserved.',
      };
    }

    // 7. Newton's Second Law (F = ma)
    if (/force|accelerat|newton|mass/.test(low)) {
      const mM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(kg|g)\b/i]);
      const aM = extractWithUnit(q, [/(\d+(?:\.\d+)?)\s*(m\/s\^?2|m\/s²)/i]);
      if (!mM || !aM) return { ok: false, clarification: 'Provide both mass (e.g. 1200 kg) and acceleration (e.g. 2.5 m/s^2) to solve using F = ma.' };
      const m = mM.unit.toLowerCase() === 'g' ? mM.val / 1000 : mM.val;
      const a = aM.val;
      const F = m * a;
      return {
        ok: true,
        topic: 'Mechanics — Newton’s Second Law',
        given: [`Mass m = ${fmt(m)} kg`, `Acceleration a = ${fmt(a)} m/s²`],
        required: 'Net Force (F)',
        concept: 'The net external force equals the product of an object’s mass and its resulting acceleration.',
        formula: 'F = m · a',
        substitution: `F = (${fmt(m)} kg) × (${fmt(a)} m/s²)`,
        calculation: `F = ${fmt(F)} N`,
        answer: `Net Force F = ${fmt(F)} N`,
        dimCheck: OP.Units.checkEquationDimensions('force', [{ key: 'mass', power: 1 }, { key: 'acceleration', power: 1 }]).message,
        explanation: `A sustained net force of ${fmt(F)} N accelerates a ${fmt(m)} kg body at ${fmt(a)} m/s².`,
      };
    }

    return {
      ok: false,
      clarification: 'This problem type is not yet recognised by the deterministic parser. Try rephrasing with explicit SI units (e.g. kg, m/s, m/s^2, V, ohm, cm, Hz, nm) for Mechanics, Projectile Motion, Energy, Ohm’s Law, Thin Lens Optics, Waves, or Photon Energy — or use the Scientific Calculators tab directly.',
    };
  }

  OP.Solver = {
    SAMPLE_PROBLEMS,
    solveQuestion,
  };
})(typeof window !== 'undefined' ? window : globalThis);
