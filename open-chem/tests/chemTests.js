(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  const TESTS = [
    {
      name: 'IUPAC Reference: Benzene (C6H6, MW 78.11 g/mol, 1 ring)',
      run() {
        const p = NS.Formats.parseSmiles('c1ccccc1');
        const an = NS.Analysis.analyzeMolecule(p.atoms, p.bonds);
        if (an.formula.plain !== 'C6H6') throw new Error(`Expected C6H6, got ${an.formula.plain}`);
        if (Math.abs(an.mw - 78.1118) > 0.05) throw new Error(`MW mismatch: ${an.mw}`);
        if (an.ringCount !== 1) throw new Error(`Expected 1 ring, got ${an.ringCount}`);
        return `Formula ${an.formula.plain}, MW ${an.mw.toFixed(2)} g/mol, Exact ${an.exactMass.toFixed(4)} Da`;
      },
    },
    {
      name: 'IUPAC Reference: Aspirin (C9H8O4, MW 180.16 g/mol, Ester + Carboxylic Acid)',
      run() {
        const p = NS.Formats.parseSmiles('CC(=O)Oc1ccccc1C(=O)O');
        const an = NS.Analysis.analyzeMolecule(p.atoms, p.bonds);
        if (an.formula.plain !== 'C9H8O4') throw new Error(`Expected C9H8O4, got ${an.formula.plain}`);
        if (Math.abs(an.mw - 180.1574) > 0.05) throw new Error(`MW mismatch: ${an.mw}`);
        const fgs = an.functionalGroups.join(', ');
        if (!fgs.includes('Carboxylic acid')) throw new Error(`Missing Carboxylic acid detection (${fgs})`);
        return `${an.formula.plain}, MW ${an.mw.toFixed(2)}, TPSA ${an.tpsa} Å², FGs: ${fgs}`;
      },
    },
    {
      name: 'IUPAC Reference: Caffeine (C8H10N4O2, MW 194.19 g/mol, 2 rings)',
      run() {
        const p = NS.Formats.parseSmiles('Cn1cnc2c1c(=O)n(C)c(=O)n2C');
        const an = NS.Analysis.analyzeMolecule(p.atoms, p.bonds);
        if (an.formula.plain !== 'C8H10N4O2') throw new Error(`Expected C8H10N4O2, got ${an.formula.plain}`);
        if (Math.abs(an.mw - 194.1906) > 0.08) throw new Error(`MW mismatch: ${an.mw}`);
        if (an.ringCount !== 2) throw new Error(`Expected 2 rings, got ${an.ringCount}`);
        return `${an.formula.plain}, MW ${an.mw.toFixed(2)} g/mol, ${an.ringCount} fused rings`;
      },
    },
    {
      name: 'MOL V2000 Round-Trip (Connectivity, Stereochemistry, Formal Charge & Isotope)',
      run() {
        const a1 = { id: 'a1', el: 'C', x: 100, y: 100, charge: 0, isotope: 13, radical: 0, lonePairs: 0, atomMap: 1 };
        const a2 = { id: 'a2', el: 'N', x: 148, y: 100, charge: 1, isotope: 0, radical: 0, lonePairs: 0, atomMap: 2 };
        const b1 = { id: 'b1', a1: 'a1', a2: 'a2', order: 1, stereo: 'wedge' };
        const mol = NS.Formats.exportMolV2000([a1, a2], [b1], 'StereoTest');
        const back = NS.Formats.parseMolV2000(mol);
        if (back.atoms.length !== 2 || back.bonds.length !== 1) throw new Error('Atom/bond count lost');
        if (back.atoms[0].isotope !== 13 || back.atoms[1].charge !== 1) throw new Error('Isotope or charge lost');
        if (back.bonds[0].stereo !== 'wedge') throw new Error('Wedge stereochemistry lost');
        return 'Preserved 2 atoms, 13C isotope, +1 charge, and wedge bond cleanly';
      },
    },
    {
      name: 'SDF & CDXML & RXN Export/Import Round-Trip',
      run() {
        const rxnScene = NS.Templates.instantiateTemplate(NS.Templates.getById('tpl-rxn-esterification'));
        const rxn = NS.Formats.exportRxnV2000(rxnScene, 'Fischer');
        const backRxn = NS.Formats.parseRxnV2000(rxn);
        if (!backRxn.atoms.length || !backRxn.arrows.length) throw new Error('RXN round-trip failed');
        const sdf = NS.Formats.exportSdf(rxnScene, 'Fischer');
        const backSdf = NS.Formats.parseSdf(sdf);
        if (backSdf.atoms.length < 4) throw new Error('SDF round-trip failed');
        const cdx = NS.Formats.exportCdxml(rxnScene, 'Fischer');
        const backCdx = NS.Formats.parseCdxml(cdx);
        if (backCdx.atoms.length !== rxnScene.atoms.length) throw new Error('CDXML atom count mismatch');
        return `RXN (${backRxn.atoms.length} atoms), SDF (${backSdf.atoms.length} atoms), CDXML (${backCdx.atoms.length} atoms)`;
      },
    },
    {
      name: 'SMILES Round-Trip & Clean Structure Connectivity Integrity',
      run() {
        const p = NS.Formats.parseSmiles('OCC(=O)O');
        const before = NS.Analysis.analyzeMolecule(p.atoms, p.bonds).formula.plain;
        const cleaned = NS.MolGraph.cleanStructure({ atoms: p.atoms, bonds: p.bonds, arrows: [], brackets: [] });
        const after = NS.Analysis.analyzeMolecule(cleaned.atoms, cleaned.bonds).formula.plain;
        const sm = NS.Formats.exportSmiles(cleaned.atoms, cleaned.bonds);
        const reparsed = NS.Formats.parseSmiles(sm);
        const f3 = NS.Analysis.analyzeMolecule(reparsed.atoms, reparsed.bonds).formula.plain;
        if (before !== after || before !== f3) throw new Error(`Formula drift: ${before} -> ${after} -> ${f3}`);
        return `Preserved ${before} across Clean Structure & SMILES (${sm})`;
      },
    },
    {
      name: 'Exact Matrix Reaction Equation Balancer (C3H8 + O2 -> CO2 + H2O)',
      run() {
        const res = NS.Analysis.balanceEquation('C3H8 + O2 -> CO2 + H2O');
        const expected = [1, 5, 3, 4];
        if (res.coefficients.join(',') !== expected.join(',')) {
          throw new Error(`Expected 1,5,3,4 got ${res.coefficients.join(',')}`);
        }
        return 'Balanced cleanly: 1 C3H8 + 5 O2 -> 3 CO2 + 4 H2O';
      },
    },
    {
      name: 'Valence Checker Detects Over-Valent Carbon',
      run() {
        const atoms = [
          { id: 'c', el: 'C', x: 0, y: 0, charge: 0 },
          { id: 'o1', el: 'O', x: 48, y: 0, charge: 0 },
          { id: 'o2', el: 'O', x: -48, y: 0, charge: 0 },
          { id: 'o3', el: 'O', x: 0, y: 48, charge: 0 },
        ];
        const bonds = [
          { id: 'b1', a1: 'c', a2: 'o1', order: 2, stereo: 'none' },
          { id: 'b2', a1: 'c', a2: 'o2', order: 2, stereo: 'none' },
          { id: 'b3', a1: 'c', a2: 'o3', order: 1, stereo: 'none' },
        ];
        const an = NS.Analysis.analyzeMolecule(atoms, bonds);
        if (!an.warnings.some((w) => w.includes('Invalid valence'))) throw new Error('Failed to flag pentavalent carbon');
        return 'Flagged invalid carbon valence (bond order sum 5 > 4)';
      },
    },
  ];

  function runAll() {
    return TESTS.map((t) => {
      try {
        return { name: t.name, passed: true, detail: t.run() };
      } catch (err) {
        return { name: t.name, passed: false, detail: err.message || String(err) };
      }
    });
  }

  NS.ChemTests = { TESTS, runAll };
})(typeof window !== 'undefined' ? window : globalThis);
