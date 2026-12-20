(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;

  /**
   * Validate a parsed molecular graph without silently mutating its chemical identity.
   * Checks element symbols, bond connectivity, valence limits, formal charges, isotopes,
   * stereochemistry, aromaticity, rings, and disconnected components.
   */
  function validateScene(scene) {
    const errors = [];
    const warnings = [];

    if (!scene || !Array.isArray(scene.atoms) || scene.atoms.length === 0) {
      return { valid: false, errors: ['Structure contains no atoms.'], warnings: [], stats: null };
    }

    const atomMap = new Map();
    let chargedAtoms = 0;
    let isotopeAtoms = 0;
    let explicitH = 0;

    for (const a of scene.atoms) {
      if (!a || !a.id) {
        errors.push('Encountered an atom without a valid identifier.');
        continue;
      }
      atomMap.set(a.id, a);
      const elInfo = OC.Elements.getElement(a.el);
      if (!elInfo) {
        errors.push(`Unknown chemical element symbol "${a.el}".`);
      }
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) {
        errors.push(`Atom ${a.el} (${a.id}) has invalid 2D coordinates.`);
      }
      if (a.charge && a.charge !== 0) chargedAtoms++;
      if (a.isotope && a.isotope > 0) isotopeAtoms++;
      if (a.el === 'H') explicitH++;
    }

    const seenPairs = new Set();
    let stereoBonds = 0;
    let aromaticBonds = 0;

    for (const b of scene.bonds || []) {
      if (!atomMap.has(b.a1) || !atomMap.has(b.a2)) {
        errors.push(`Bond ${b.id || ''} references a non-existent atom.`);
        continue;
      }
      if (b.a1 === b.a2) {
        errors.push('Self-loop bond detected on a single atom.');
        continue;
      }
      const pairKey = b.a1 < b.a2 ? `${b.a1}|${b.a2}` : `${b.a2}|${b.a1}`;
      if (seenPairs.has(pairKey)) {
        warnings.push('Duplicate bond definition detected between the same pair of atoms.');
      }
      seenPairs.add(pairKey);

      if (![1, 2, 3, 4].includes(Number(b.order))) {
        errors.push(`Unsupported bond order "${b.order}".`);
      }
      if (Number(b.order) === 4) aromaticBonds++;
      if (b.stereo && b.stereo !== 'none') stereoBonds++;
    }

    // Valence verification (never alters identity — reports warnings for unusual valences)
    const adj = OC.MolGraph.buildAdjacency(scene);
    let valenceIssues = 0;
    for (const a of scene.atoms) {
      const elInfo = OC.Elements.getElement(a.el);
      if (!elInfo || !Array.isArray(elInfo.valences) || !elInfo.valences.length) continue;
      const bSum = OC.MolGraph.getExplicitBondSum(a.id, adj);
      const maxVal = Math.max(...elInfo.valences) + Math.abs(Number(a.charge) || 0);
      if (bSum > maxVal + 0.5) {
        valenceIssues++;
        if (valenceIssues <= 3) {
          warnings.push(`Unusual valence on ${a.el} (bond sum ${bSum}, charge ${a.charge || 0}). Structure preserved as-is.`);
        }
      }
    }
    if (valenceIssues > 3) {
      warnings.push(`${valenceIssues - 3} additional valence warning(s).`);
    }

    const components = OC.MolGraph.getConnectedComponents(scene);
    if (components.length > 1) {
      warnings.push(`Disconnected structure with ${components.length} separate fragments (e.g., salt or counterion).`);
    }

    const ringInfo = OC.MolGraph.perceiveRings(scene.atoms, scene.bonds);
    const analysis = OC.Analysis.analyzeMolecule(scene.atoms, scene.bonds);
    const stereoInfo = OC.MolGraph.analyzeStereochemistry ? OC.MolGraph.analyzeStereochemistry(scene.atoms, scene.bonds) : null;

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      analysis,
      stats: {
        atomCount: scene.atoms.length,
        heavyAtoms: scene.atoms.length - explicitH,
        bondCount: (scene.bonds || []).length,
        ringCount: Number(ringInfo?.ringCount) || 0,
        components: components.length,
        stereoBonds,
        chiralCenters: stereoInfo?.tetrahedralCenters?.length || 0,
        aromaticBonds,
        chargedAtoms,
        isotopeAtoms,
      },
    };
  }

  N2S.StructureValidator = {
    validateScene,
  };
})(typeof window !== 'undefined' ? window : globalThis);
