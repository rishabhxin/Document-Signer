(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  // Curated verified reference library so instant Name <-> SMILES resolution works even offline
  const CURATED_COMPOUNDS = [
    { name: 'Benzene', iupac: 'benzene', formula: 'C6H6', mw: 78.1118, smiles: 'c1ccccc1', inchi: 'InChI=1S/C6H6/c1-2-4-6-5-3-1/h1-6H', cid: 241 },
    { name: 'Aspirin', iupac: '2-acetyloxybenzoic acid', formula: 'C9H8O4', mw: 180.1574, smiles: 'CC(=O)Oc1ccccc1C(=O)O', inchi: 'InChI=1S/C9H8O4/c1-6(10)13-8-5-3-2-4-7(8)9(11)12/h2-5H,1H3,(H,11,12)', cid: 2244 },
    { name: 'Caffeine', iupac: '1,3,7-trimethylpurine-2,6-dione', formula: 'C8H10N4O2', mw: 194.1906, smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', inchi: 'InChI=1S/C8H10N4O2/c1-10-4-9-6-5(10)7(13)12(3)8(14)11(6)2/h4H,1-3H3', cid: 2519 },
    { name: 'Ethanol', iupac: 'ethanol', formula: 'C2H6O', mw: 46.0684, smiles: 'CCO', inchi: 'InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3', cid: 702 },
    { name: 'Acetic acid', iupac: 'acetic acid', formula: 'C2H4O2', mw: 60.052, smiles: 'CC(=O)O', inchi: 'InChI=1S/C2H4O2/c1-2(3)4/h1H3,(H,3,4)', cid: 176 },
    { name: 'Acetone', iupac: 'propan-2-one', formula: 'C3H6O', mw: 58.0791, smiles: 'CC(=O)C', inchi: 'InChI=1S/C3H6O/c1-3(2)4/h1-2H3', cid: 180 },
    { name: 'Paracetamol', iupac: 'N-(4-hydroxyphenyl)acetamide', formula: 'C8H9NO2', mw: 151.1626, smiles: 'CC(=O)Nc1ccc(O)cc1', inchi: 'InChI=1S/C8H9NO2/c1-6(10)9-7-2-4-8(11)5-3-7/h2-5,11H,1H3,(H,9,10)', cid: 1983 },
    { name: 'Ibuprofen', iupac: '2-[4-(2-methylpropyl)phenyl]propanoic acid', formula: 'C13H18O2', mw: 206.2808, smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1', inchi: 'InChI=1S/C13H18O2/c1-9(2)8-11-4-6-12(7-5-11)10(3)13(14)15/h4-7,9-10H,8H2,1-3H3,(H,14,15)', cid: 3672 },
    { name: 'Phenol', iupac: 'phenol', formula: 'C6H6O', mw: 94.1112, smiles: 'Oc1ccccc1', inchi: 'InChI=1S/C6H6O/c7-6-4-2-1-3-5-6/h1-5,7H', cid: 996 },
    { name: 'Aniline', iupac: 'aniline', formula: 'C6H7N', mw: 93.1265, smiles: 'Nc1ccccc1', inchi: 'InChI=1S/C6H7N/c7-6-4-2-1-3-5-6/h1-5H,7H2', cid: 6115 },
    { name: 'Toluene', iupac: 'methylbenzene', formula: 'C7H8', mw: 92.1384, smiles: 'Cc1ccccc1', inchi: 'InChI=1S/C7H8/c1-7-5-3-2-4-6-7/h2-6H,1H3', cid: 1140 },
    { name: 'Benzoic acid', iupac: 'benzoic acid', formula: 'C7H6O2', mw: 122.1213, smiles: 'O=C(O)c1ccccc1', inchi: 'InChI=1S/C7H6O2/c8-7(9)6-4-2-1-3-5-6/h1-5H,(H,8,9)', cid: 243 },
    { name: 'Salicylic acid', iupac: '2-hydroxybenzoic acid', formula: 'C7H6O3', mw: 138.1207, smiles: 'O=C(O)c1ccccc1O', inchi: 'InChI=1S/C7H6O3/c8-6-4-2-1-3-5(6)7(9)10/h1-4,8H,(H,9,10)', cid: 338 },
    { name: 'Pyridine', iupac: 'pyridine', formula: 'C5H5N', mw: 79.0999, smiles: 'c1ccncc1', inchi: 'InChI=1S/C5H5N/c1-2-4-6-5-3-1/h1-5H', cid: 1049 },
    { name: 'Naphthalene', iupac: 'naphthalene', formula: 'C10H8', mw: 128.1705, smiles: 'c1ccc2ccccc2c1', inchi: 'InChI=1S/C10H8/c1-2-6-10-8-4-3-7-9(10)5-1/h1-8H', cid: 931 },
    { name: 'Glycine', iupac: '2-aminoacetic acid', formula: 'C2H5NO2', mw: 75.0666, smiles: 'NCC(=O)O', inchi: 'InChI=1S/C2H5NO2/c3-1-2(4)5/h1,3H2,(H,4,5)', cid: 750 },
    { name: 'Alanine', iupac: '2-aminopropanoic acid', formula: 'C3H7NO2', mw: 89.0932, smiles: 'CC(N)C(=O)O', inchi: 'InChI=1S/C3H7NO2/c1-2(4)3(5)6/h2H,4H2,1H3,(H,5,6)', cid: 5950 },
    { name: 'D-Glucose', iupac: '(3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol', formula: 'C6H12O6', mw: 180.1559, smiles: 'OCC1OC(O)C(O)C(O)C1O', inchi: 'InChI=1S/C6H12O6/c7-1-2-3(8)4(9)5(10)6(11)12-2/h2-11H,1H2', cid: 5793 },
    { name: 'Water', iupac: 'oxidane', formula: 'H2O', mw: 18.0153, smiles: 'O', inchi: 'InChI=1S/H2O/h1H2', cid: 962 },
    { name: 'Ammonia', iupac: 'azane', formula: 'H3N', mw: 17.0305, smiles: 'N', inchi: 'InChI=1S/H3N/h1H3', cid: 222 },
    { name: 'Methane', iupac: 'methane', formula: 'CH4', mw: 16.0425, smiles: 'C', inchi: 'InChI=1S/CH4/h1H4', cid: 297 },
    { name: 'Cyclohexane', iupac: 'cyclohexane', formula: 'C6H12', mw: 84.1595, smiles: 'C1CCCCC1', inchi: 'InChI=1S/C6H12/c1-2-4-6-5-3-1/h1-6H2', cid: 8078 },
    { name: 'Dopamine', iupac: '4-(2-aminoethyl)benzene-1,2-diol', formula: 'C8H11NO2', mw: 153.1784, smiles: 'NCCc1ccc(O)c(O)c1', inchi: 'InChI=1S/C8H11NO2/c9-4-3-6-1-2-7(10)8(11)5-6/h1-2,5,10-11H,3-4,9H2', cid: 681 },
    { name: 'Adenine', iupac: '7H-purin-6-amine', formula: 'C5H5N5', mw: 135.1267, smiles: 'Nc1ncnc2[nH]cnc12', inchi: 'InChI=1S/C5H5N5/c6-4-3-5(9-1-7-3)10-2-8-4/h1-2H,(H3,6,7,8,9,10)', cid: 190 },
  ];

  function searchLocalLibrary(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return CURATED_COMPOUNDS.slice(0, 8);
    return CURATED_COMPOUNDS.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      c.iupac.toLowerCase().includes(q) ||
      c.formula.toLowerCase() === q ||
      String(c.cid) === q ||
      c.smiles.toLowerCase() === q ||
      c.inchi.toLowerCase() === q
    );
  }

  /**
   * Explicit user-initiated search against PubChem PUG REST API (never runs in background).
   * Falls back cleanly to curated local compounds when offline or not found.
   */
  async function searchPubChem(query, mode = 'name') {
    const q = String(query || '').trim();
    if (!q) throw new Error('Enter a compound name, CID, SMILES, or formula.');

    // 1. Check exact local curated matches first
    const localHits = searchLocalLibrary(q).map((c) => ({
      ...c,
      source: 'Open Chem Verified Reference',
      pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${c.cid}`,
      confidence: c.name.toLowerCase() === q.toLowerCase() ? 'Exact match' : 'Curated match',
    }));

    // 2. Explicit PubChem PUG REST lookup
    if (navigator.onLine) {
      try {
        const endpoint = mode === 'cid'
          ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${encodeURIComponent(q)}/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChI/JSON`
          : mode === 'smiles'
            ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(q)}/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChI/JSON`
            : mode === 'inchi'
              ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchi/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChI/JSON`
              : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChI/JSON`;

        const fetchOpts = mode === 'inchi'
          ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `inchi=${encodeURIComponent(q)}` }
          : { method: 'GET' };

        const res = await fetch(endpoint, fetchOpts);
        if (res.ok) {
          const json = await res.json();
          const props = json?.PropertyTable?.Properties || [];
          const pubchemHits = props.slice(0, 6).map((p) => ({
            cid: p.CID,
            name: p.Title || p.IUPACName || `CID ${p.CID}`,
            iupac: p.IUPACName || '',
            formula: p.MolecularFormula || '',
            mw: Number(p.MolecularWeight) || 0,
            smiles: p.CanonicalSMILES || p.ConnectivitySMILES || '',
            inchi: p.InChI || '',
            source: 'PubChem PUG REST API',
            pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
            confidence: 'PubChem record match',
          }));
          if (pubchemHits.length) return { results: pubchemHits, source: 'PubChem' };
        }
      } catch (_) {}
    }

    if (localHits.length) return { results: localHits, source: 'Local Curated Reference' };
    return { results: [], source: 'No match found' };
  }

  /**
   * Fetch 2D SDF directly from PubChem for a CID when online, or parse its SMILES locally.
   */
  async function loadCompoundStructure(compound) {
    if (compound.cid && navigator.onLine) {
      try {
        const res = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${compound.cid}/SDF?record_type=2d`);
        if (res.ok) {
          const sdf = await res.text();
          const parsed = NS.Formats.parseMolV2000(sdf);
          if (parsed.atoms.length) return { ...parsed, title: compound.name };
        }
      } catch (_) {}
    }
    if (compound.smiles) {
      const parsed = NS.Formats.parseSmiles(compound.smiles);
      return { ...parsed, title: compound.name };
    }
    throw new Error('Could not resolve a 2D molecular structure for this compound.');
  }

  NS.Research = {
    CURATED_COMPOUNDS,
    searchLocalLibrary,
    searchPubChem,
    loadCompoundStructure,
  };
})(typeof window !== 'undefined' ? window : globalThis);
