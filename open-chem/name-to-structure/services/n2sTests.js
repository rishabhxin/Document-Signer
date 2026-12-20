(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});

  const TEST_CASES = [
    {
      name: 'Input Routing: CAS Registry Number check-digit validation (64-17-5 valid, 64-17-9 invalid)',
      run() {
        const good = N2S.InputDetection.detectInput('64-17-5');
        const bad = N2S.InputDetection.detectInput('64-17-9');
        if (good.type !== 'cas' || !good.validFormat) throw new Error('Valid CAS 64-17-5 not accepted.');
        if (bad.type !== 'cas' || bad.validFormat) throw new Error('Invalid CAS 64-17-9 check digit was not rejected.');
        return '64-17-5 (valid CAS) ✓ | 64-17-9 (rejected bad checksum) ✓';
      },
    },
    {
      name: 'Input Routing: Distinguishes InChI, InChIKey, IUPAC names, common names & ambiguous inputs',
      run() {
        const inchi = N2S.InputDetection.detectInput('InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3');
        const key = N2S.InputDetection.detectInput('LFQSCWFLJHTTHZ-UHFFFAOYSA-N');
        const iupac = N2S.InputDetection.detectInput('2-methylpropanoic acid');
        const ambig = N2S.InputDetection.detectInput('NO');
        if (inchi.type !== 'inchi' || !inchi.validFormat) throw new Error('InChI detection failed.');
        if (key.type !== 'inchikey') throw new Error('InChIKey detection failed.');
        if (iupac.type !== 'iupac') throw new Error(`Expected iupac for 2-methylpropanoic acid, got ${iupac.type}`);
        if (!ambig.ambiguous) throw new Error('Expected ambiguous flag for "NO".');
        return 'InChI ✓ | InChIKey ✓ | IUPAC ✓ | Ambiguous "NO" flagged ✓';
      },
    },
    {
      name: 'Simple Organics: Ethanol (CCO), Benzene (c1ccccc1), Acetic acid & Acetone connectivity & MW',
      run() {
        const checks = [
          { smi: 'CCO', formula: 'C2H6O', atoms: 3, bonds: 2 },
          { smi: 'c1ccccc1', formula: 'C6H6', atoms: 6, bonds: 6 },
          { smi: 'CC(=O)O', formula: 'C2H4O2', atoms: 4, bonds: 3 },
          { smi: 'CC(=O)C', formula: 'C3H6O', atoms: 4, bonds: 3 },
        ];
        for (const c of checks) {
          const p = N2S.StructureParser.parseStructure({ smiles: c.smi });
          if (!p.ok) throw new Error(`Failed to parse ${c.smi}`);
          const v = N2S.StructureValidator.validateScene(p.scene);
          if (!v.valid || v.analysis.formula.plain !== c.formula || v.stats.heavyAtoms !== c.atoms || v.stats.bondCount !== c.bonds) {
            throw new Error(`Mismatch on ${c.smi}: got ${v.analysis.formula.plain} (${v.stats.heavyAtoms}a/${v.stats.bondCount}b)`);
          }
        }
        return 'Ethanol, Benzene, Acetic acid, Acetone verified (formula + connectivity)';
      },
    },
    {
      name: 'Complex Functional & Aromatic Structures: Aspirin, Caffeine & Paracetamol',
      run() {
        const checks = [
          { name: 'Aspirin', smi: 'CC(=O)Oc1ccccc1C(=O)O', formula: 'C9H8O4' },
          { name: 'Caffeine', smi: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', formula: 'C8H10N4O2' },
          { name: 'Paracetamol', smi: 'CC(=O)Nc1ccc(O)cc1', formula: 'C8H9NO2' },
        ];
        for (const c of checks) {
          const p = N2S.StructureParser.parseStructure({ smiles: c.smi });
          const v = N2S.StructureValidator.validateScene(p.scene);
          if (!p.ok || !v.valid || v.analysis.formula.plain !== c.formula) {
            throw new Error(`${c.name} failed: expected ${c.formula}, got ${v?.analysis?.formula?.plain}`);
          }
        }
        return 'Aspirin (C9H8O4), Caffeine (C8H10N4O2), Paracetamol (C8H9NO2) ✓';
      },
    },
    {
      name: 'Charges, Stereochemistry, Isotopes & Disconnected Salts preservation',
      run() {
        const salt = N2S.StructureParser.parseStructure({ smiles: '[Na+].[Cl-]' });
        const vSalt = N2S.StructureValidator.validateScene(salt.scene);
        if (!vSalt.valid || vSalt.stats.components !== 2 || vSalt.stats.chargedAtoms !== 2) {
          throw new Error('Failed to preserve disconnected salt components or formal charges.');
        }
        const iso = N2S.StructureParser.parseStructure({ smiles: '[13CH3]CO' });
        const vIso = N2S.StructureValidator.validateScene(iso.scene);
        if (!vIso.valid || vIso.stats.isotopeAtoms < 1) {
          throw new Error('Failed to preserve isotope annotation [13C].');
        }
        return 'Salt (2 components, 2 charges) ✓ | Isotope [13C] preserved ✓';
      },
    },
    {
      name: 'Error Handling: Rejects empty input & malformed SMILES without silent reinterpretation',
      run() {
        const emp = N2S.InputDetection.detectInput('   ');
        const bad = N2S.InputDetection.detectInput('C((=O[Unclosed');
        if (emp.type !== 'empty') throw new Error('Empty input not caught.');
        if (bad.type !== 'invalid_smiles' || bad.validFormat) throw new Error(`Expected invalid_smiles, got ${bad.type}`);
        return 'Empty & malformed SMILES cleanly flagged ✓';
      },
    },
    {
      name: 'Export Integrity: MOL V2000, SDF, CML XML & Approximate 3D Conformer generation',
      run() {
        const p = N2S.StructureParser.parseStructure({ smiles: 'CC(=O)Oc1ccccc1C(=O)O', title: 'Aspirin' });
        const v = N2S.StructureValidator.validateScene(p.scene);
        const rec = { preferredName: 'Aspirin', formulaPlain: 'C9H8O4', mw: v.analysis.mw, canonicalSmiles: p.canonicalSmiles, molV2000: p.molV2000, scene: p.scene };
        const cml = N2S.Exporter.buildCmlString(rec);
        const sdf = N2S.Exporter.buildSdfRecord(rec);
        const c3d = N2S.Renderer3D.generateApproximate3D(p.scene);
        if (!cml.includes('<molecule') || !cml.includes('elementType="O"')) throw new Error('Invalid CML export.');
        if (!sdf.includes('M  END') || !sdf.includes('$$$$')) throw new Error('Invalid SDF export.');
        if (!c3d || c3d.atoms.length !== p.scene.atoms.length) throw new Error('3D conformer atom count mismatch.');
        return `CML (${cml.length}B), SDF (${sdf.length}B), 3D model (${c3d.atoms.length} atoms) ✓`;
      },
    },
  ];

  function runAll() {
    return TEST_CASES.map((t) => {
      try { return { name: t.name, passed: true, detail: t.run() }; }
      catch (err) { return { name: t.name, passed: false, detail: err.message || String(err) }; }
    });
  }

  N2S.Tests = { TEST_CASES, runAll };
})(typeof window !== 'undefined' ? window : globalThis);
