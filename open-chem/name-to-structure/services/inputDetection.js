(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});

  const INCHI_RE = /^InChI=1S?\/[^\s]+$/i;
  const INCHIKEY_RE = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/;
  const CAS_RE = /^(\d{2,7})-(\d{2})-(\d)$/;
  const CID_RE = /^(?:CID[:\s#-]*)?(\d{1,10})$/i;

  // Systematic IUPAC structural indicators (locants, stereodescriptors, systematic suffixes/infixes)
  const IUPAC_PATTERNS = [
    /(?:^|[\s,\-\(\[])\d+(?:,\d+)*-[a-z]/i,
    /\([RSEZ±\+\-](?:,[RSEZ±\+\-])*\)-/i,
    /(?:oic acid|oate|amide|nitrile|al|one|ol|ene|yne|ane|amine|imine|thiol|ether|oxy|oyl|yl)\b/i,
    /\b(?:meth|eth|prop|but|pent|hex|hept|oct|non|dec|cyclo|bicyclo|spiro|di|tri|tetra|penta|hexa|chloro|bromo|fluoro|iodo|nitro|amino|hydroxy|methyl|ethyl|propyl|phenyl|benzyl)/i,
  ];

  /**
   * Verify official CAS Registry Number check digit:
   * Sum of (digit_i * position_from_right) mod 10 === checkDigit.
   */
  function verifyCasChecksum(casStr) {
    const m = String(casStr || '').trim().match(CAS_RE);
    if (!m) return { matchesFormat: false, validChecksum: false };
    const digits = (m[1] + m[2]).split('').map(Number);
    const check = Number(m[3]);
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      sum += digits[digits.length - 1 - i] * (i + 1);
    }
    return { matchesFormat: true, validChecksum: (sum % 10) === check, normalized: `${m[1]}-${m[2]}-${m[3]}` };
  }

  /**
   * Chemistry-validated SMILES probe using OpenChemLib (when loaded) or OpenChem.Formats.parseSmiles.
   * Never relies solely on regex to decide whether a string is a valid SMILES.
   */
  function probeSmilesValidity(str) {
    if (!str || /\s/.test(str)) return { valid: false };
    if (str.length > 500) return { valid: false };
    // Quick character alphabet pre-filter for SMILES tokens
    if (!/^[A-Za-z0-9@+\-\[\]\(\)=#$%\.\/\\\*]+$/.test(str)) return { valid: false };

    // Must contain at least one valid organic/element letter
    if (!/[BCNOPSFIBrcnops]/.test(str) && !/\[[A-Z][a-z]?/.test(str)) return { valid: false };

    // Try OpenChemLib first if available
    if (root.OCL && root.OCL.Molecule) {
      try {
        const mol = root.OCL.Molecule.fromSmiles(str);
        if (mol && mol.getAllAtoms() > 0) {
          return { valid: true, engine: 'OpenChemLib', atomCount: mol.getAllAtoms() };
        }
      } catch (_) {
        return { valid: false };
      }
    }

    // Fallback to OpenChem local SMILES parser
    if (root.OpenChem?.Formats?.parseSmiles) {
      try {
        const parsed = root.OpenChem.Formats.parseSmiles(str);
        if (parsed && parsed.atoms && parsed.atoms.length > 0) {
          return { valid: true, engine: 'OpenChem', atomCount: parsed.atoms.length };
        }
      } catch (_) {
        return { valid: false };
      }
    }
    return { valid: false };
  }

  /**
   * Detect input type and ambiguity.
   * Returns { type, label, normalized, ambiguous, alternatives, confidence, notes }
   */
  function detectInput(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) {
      return { type: 'empty', label: 'Empty', normalized: '', ambiguous: false, alternatives: [] };
    }

    // 1. InChI
    if (/^InChI=/i.test(trimmed)) {
      const valid = INCHI_RE.test(trimmed);
      return {
        type: 'inchi',
        label: 'InChI Identifier',
        normalized: trimmed,
        validFormat: valid,
        ambiguous: false,
        alternatives: [],
        notes: valid ? 'Standard/Non-standard InChI string detected.' : 'Starts with "InChI=" but appears malformed.',
      };
    }

    // 2. InChIKey
    if (INCHIKEY_RE.test(trimmed)) {
      return {
        type: 'inchikey',
        label: 'InChIKey',
        normalized: trimmed,
        validFormat: true,
        ambiguous: false,
        alternatives: [],
        notes: '27-character InChIKey hash — requires database lookup (PubChem).',
      };
    }

    // 3. CAS Registry Number
    const casCheck = verifyCasChecksum(trimmed);
    if (casCheck.matchesFormat) {
      return {
        type: 'cas',
        label: casCheck.validChecksum ? 'CAS Registry Number' : 'CAS-like Number (Invalid Checksum)',
        normalized: casCheck.normalized,
        validFormat: casCheck.validChecksum,
        ambiguous: false,
        alternatives: [],
        notes: casCheck.validChecksum
          ? 'Valid CAS check digit verified — will resolve via PubChem identifier lookup.'
          : 'Matches CAS pattern but failed the official CAS check digit verification.',
      };
    }

    // 4. Explicit PubChem CID (e.g., "CID 2244" or "CID:2244")
    if (/^CID[:\s#-]+\d+$/i.test(trimmed)) {
      const m = trimmed.match(CID_RE);
      return {
        type: 'cid',
        label: 'PubChem CID',
        normalized: m[1],
        validFormat: true,
        ambiguous: false,
        alternatives: [],
        notes: `PubChem Compound ID ${m[1]}.`,
      };
    }

    // 5. Machine-readable SMILES vs Short Chemical Name ambiguity check
    const hasSmilesSyntax = /[=#\[\]\(\)@\/\\]/.test(trimmed) || (/[a-z]\d/.test(trimmed) && !/\s/.test(trimmed));
    const smilesProbe = !/\s/.test(trimmed) ? probeSmilesValidity(trimmed) : { valid: false };

    // Unmistakable SMILES (contains structural punctuation like =, #, (), [], @, ring digits without spaces, not hyphenated IUPAC)
    const looksLikeHyphenIupac = /^\d+(?:,\d+)*-[a-z]/i.test(trimmed) || /-[a-z]{3,}/i.test(trimmed);

    if (smilesProbe.valid && hasSmilesSyntax && !looksLikeHyphenIupac) {
      return {
        type: 'smiles',
        label: 'SMILES',
        normalized: trimmed,
        validFormat: true,
        ambiguous: false,
        alternatives: [],
        notes: `Validated as SMILES (${smilesProbe.atomCount} heavy atoms via ${smilesProbe.engine}).`,
      };
    }

    // Short alphabetic strings that happen to parse as valid SMILES AND could be common chemical abbreviations/names (e.g., "CC", "CCO", "CN", "NO", "CO", "CS", "BN", "SO")
    if (smilesProbe.valid && !looksLikeHyphenIupac && /^[A-Za-z0-9\.]+$/.test(trimmed)) {
      const commonShortWords = new Set(['CO', 'NO', 'CS', 'CN', 'BN', 'SO', 'OC', 'ON', 'In', 'Co', 'Ni', 'Cu', 'Sn', 'Bi', 'Br', 'Cl', 'Si', 'Se', 'Sc', 'Cr', 'Mn', 'Fe', 'Zn', 'As', 'Kr', 'Rb', 'Sr', 'Nb', 'Mo', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'Sb', 'Te', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Hf', 'Ta', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'Np', 'Pu']);
      if (trimmed.length <= 4 && commonShortWords.has(trimmed)) {
        return {
          type: 'ambiguous',
          label: 'Ambiguous (SMILES or Name)',
          normalized: trimmed,
          validFormat: true,
          ambiguous: true,
          alternatives: [
            { type: 'smiles', label: `Parse "${trimmed}" as SMILES` },
            { type: 'name', label: `Search "${trimmed}" as Chemical Name / Formula` },
          ],
          notes: `"${trimmed}" is valid both as a SMILES string and as a chemical symbol or name.`,
        };
      }
      // Longer organic SMILES strings like "CCO", "c1ccccc1", "CC(=O)O", "CCCN"
      if (/[cno]\d/.test(trimmed) || /^[BCNOPSFIBrCl\d\.]+$/.test(trimmed)) {
        return {
          type: 'smiles',
          label: 'SMILES',
          normalized: trimmed,
          validFormat: true,
          ambiguous: false,
          alternatives: [{ type: 'name', label: `Search "${trimmed}" as Chemical Name instead` }],
          notes: `Validated as SMILES (${smilesProbe.atomCount} heavy atoms).`,
        };
      }
    }

    // Detect malformed SMILES-like syntax (brackets, =, #, @, ring digits with no spaces, not an IUPAC name)
    if (!/\s/.test(trimmed) && /[\[\]=#@]/.test(trimmed) && !looksLikeHyphenIupac && !IUPAC_PATTERNS[1].test(trimmed)) {
      return {
        type: 'invalid_smiles',
        label: 'Malformed SMILES',
        normalized: trimmed,
        validFormat: false,
        ambiguous: false,
        alternatives: [{ type: 'name', label: 'Try searching as a Chemical Name instead' }],
        notes: 'Contains SMILES syntax characters but failed chemical SMILES parsing.',
      };
    }

    // 6. Distinguish systematic IUPAC nomenclature vs Common Name / Synonym
    const iupacScore = IUPAC_PATTERNS.reduce((acc, re) => acc + (re.test(trimmed) ? 1 : 0), 0);
    const isLikelyIupac = iupacScore >= 2 || /^\d+(?:,\d+)*-/.test(trimmed) || /\([RSEZ]\)-/.test(trimmed);

    return {
      type: isLikelyIupac ? 'iupac' : 'name',
      label: isLikelyIupac ? 'IUPAC Name' : 'Chemical Name',
      normalized: trimmed,
      validFormat: true,
      ambiguous: false,
      alternatives: [],
      notes: isLikelyIupac
        ? 'Systematic IUPAC nomenclature signals detected — will parse via OPSIN first with PubChem cross-reference.'
        : 'Chemical name / synonym — will resolve via PubChem and OPSIN.',
    };
  }

  N2S.InputDetection = {
    verifyCasChecksum,
    probeSmilesValidity,
    detectInput,
  };
})(typeof window !== 'undefined' ? window : globalThis);
