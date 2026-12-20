(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const PUG_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  const CAS_EXACT_RE = /^\d{2,7}-\d{2}-\d$/;

  async function pugFetch(url, { method = 'GET', body = null, headers = {}, expect = 'json', timeoutMs = 12000 } = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method,
        headers,
        body,
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (res.status === 404) return { ok: false, notFound: true, status: 404, data: null };
      if (!res.ok) return { ok: false, notFound: false, status: res.status, data: null };
      const data = expect === 'text' ? await res.text() : await res.json();
      return { ok: true, notFound: false, status: res.status, data };
    } catch (err) {
      return { ok: false, networkError: true, aborted: err?.name === 'AbortError', data: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Look up candidate PubChem CIDs by name, CAS number, InChI, InChIKey, or SMILES.
   */
  async function resolveCids(query, mode = 'name') {
    const clean = String(query || '').trim();
    if (!clean) return { cids: [], notFound: true };

    let res;
    if (mode === 'cid') {
      return { cids: [Number(clean)].filter(Number.isFinite), notFound: false };
    } else if (mode === 'inchi') {
      res = await pugFetch(`${PUG_BASE}/compound/inchi/cids/JSON`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `inchi=${encodeURIComponent(clean)}`,
      });
    } else if (mode === 'inchikey') {
      res = await pugFetch(`${PUG_BASE}/compound/inchikey/${encodeURIComponent(clean)}/cids/JSON`);
    } else if (mode === 'smiles') {
      res = await pugFetch(`${PUG_BASE}/compound/smiles/cids/JSON`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `smiles=${encodeURIComponent(clean)}`,
      });
    } else {
      // Name, synonym, or CAS Registry Number (PubChem indexes CAS in compound/name)
      res = await pugFetch(`${PUG_BASE}/compound/name/${encodeURIComponent(clean)}/cids/JSON`);
    }

    if (res.networkError) {
      return { cids: [], serviceError: true, error: 'PubChem service is temporarily unavailable.' };
    }
    if (res.notFound || !res.ok) {
      return { cids: [], notFound: true };
    }
    const cids = (res.data?.IdentifierList?.CID || []).filter((c) => Number.isFinite(Number(c)) && Number(c) > 0);
    return { cids, notFound: cids.length === 0 };
  }

  /**
   * Fetch structured chemical properties for one or multiple CIDs.
   */
  async function fetchProperties(cids) {
    const list = (Array.isArray(cids) ? cids : [cids]).slice(0, 8);
    if (!list.length) return [];
    const props = [
      'Title',
      'IUPACName',
      'MolecularFormula',
      'MolecularWeight',
      'CanonicalSMILES',
      'IsomericSMILES',
      'ConnectivitySMILES',
      'SMILES',
      'InChI',
      'InChIKey',
    ].join(',');
    const res = await pugFetch(`${PUG_BASE}/compound/cid/${list.join(',')}/property/${props}/JSON`);
    if (!res.ok || !res.data?.PropertyTable?.Properties) return [];
    return res.data.PropertyTable.Properties.map((p) => ({
      cid: p.CID,
      title: p.Title || null,
      iupacName: p.IUPACName || null,
      formula: p.MolecularFormula || null,
      mw: p.MolecularWeight ? parseFloat(p.MolecularWeight) : null,
      canonicalSmiles: p.CanonicalSMILES || p.ConnectivitySMILES || null,
      isomericSmiles: p.IsomericSMILES || p.SMILES || p.CanonicalSMILES || null,
      inchi: p.InChI || null,
      inchikey: p.InChIKey || null,
      pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
    }));
  }

  /**
   * Fetch verified CAS Registry Number from PubChem synonyms (only returns verified check-digit CAS).
   */
  async function fetchVerifiedCas(cid, expectedCas = null) {
    const res = await pugFetch(`${PUG_BASE}/compound/cid/${cid}/synonyms/JSON`, { timeoutMs: 8000 });
    if (!res.ok) return null;
    const syns = res.data?.InformationList?.Information?.[0]?.Synonym || [];
    if (expectedCas && syns.includes(expectedCas)) return expectedCas;
    for (const s of syns) {
      if (CAS_EXACT_RE.test(s) && N2S.InputDetection?.verifyCasChecksum(s)?.validChecksum) {
        return s;
      }
    }
    return null;
  }

  /**
   * Fetch genuine 2D SDF record from PubChem for exact stereochemical coordinates.
   */
  async function fetch2DSdf(cid) {
    const res = await pugFetch(`${PUG_BASE}/compound/cid/${cid}/SDF`, { expect: 'text', timeoutMs: 11000 });
    return res.ok && res.data && res.data.includes('V2000') ? res.data : null;
  }

  /**
   * Fetch PubChem MMFF94-computed 3D conformer SDF when available (never fails 2D!).
   */
  async function fetch3DSdf(cid) {
    const res = await pugFetch(`${PUG_BASE}/compound/cid/${cid}/SDF?record_type=3d`, { expect: 'text', timeoutMs: 11000 });
    if (!res.ok || !res.data || !res.data.includes('V2000')) return null;
    return res.data;
  }

  /**
   * Full PubChem CID hydrate: properties + 2D SDF + verified CAS.
   */
  async function fetchCompoundByCid(cid, expectedCas = null) {
    const [propsList, sdf2d, cas] = await Promise.all([
      fetchProperties([cid]),
      fetch2DSdf(cid),
      fetchVerifiedCas(cid, expectedCas),
    ]);
    const props = propsList[0];
    if (!props) return null;
    return {
      ...props,
      cas: cas || null,
      sdf2d: sdf2d || null,
      source: 'PubChem',
      sourceUrl: props.pubchemUrl,
    };
  }

  N2S.PubChemService = {
    PUG_BASE,
    resolveCids,
    fetchProperties,
    fetchVerifiedCas,
    fetch2DSdf,
    fetch3DSdf,
    fetchCompoundByCid,
  };
})(typeof window !== 'undefined' ? window : globalThis);
