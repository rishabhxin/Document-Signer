(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  const CATEGORIES = ['All', 'Organic', 'Biochemistry', 'Inorganic', 'Polymers', 'Reactions'];

  // Curated 14 Functional Groups that attach cleanly to selected atoms or drop onto canvas
  const FUNCTIONAL_GROUPS = [
    { id: 'fg-hydroxyl', name: 'Hydroxyl', formula: '–OH', smiles: 'O', desc: 'Alcohol / phenol group' },
    { id: 'fg-carbonyl', name: 'Carbonyl', formula: 'C=O', smiles: 'C=O', desc: 'Carbonyl double bond' },
    { id: 'fg-carboxyl', name: 'Carboxyl', formula: '–COOH', smiles: 'C(=O)O', desc: 'Carboxylic acid group' },
    { id: 'fg-aldehyde', name: 'Aldehyde', formula: '–CHO', smiles: 'C=O', desc: 'Terminal formyl group' },
    { id: 'fg-ketone', name: 'Ketone', formula: '–COCH₃', smiles: 'C(=O)C', desc: 'Acetyl / ketone group' },
    { id: 'fg-ester', name: 'Ester', formula: '–COOCH₃', smiles: 'C(=O)OC', desc: 'Methyl ester moiety' },
    { id: 'fg-ether', name: 'Ether', formula: '–OCH₃', smiles: 'OC', desc: 'Methoxy ether group' },
    { id: 'fg-amine', name: 'Amine', formula: '–NH₂', smiles: 'N', desc: 'Primary amine group' },
    { id: 'fg-amide', name: 'Amide', formula: '–CONH₂', smiles: 'C(=O)N', desc: 'Carboxamide group' },
    { id: 'fg-nitrile', name: 'Nitrile', formula: '–C≡N', smiles: 'C#N', desc: 'Cyano triple-bond group' },
    { id: 'fg-nitro', name: 'Nitro', formula: '–NO₂', smiles: '[N+](=O)[O-]', desc: 'Polar nitro substituent' },
    { id: 'fg-thiol', name: 'Thiol', formula: '–SH', smiles: 'S', desc: 'Sulfhydryl thiol group' },
    { id: 'fg-sulfonyl', name: 'Sulfonyl', formula: '–SO₂CH₃', smiles: 'S(=O)(=O)C', desc: 'Methylsulfonyl group' },
    { id: 'fg-phosphate', name: 'Phosphate', formula: '–PO₄H₂', smiles: 'OP(=O)(O)O', desc: 'Phosphoryl ester group' },
  ];

  // Chemically structured templates across all 5 categories
  const TEMPLATES = [
    /* ---------- ORGANIC CHEMISTRY ---------- */
    { id: 'tpl-benzene', category: 'Organic', title: 'Benzene', formula: 'C₆H₆', desc: '6-membered aromatic ring', featured: true, kind: 'smiles', smiles: 'c1ccccc1' },
    { id: 'tpl-aspirin', category: 'Organic', title: 'Aspirin', formula: 'C₉H₈O₄', desc: 'Acetylsalicylic acid', featured: true, kind: 'smiles', smiles: 'CC(=O)Oc1ccccc1C(=O)O' },
    { id: 'tpl-caffeine', category: 'Organic', title: 'Caffeine', formula: 'C₈H₁₀N₄O₂', desc: 'Purine alkaloid structure', kind: 'smiles', smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C' },
    { id: 'tpl-ethanol', category: 'Organic', title: 'Ethanol', formula: 'C₂H₆O', desc: 'Primary aliphatic alcohol', kind: 'smiles', smiles: 'CCO' },
    { id: 'tpl-acetic-acid', category: 'Organic', title: 'Acetic Acid', formula: 'C₂H₄O₂', desc: 'Simple carboxylic acid', kind: 'smiles', smiles: 'CC(=O)O' },
    { id: 'tpl-naphthalene', category: 'Organic', title: 'Naphthalene', formula: 'C₁₀H₈', desc: 'Fused bicyclic aromatic', kind: 'smiles', smiles: 'c1ccc2ccccc2c1' },
    { id: 'tpl-pyridine', category: 'Organic', title: 'Pyridine', formula: 'C₅H₅N', desc: 'Aromatic nitrogen heterocycle', kind: 'smiles', smiles: 'c1ccncc1' },
    { id: 'tpl-phenol', category: 'Organic', title: 'Phenol', formula: 'C₆H₆O', desc: 'Hydroxybenzene derivative', kind: 'smiles', smiles: 'Oc1ccccc1' },
    { id: 'tpl-ibuprofen', category: 'Organic', title: 'Ibuprofen', formula: 'C₁₃H₁₈O₂', desc: 'Propionic acid NSAID', kind: 'smiles', smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1' },
    { id: 'tpl-hexane', category: 'Organic', title: 'n-Hexane', formula: 'C₆H₁₄', desc: 'Linear alkane chain', kind: 'smiles', smiles: 'CCCCCC' },

    /* ---------- BIOCHEMISTRY ---------- */
    { id: 'tpl-glycine', category: 'Biochemistry', title: 'Glycine', formula: 'C₂H₅NO₂', desc: 'Simplest proteinogenic amino acid', featured: true, kind: 'smiles', smiles: 'NCC(=O)O' },
    { id: 'tpl-alanine', category: 'Biochemistry', title: 'L-Alanine', formula: 'C₃H₇NO₂', desc: 'Chiral aliphatic amino acid', kind: 'smiles', smiles: 'CC(N)C(=O)O' },
    { id: 'tpl-glucose', category: 'Biochemistry', title: 'D-Glucose', formula: 'C₆H₁₂O₆', desc: 'Pyranose monosaccharide ring', featured: true, kind: 'smiles', smiles: 'OCC1OC(O)C(O)C(O)C1O' },
    { id: 'tpl-adenine', category: 'Biochemistry', title: 'Adenine', formula: 'C₅H₅N₅', desc: 'Purine nucleobase', kind: 'smiles', smiles: 'Nc1ncnc2[nH]cnc12' },
    { id: 'tpl-dopamine', category: 'Biochemistry', title: 'Dopamine', formula: 'C₈H₁₁NO₂', desc: 'Catecholamine neurotransmitter', kind: 'smiles', smiles: 'NCCc1ccc(O)c(O)c1' },

    /* ---------- INORGANIC CHEMISTRY ---------- */
    { id: 'tpl-sulfate', category: 'Inorganic', title: 'Sulfate Ion', formula: 'SO₄²⁻', desc: 'Tetrahedral oxyanion', kind: 'smiles', smiles: '[O-]S(=O)(=O)[O-]' },
    { id: 'tpl-nitrate', category: 'Inorganic', title: 'Nitrate Ion', formula: 'NO₃⁻', desc: 'Trigonal planar oxyanion', kind: 'smiles', smiles: '[O-][N+](=O)[O-]' },
    { id: 'tpl-carbonate', category: 'Inorganic', title: 'Carbonate Ion', formula: 'CO₃²⁻', desc: 'Inorganic carbonate anion', kind: 'smiles', smiles: '[O-]C(=O)[O-]' },
    { id: 'tpl-cisplatin', category: 'Inorganic', title: 'Cisplatin', formula: 'Pt(NH₃)₂Cl₂', desc: 'Square-planar Pt(II) complex', kind: 'smiles', smiles: 'N[Pt](N)(Cl)Cl' },

    /* ---------- POLYMERS ---------- */
    { id: 'tpl-polyethylene', category: 'Polymers', title: 'Polyethylene', formula: '–[CH₂–CH₂]ₙ–', desc: 'Linear polyolefin repeat unit', kind: 'polymer', smiles: 'CCCC', repeatLabel: 'n' },
    { id: 'tpl-polystyrene', category: 'Polymers', title: 'Polystyrene', formula: '–[CH₂–CH(Ph)]ₙ–', desc: 'Aromatic vinyl polymer unit', kind: 'polymer', smiles: 'CCC(c1ccccc1)C', repeatLabel: 'n' },
    { id: 'tpl-pvc', category: 'Polymers', title: 'PVC Repeat Unit', formula: '–[CH₂–CHCl]ₙ–', desc: 'Polyvinyl chloride monomer', kind: 'polymer', smiles: 'CCC(Cl)C', repeatLabel: 'n' },

    /* ---------- REACTION SCHEMES ---------- */
    {
      id: 'tpl-rxn-esterification',
      category: 'Reactions',
      title: 'Fischer Esterification',
      formula: 'RCOOH + ROH ⇌ RCOOR',
      desc: 'Acid-catalysed ester formation',
      featured: true,
      kind: 'reaction',
      reactants: ['CC(=O)O', 'CCO'],
      products: ['CC(=O)OCC', 'O'],
      arrow: { kind: 'equilibrium', aboveText: 'H₂SO₄ (cat.)', belowText: 'Reflux, 78 °C', catalyst: 'H₂SO₄', solvent: 'Ethanol', temp: '78 °C', yieldPct: '82%' },
    },
    {
      id: 'tpl-rxn-hydrogenation',
      category: 'Reactions',
      title: 'Alkene Hydrogenation',
      formula: 'C=C + H₂ → C–C',
      desc: 'Catalytic Pd/C addition',
      featured: true,
      kind: 'reaction',
      reactants: ['C1=CCCCC1'],
      products: ['C1CCCCC1'],
      arrow: { kind: 'forward', aboveText: 'H₂, Pd/C', belowText: 'EtOH, 25 °C', catalyst: 'Pd/C', solvent: 'EtOH', temp: '25 °C', yieldPct: '95%' },
    },
    {
      id: 'tpl-rxn-sn2',
      category: 'Reactions',
      title: 'SN2 Substitution',
      formula: 'R–Br + OH⁻ → R–OH',
      desc: 'Nucleophilic substitution',
      kind: 'reaction',
      reactants: ['CCBr'],
      products: ['CCO'],
      arrow: { kind: 'forward', aboveText: 'NaOH', belowText: 'DMSO, 25 °C', catalyst: 'NaOH', solvent: 'DMSO', temp: '25 °C', yieldPct: '88%' },
    },
    {
      id: 'tpl-rxn-oxidation',
      category: 'Reactions',
      title: 'Alcohol Oxidation',
      formula: 'R–CH₂OH → R–CHO',
      desc: 'Primary alcohol to aldehyde',
      kind: 'reaction',
      reactants: ['CCO'],
      products: ['CC=O'],
      arrow: { kind: 'forward', aboveText: 'PCC', belowText: 'CH₂Cl₂, 0 °C', catalyst: 'PCC', solvent: 'CH₂Cl₂', temp: '0 °C', yieldPct: '86%' },
    },
  ];

  /**
   * Build a genuine editable molecular scene (atoms, bonds, arrows, brackets) from any template.
   */
  function instantiateTemplate(tpl, { centerX = 420, centerY = 250 } = {}) {
    if (!tpl) return NS.MolGraph.createEmptyScene();
    if (tpl.kind === 'custom' && tpl.scene) {
      return NS.MolGraph.cloneScene(tpl.scene);
    }

    if (tpl.kind === 'reaction') {
      const scene = NS.MolGraph.createEmptyScene();
      (tpl.reactants || []).forEach((sm, idx) => {
        const parsed = NS.Formats.parseSmiles(sm, { offsetX: 165 + idx * 145, offsetY: centerY });
        scene.atoms.push(...parsed.atoms);
        scene.bonds.push(...parsed.bonds);
      });
      const arrStartX = 165 + Math.max(1, (tpl.reactants || []).length) * 140 - 40;
      const arrEndX = arrStartX + 120;
      scene.arrows.push({
        id: NS.MolGraph.uid('arr'),
        x1: arrStartX,
        y1: centerY,
        x2: arrEndX,
        y2: centerY,
        kind: tpl.arrow?.kind || 'forward',
        aboveText: tpl.arrow?.aboveText || '',
        belowText: tpl.arrow?.belowText || '',
        catalyst: tpl.arrow?.catalyst || '',
        solvent: tpl.arrow?.solvent || '',
        temp: tpl.arrow?.temp || '',
        pressure: tpl.arrow?.pressure || '',
        time: tpl.arrow?.time || '',
        yieldPct: tpl.arrow?.yieldPct || '',
      });
      (tpl.products || []).forEach((sm, idx) => {
        const parsed = NS.Formats.parseSmiles(sm, { offsetX: arrEndX + 110 + idx * 145, offsetY: centerY });
        scene.atoms.push(...parsed.atoms);
        scene.bonds.push(...parsed.bonds);
      });
      return scene;
    }

    const parsed = NS.Formats.parseSmiles(tpl.smiles || 'c1ccccc1', { offsetX: centerX, offsetY: centerY });
    const scene = { atoms: parsed.atoms, bonds: parsed.bonds, arrows: [], brackets: [] };

    if (tpl.kind === 'polymer' && scene.atoms.length) {
      const xs = scene.atoms.map((a) => a.x);
      const ys = scene.atoms.map((a) => a.y);
      scene.brackets.push({
        id: NS.MolGraph.uid('brk'),
        x: Math.min(...xs) + 18,
        y: Math.min(...ys) - 24,
        w: Math.max(64, (Math.max(...xs) - Math.min(...xs)) - 36),
        h: Math.max(76, (Math.max(...ys) - Math.min(...ys)) + 48),
        repeatLabel: tpl.repeatLabel || 'n',
      });
    }
    return scene;
  }

  NS.Templates = {
    CATEGORIES,
    FUNCTIONAL_GROUPS,
    TEMPLATES,
    getById: (id) => TEMPLATES.find((t) => t.id === id) || null,
    instantiateTemplate,
  };
})(typeof window !== 'undefined' ? window : globalThis);
