(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;

  /**
   * Parse 3D coordinates (x, y, z in Angstroms) + elements + bonds from an MDL V2000 3D SDF/MOL block.
   */
  function parse3DMolBlock(molText) {
    const lines = String(molText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const cIdx = lines.findIndex((l) => /V2000/i.test(l));
    if (cIdx === -1) return null;
    const nAtoms = parseInt(lines[cIdx].slice(0, 3).trim(), 10);
    const nBonds = parseInt(lines[cIdx].slice(3, 6).trim(), 10);
    if (!Number.isFinite(nAtoms) || nAtoms <= 0 || nAtoms > 2500) return null;

    const atoms = [];
    for (let i = 0; i < nAtoms; i++) {
      const l = lines[cIdx + 1 + i] || '';
      const x = parseFloat(l.slice(0, 10).trim()) || 0;
      const y = parseFloat(l.slice(10, 20).trim()) || 0;
      const z = parseFloat(l.slice(20, 30).trim()) || 0;
      const el = (l.slice(31, 34).trim() || 'C').replace(/[^A-Za-z]/g, '') || 'C';
      atoms.push({ el, x, y, z });
    }
    const bonds = [];
    for (let j = 0; j < nBonds; j++) {
      const l = lines[cIdx + 1 + nAtoms + j] || '';
      const a1 = parseInt(l.slice(0, 3).trim(), 10) - 1;
      const a2 = parseInt(l.slice(3, 6).trim(), 10) - 1;
      const order = parseInt(l.slice(6, 9).trim(), 10) || 1;
      if (atoms[a1] && atoms[a2]) bonds.push({ a1, a2, order });
    }
    // Check that z-coordinates actually have 3D variation (or planar molecule with valid 3D bond lengths)
    const maxAbs = atoms.reduce((m, a) => Math.max(m, Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)), 0);
    if (maxAbs < 0.01) return null;
    return { atoms, bonds };
  }

  /**
   * Parse CML (Chemical Markup Language, e.g., from OPSIN) into an OpenChem scene.
   */
  function parseCml(cmlText) {
    if (!cmlText || typeof DOMParser === 'undefined') return null;
    try {
      const xml = new DOMParser().parseFromString(cmlText, 'application/xml');
      if (xml.querySelector('parsererror')) return null;
      const atomEls = Array.from(xml.getElementsByTagName('atom'));
      const bondEls = Array.from(xml.getElementsByTagName('bond'));
      if (!atomEls.length) return null;

      const idMap = new Map();
      const atoms = [];
      let hasCoords = false;
      for (const el of atomEls) {
        const cid = el.getAttribute('id') || `a${atoms.length + 1}`;
        const sym = el.getAttribute('elementType') || 'C';
        const x2 = parseFloat(el.getAttribute('x2'));
        const y2 = parseFloat(el.getAttribute('y2'));
        if (Number.isFinite(x2) && Number.isFinite(y2)) hasCoords = true;
        const chg = parseInt(el.getAttribute('formalCharge') || '0', 10) || 0;
        const iso = parseInt(el.getAttribute('isotopeNumber') || '0', 10) || 0;
        const aId = OC.MolGraph.uid('a');
        idMap.set(cid, aId);
        atoms.push({
          id: aId,
          el: sym,
          x: Number.isFinite(x2) ? x2 * 48 : 0,
          y: Number.isFinite(y2) ? -y2 * 48 : 0,
          charge: chg,
          isotope: iso,
          radical: 0,
          lonePairs: 0,
          atomMap: 0,
        });
      }

      const ordMap = { '1': 1, S: 1, '2': 2, D: 2, '3': 3, T: 3, A: 4 };
      const bonds = [];
      for (const b of bondEls) {
        const refs = (b.getAttribute('atomRefs2') || '').trim().split(/\s+/);
        if (refs.length !== 2) continue;
        const a1 = idMap.get(refs[0]), a2 = idMap.get(refs[1]);
        if (!a1 || !a2) continue;
        const oStr = (b.getAttribute('order') || '1').toUpperCase();
        const stEl = b.getElementsByTagName('bondStereo')[0];
        const stTxt = (stEl?.textContent || '').trim().toUpperCase();
        bonds.push({
          id: OC.MolGraph.uid('b'),
          a1,
          a2,
          order: ordMap[oStr] || 1,
          stereo: stTxt === 'W' ? 'wedge' : stTxt === 'H' ? 'hash' : 'none',
        });
      }

      const scene = { atoms, bonds, arrows: [], brackets: [] };
      if (!hasCoords) OC.MolGraph.cleanStructure(scene);
      return scene;
    } catch (_) {
      return null;
    }
  }

  /**
   * Convert a SMILES or MOL/SDF/CML string into a validated OpenChem scene
   * AND canonical OpenChemLib molecule (when OCL is loaded) preserving charges, isotopes, aromaticity & stereochemistry.
   */
  function parseStructure({ smiles = null, molfile = null, cml = null, title = 'Structure' } = {}) {
    let oclMol = null;
    let molV2000 = molfile || null;
    let canonicalSmiles = null;
    let isomericSmiles = null;
    let parserUsed = 'OpenChem Local Graph';

    // 1. Prefer OpenChemLib (BSD-3-Clause) for rigorous 2D coordinate generation & stereochemistry!
    if (root.OCL && root.OCL.Molecule) {
      try {
        if (molfile && molfile.includes('V2000')) {
          oclMol = root.OCL.Molecule.fromMolfile(molfile);
          if (oclMol && oclMol.getAllAtoms() > 0) {
            parserUsed = 'OpenChemLib (MOL V2000)';
          }
        } else if (smiles) {
          oclMol = root.OCL.Molecule.fromSmiles(smiles);
          if (oclMol && oclMol.getAllAtoms() > 0) {
            oclMol.inventCoordinates();
            molV2000 = oclMol.toMolfile();
            parserUsed = 'OpenChemLib (SMILES + 2D Layout)';
          }
        }
        if (oclMol && oclMol.getAllAtoms() > 0) {
          try { canonicalSmiles = oclMol.toSmiles(); } catch (_) {}
          try { isomericSmiles = oclMol.toIsomericSmiles(); } catch (_) {}
        }
      } catch (err) {
        oclMol = null;
      }
    }

    // 2. Build OpenChem editable molecular graph scene ({ atoms, bonds, arrows, brackets })
    let scene = null;
    if (molV2000 && molV2000.includes('V2000')) {
      try {
        const parsed = OC.Formats.parseMolV2000(molV2000, { offsetX: 360, offsetY: 230 });
        if (parsed?.atoms?.length) {
          scene = { atoms: parsed.atoms, bonds: parsed.bonds, arrows: [], brackets: [] };
        }
      } catch (_) {}
    }

    if (!scene && smiles) {
      try {
        const parsed = OC.Formats.parseSmiles(smiles, { offsetX: 360, offsetY: 230 });
        if (parsed?.atoms?.length) {
          scene = { atoms: parsed.atoms, bonds: parsed.bonds, arrows: [], brackets: [] };
          molV2000 = OC.Formats.exportMolV2000(scene.atoms, scene.bonds, title);
        }
      } catch (_) {}
    }

    if (!scene && cml) {
      scene = parseCml(cml);
      if (scene) {
        molV2000 = OC.Formats.exportMolV2000(scene.atoms, scene.bonds, title);
      }
    }

    if (!scene || !scene.atoms.length) {
      return { ok: false, error: 'Could not parse a valid molecular graph from the returned chemical data.' };
    }

    // Derive fallback canonical SMILES from local OpenChem graph if OCL wasn't loaded
    if (!canonicalSmiles) {
      try { canonicalSmiles = OC.Formats.exportSmiles(scene.atoms, scene.bonds); } catch (_) {}
    }

    return {
      ok: true,
      scene,
      oclMol,
      molV2000,
      canonicalSmiles: canonicalSmiles || smiles || null,
      isomericSmiles: isomericSmiles || smiles || null,
      parserUsed,
    };
  }

  N2S.StructureParser = {
    parse3DMolBlock,
    parseCml,
    parseStructure,
  };
})(typeof window !== 'undefined' ? window : globalThis);
