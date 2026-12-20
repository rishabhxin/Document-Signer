(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const PUG_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  const PROXY_BASE = '/api/chem-resolve';
  const CAS_EXACT_RE = /^\d{2,7}-\d{2}-\d$/;

  async function doFetch(url, { method = 'GET', body = null, headers = null, expect = 'json', timeoutMs = 12000 } = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const opts = { method, signal: ctrl ? ctrl.signal : undefined };
      if (headers) opts.headers = headers;
      if (body) opts.body = body;
      const res = await fetch(url, opts);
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

  async function pugWithProxyFallback(directUrl, directOpts, proxyOp, proxyQ, expect = 'json') {
    const first = await doFetch(directUrl, { ...directOpts, expect });
    if (first.ok || first.notFound) return first;
    // If direct browser fetch failed (e.g. network/CORS/status 5xx) and running on HTTP(S), try Open Sign proxy
    if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol) && proxyOp) {
      const pUrl = `${PROXY_BASE}?service=pubchem&op=${encodeURIComponent(proxyOp)}&q=${encodeURIComponent(proxyQ)}`;
      const viaProxy = await doFetch(pUrl, { method: 'GET', expect });
      if (viaProxy.ok || viaProxy.notFound) return viaProxy;
    }
    return first;
  }

  async function resolveCids(query, mode = 'name') {
    const clean = String(query || '').trim();
    if (!clean) return { cids: [], notFound: true };

    if (mode === 'cid') {
      const n = Number(clean);
      return { cids: Number.isFinite(n) && n > 0 ? [n] : [], notFound: !(n > 0) };
    }

    let res;
    if (mode === 'inchi') {
      res = await pugWithProxyFallback(
        `${PUG_BASE}/compound/inchi/cids/JSON`,
        { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `inchi=${encodeURIComponent(clean)}` },
        'cids_inchi',
        clean
      );
    } else if (mode === 'inchikey') {
      res = await pugWithProxyFallback(
        `${PUG_BASE}/compound/inchikey/${encodeURIComponent(clean)}/cids/JSON`,
        { method: 'GET' },
        'cids_inchikey',
        clean
      );
    } else if (mode === 'smiles') {
      res = await pugWithProxyFallback(
        `${PUG_BASE}/compound/smiles/cids/JSON`,
        { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `smiles=${encodeURIComponent(clean)}` },
        'cids_smiles',
        clean
      );
    } else {
      res = await pugWithProxyFallback(
        `${PUG_BASE}/compound/name/${encodeURIComponent(clean)}/cids/JSON`,
        { method: 'GET' },
        'cids_name',
        clean
      );
    }

    if (res.networkError || (!res.ok && !res.notFound)) {
      return { cids: [], serviceError: true, error: 'PubChem service is temporarily unavailable.' };
    }
    if (res.notFound) {
      return { cids: [], notFound: true };
    }
    const cids = (res.data?.IdentifierList?.CID || [])
      .map(Number)
      .filter((c) => Number.isFinite(c) && c > 0);
    return { cids, notFound: cids.length === 0 };
  }

  async function fetchProperties(cids) {
    const list = (Array.isArray(cids) ? cids : [cids]).map(Number).filter((c) => Number.isFinite(c) && c > 0).slice(0, 8);
    if (!list.length) return [];
    const cidStr = list.join(',');
    const currentProps = 'Title,IUPACName,MolecularFormula,MolecularWeight,ConnectivitySMILES,SMILES,InChI,InChIKey';
    let res = await pugWithProxyFallback(
      `${PUG_BASE}/compound/cid/${cidStr}/property/${currentProps}/JSON`,
      { method: 'GET' },
      'props',
      cidStr
    );
    // Fallback to legacy property names if PubChem returns 400 on any mirror
    if (!res.ok) {
      const legacyProps = 'Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,IsomericSMILES,InChI,InChIKey';
      res = await doFetch(`${PUG_BASE}/compound/cid/${cidStr}/property/${legacyProps}/JSON`);
    }
    if (!res.ok || !res.data?.PropertyTable?.Properties) return [];
    return res.data.PropertyTable.Properties.map((p) => ({
      cid: p.CID,
      title: p.Title || null,
      iupacName: p.IUPACName || null,
      formula: p.MolecularFormula || null,
      mw: p.MolecularWeight ? parseFloat(p.MolecularWeight) : null,
      canonicalSmiles: p.ConnectivitySMILES || p.CanonicalSMILES || null,
      isomericSmiles: p.SMILES || p.IsomericSMILES || p.ConnectivitySMILES || p.CanonicalSMILES || null,
      inchi: p.InChI || null,
      inchikey: p.InChIKey || null,
      pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
    }));
  }

  async function fetchVerifiedCas(cid, expectedCas = null) {
    const res = await pugWithProxyFallback(
      `${PUG_BASE}/compound/cid/${cid}/synonyms/JSON`,
      { method: 'GET', timeoutMs: 8000 },
      'synonyms',
      String(cid)
    );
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

  async function fetch2DSdf(cid) {
    const res = await pugWithProxyFallback(
      `${PUG_BASE}/compound/cid/${cid}/SDF?record_type=2d`,
      { method: 'GET', timeoutMs: 11000 },
      'sdf2d',
      String(cid),
      'text'
    );
    return res.ok && res.data && res.data.includes('V2000') ? res.data : null;
  }

  async function fetch3DSdf(cid) {
    const res = await pugWithProxyFallback(
      `${PUG_BASE}/compound/cid/${cid}/SDF?record_type=3d`,
      { method: 'GET', timeoutMs: 11000 },
      'sdf3d',
      String(cid),
      'text'
    );
    if (!res.ok || !res.data || !res.data.includes('V2000')) return null;
    return res.data;
  }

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
