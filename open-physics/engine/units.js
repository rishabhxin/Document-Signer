(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});

  const CONSTANTS = {
    g: 9.80665,          // Standard gravity (m/s^2)
    G: 6.67430e-11,      // Gravitational constant (N m^2 kg^-2)
    c: 2.99792458e8,     // Speed of light in vacuum (m/s)
    h: 6.62607015e-34,   // Planck constant (J s)
    ke: 8.9875517923e9,  // Coulomb constant (N m^2 C^-2)
    e: 1.602176634e-19,  // Elementary charge (C)
    me: 9.1093837015e-31,// Electron mass (kg)
    R: 8.314462618,      // Ideal gas constant (J mol^-1 K^-1)
    kB: 1.380649e-23,    // Boltzmann constant (J K^-1)
    eps0: 8.8541878128e-12,
    mu0: 1.25663706212e-6,
  };

  // 18 Physical Quantities (SI base conversion factor to standard SI unit)
  const QUANTITIES = {
    length: { label: 'Length', si: 'm', dim: '[L]', units: { m: 1, km: 1e3, cm: 1e-2, mm: 1e-3, um: 1e-6, nm: 1e-9, in: 0.0254, ft: 0.3048, mi: 1609.344 } },
    mass: { label: 'Mass', si: 'kg', dim: '[M]', units: { kg: 1, g: 1e-3, mg: 1e-6, t: 1e3, lb: 0.45359237, oz: 0.028349523 } },
    time: { label: 'Time', si: 's', dim: '[T]', units: { s: 1, ms: 1e-3, us: 1e-6, ns: 1e-9, min: 60, h: 3600, day: 86400 } },
    velocity: { label: 'Velocity', si: 'm/s', dim: '[L T⁻¹]', units: { 'm/s': 1, 'km/h': 1 / 3.6, 'cm/s': 0.01, mph: 0.44704, knot: 0.514444 } },
    acceleration: { label: 'Acceleration', si: 'm/s²', dim: '[L T⁻²]', units: { 'm/s²': 1, 'cm/s²': 0.01, 'ft/s²': 0.3048, g0: 9.80665 } },
    force: { label: 'Force', si: 'N', dim: '[M L T⁻²]', units: { N: 1, kN: 1e3, mN: 1e-3, dyn: 1e-5, lbf: 4.4482216 } },
    energy: { label: 'Energy / Work', si: 'J', dim: '[M L² T⁻²]', units: { J: 1, kJ: 1e3, MJ: 1e6, cal: 4.184, kcal: 4184, eV: 1.602176634e-19, keV: 1.602176634e-16, MeV: 1.602176634e-13, kWh: 3.6e6 } },
    power: { label: 'Power', si: 'W', dim: '[M L² T⁻³]', units: { W: 1, mW: 1e-3, kW: 1e3, MW: 1e6, hp: 745.69987 } },
    pressure: { label: 'Pressure', si: 'Pa', dim: '[M L⁻¹ T⁻²]', units: { Pa: 1, kPa: 1e3, MPa: 1e6, bar: 1e5, atm: 101325, mmHg: 133.322387, psi: 6894.757 } },
    temperature: { label: 'Temperature', si: 'K', dim: '[Θ]', special: true, units: { K: 1, '°C': 1, '°F': 1 } },
    charge: { label: 'Electric Charge', si: 'C', dim: '[I T]', units: { C: 1, mC: 1e-3, uC: 1e-6, nC: 1e-9, pC: 1e-12, e: 1.602176634e-19 } },
    current: { label: 'Electric Current', si: 'A', dim: '[I]', units: { A: 1, mA: 1e-3, uA: 1e-6, kA: 1e3 } },
    voltage: { label: 'Voltage / Potential', si: 'V', dim: '[M L² T⁻³ I⁻¹]', units: { V: 1, mV: 1e-3, kV: 1e3, MV: 1e6 } },
    resistance: { label: 'Resistance', si: 'Ω', dim: '[M L² T⁻³ I⁻²]', units: { 'Ω': 1, 'mΩ': 1e-3, 'kΩ': 1e3, 'MΩ': 1e6 } },
    capacitance: { label: 'Capacitance', si: 'F', dim: '[M⁻¹ L⁻² T⁴ I²]', units: { F: 1, mF: 1e-3, uF: 1e-6, nF: 1e-9, pF: 1e-12 } },
    magneticField: { label: 'Magnetic Field', si: 'T', dim: '[M T⁻² I⁻¹]', units: { T: 1, mT: 1e-3, uT: 1e-6, G: 1e-4 } },
    frequency: { label: 'Frequency', si: 'Hz', dim: '[T⁻¹]', units: { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9, rpm: 1 / 60 } },
    angle: { label: 'Angle', si: 'rad', dim: '[1] (Dimensionless)', units: { rad: 1, deg: Math.PI / 180, grad: Math.PI / 200, rev: 2 * Math.PI } },
  };

  function convert(quantityKey, value, fromUnit, toUnit) {
    const q = QUANTITIES[quantityKey];
    if (!q) throw new Error(`Unknown physical quantity: ${quantityKey}`);
    const v = Number(value);
    if (!Number.isFinite(v)) throw new Error('Enter a valid finite number.');

    if (quantityKey === 'temperature') {
      let kelvin = v;
      if (fromUnit === '°C') kelvin = v + 273.15;
      else if (fromUnit === '°F') kelvin = (v - 32) * (5 / 9) + 273.15;
      if (kelvin < 0) throw new Error('Temperature below absolute zero (0 K) is physically invalid.');
      if (toUnit === 'K') return kelvin;
      if (toUnit === '°C') return kelvin - 273.15;
      if (toUnit === '°F') return (kelvin - 273.15) * (9 / 5) + 32;
      return kelvin;
    }

    const fFrom = q.units[fromUnit];
    const fTo = q.units[toUnit];
    if (!fFrom || !fTo) throw new Error(`Unsupported unit conversion (${fromUnit} -> ${toUnit}).`);
    return (v * fFrom) / fTo;
  }

  function formatNumber(val, sigFigs = 4) {
    if (!Number.isFinite(val)) return '—';
    if (val === 0) return '0';
    const abs = Math.abs(val);
    if (abs >= 1e5 || abs < 1e-3) return val.toExponential(Math.max(1, sigFigs - 1));
    return Number(val.toPrecision(Math.max(2, Math.min(8, sigFigs)))).toString();
  }

  function toEngineeringNotation(val, sigFigs = 4) {
    if (!Number.isFinite(val) || val === 0) return '0';
    const exp = Math.floor(Math.log10(Math.abs(val)));
    const engExp = Math.floor(exp / 3) * 3;
    const mant = val / Math.pow(10, engExp);
    return `${Number(mant.toPrecision(sigFigs))} × 10^${engExp}`;
  }

  // Dimensional Formula Registry for Equation Checking
  const DIM_EXPONENTS = {
    length: [0, 1, 0, 0], mass: [1, 0, 0, 0], time: [0, 0, 1, 0], current: [0, 0, 0, 1],
    velocity: [0, 1, -1, 0], acceleration: [0, 1, -2, 0], force: [1, 1, -2, 0],
    energy: [1, 2, -2, 0], power: [1, 2, -3, 0], pressure: [1, -1, -2, 0],
    momentum: [1, 1, -1, 0], frequency: [0, 0, -1, 0], charge: [0, 0, 1, 1],
    voltage: [1, 2, -3, -1], resistance: [1, 2, -3, -2], capacitance: [-1, -2, 4, 2],
    magneticField: [1, 0, -2, -1],
  };

  function formatDimensionVec(vec) {
    const syms = ['M', 'L', 'T', 'I'];
    const sup = (n) => String(n).replace(/-/g, '⁻').replace(/0/g, '⁰').replace(/1/g, '¹').replace(/2/g, '²').replace(/3/g, '³').replace(/4/g, '⁴');
    const parts = [];
    vec.forEach((p, idx) => {
      if (p !== 0) parts.push(p === 1 ? syms[idx] : `${syms[idx]}${sup(p)}`);
    });
    return parts.length ? `[${parts.join(' ')}]` : '[1] (Dimensionless)';
  }

  function checkEquationDimensions(lhsKey, rhsTerms) {
    const lhs = DIM_EXPONENTS[lhsKey];
    if (!lhs) return { valid: false, message: 'Unknown LHS quantity.' };
    const rhs = [0, 0, 0, 0];
    for (const { key, power = 1 } of rhsTerms) {
      const v = DIM_EXPONENTS[key];
      if (!v) return { valid: false, message: `Unknown RHS quantity: ${key}` };
      for (let i = 0; i < 4; i++) rhs[i] += v[i] * power;
    }
    const ok = lhs.every((v, i) => v === rhs[i]);
    return {
      valid: ok,
      lhsDim: formatDimensionVec(lhs),
      rhsDim: formatDimensionVec(rhs),
      message: ok ? `Dimensionally consistent: ${formatDimensionVec(lhs)} = ${formatDimensionVec(rhs)}` : `Dimensional mismatch: LHS ${formatDimensionVec(lhs)} ≠ RHS ${formatDimensionVec(rhs)}`,
    };
  }

  /**
   * Safe Recursive-Descent Math Expression Parser for Graph Studio (ZERO eval / new Function!)
   * Supports +, -, *, /, ^, parentheses, x, pi, e, sin, cos, tan, asin, acos, atan, sqrt, abs, ln, log, exp
   */
  function evalMathExpr(exprStr, xVal = 0) {
    const s = String(exprStr || '').replace(/\s+/g, '');
    if (!s || s.length > 160) return NaN;
    let pos = 0;

    function peek() { return s[pos] || ''; }
    function consume(ch) { if (s[pos] === ch) { pos++; return true; } return false; }

    function parseExpr() {
      let left = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = s[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() === '*' || peek() === '/') {
        const op = s[pos++];
        const right = parsePower();
        left = op === '*' ? left * right : left / right;
      }
      return left;
    }

    function parsePower() {
      let base = parseUnary();
      if (consume('^')) {
        const exp = parsePower();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (consume('+')) return parseUnary();
      if (consume('-')) return -parseUnary();
      return parsePrimary();
    }

    function parsePrimary() {
      if (consume('(')) {
        const val = parseExpr();
        if (!consume(')')) throw new Error('Missing closing ")"');
        return val;
      }
      // Number literal (with optional scientific notation)
      const numMatch = s.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        pos += numMatch[0].length;
        const val = parseFloat(numMatch[0]);
        // Implicit multiplication e.g. 2x or 2(x+1)
        if (peek() === 'x' || peek() === '(' || /^[a-z]/i.test(peek())) {
          return val * parsePrimary();
        }
        return val;
      }
      // Identifier (variable x, constant pi/e, or math function)
      const idMatch = s.slice(pos).match(/^[a-zA-Z]+/);
      if (idMatch) {
        const id = idMatch[0].toLowerCase();
        pos += idMatch[0].length;
        if (id === 'x' || id === 't') return xVal;
        if (id === 'pi') return Math.PI;
        if (id === 'e') return Math.E;
        if (!consume('(')) throw new Error(`Unknown symbol "${id}"`);
        const arg = parseExpr();
        if (!consume(')')) throw new Error(`Unclosed "${id}("`);
        const fns = {
          sin: Math.sin, cos: Math.cos, tan: Math.tan,
          asin: Math.asin, acos: Math.acos, atan: Math.atan,
          sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
          ln: Math.log, log: Math.log10, floor: Math.floor, ceil: Math.ceil,
        };
        if (!fns[id]) throw new Error(`Unsupported function "${id}"`);
        return fns[id](arg);
      }
      throw new Error(`Unexpected token near "${s.slice(pos, pos + 6)}"`);
    }

    try {
      const res = parseExpr();
      if (pos !== s.length) return NaN;
      return Number.isFinite(res) ? res : NaN;
    } catch (_) {
      return NaN;
    }
  }

  OP.Units = {
    CONSTANTS,
    QUANTITIES,
    DIM_EXPONENTS,
    convert,
    formatNumber,
    toEngineeringNotation,
    formatDimensionVec,
    checkEquationDimensions,
    evalMathExpr,
  };
})(typeof window !== 'undefined' ? window : globalThis);
