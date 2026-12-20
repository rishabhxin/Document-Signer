(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OPSIN_BASE = 'https://www.ebi.ac.uk/opsin/ws';
  const PROXY_BASE = '/api/chem-resolve';

  async function fetchSimple(url, expect = 'json', timeoutMs = 11000) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      // Zero custom headers -> avoids CORS preflight OPTIONS rejections
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined });
      let data = null;
      try { data = expect === 'text' ? await res.text() : await res.json(); } catch (_) {}
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, networkError: true, aborted: err?.name === 'AbortError', status: 0, data: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function parseIupacName(name) {
    const clean = String(name || '').trim();
    const encoded = encodeURIComponent(clean);
    let res = await fetchSimple(`${OPSIN_BASE}/${encoded}.json`, 'json');

    // Automatic same-origin proxy fallback if browser blocks direct EBI CORS
    if (res.networkError && typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      res = await fetchSimple(`${PROXY_BASE}?service=opsin&op=json&q=${encoded}`, 'json');
    }

    if (res.networkError) {
      return {
        found: false,
        source: 'OPSIN',
        serviceError: true,
        warnings: [],
        error: res.aborted ? 'OPSIN parser timed out.' : 'Could not reach the EBI OPSIN service.',
      };
    }

    const data = res.data;
    if (!data) {
      if (res.status === 404) {
        return { found: false, source: 'OPSIN', unsupported: true, warnings: [], error: 'Not recognised by OPSIN IUPAC parser.' };
      }
      return { found: false, source: 'OPSIN', serviceError: true, warnings: [], error: 'OPSIN web service is temporarily unavailable.' };
    }

    const opsinStatus = String(data.status || '').toUpperCase();
    const warnings = [];
    if (data.message && data.message.trim()) warnings.push(`OPSIN: ${data.message.trim()}`);

    if (opsinStatus === 'FAILURE' || (!data.smiles && !data.cml)) {
      return {
        found: false,
        source: 'OPSIN',
        unsupported: true,
        warnings,
        error: data.message || 'This name could not be interpreted by the OPSIN nomenclature parser.',
      };
    }

    let cml = data.cml || null;
    if (!cml && res.ok) {
      let cmlRes = await fetchSimple(`${OPSIN_BASE}/${encoded}.cml`, 'text', 8000);
      if (cmlRes.networkError && typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
        cmlRes = await fetchSimple(`${PROXY_BASE}?service=opsin&op=cml&q=${encoded}`, 'text', 8000);
      }
      if (cmlRes.ok && cmlRes.data && cmlRes.data.includes('<cml')) cml = cmlRes.data;
    }

    return {
      found: true,
      source: 'OPSIN',
      sourceUrl: 'https://www.ebi.ac.uk/opsin/',
      status: opsinStatus,
      smiles: data.smiles || null,
      inchi: data.inchi || data.stdinchi || null,
      stdinchi: data.stdinchi || null,
      inchikey: data.stdinchikey || null,
      cml,
      iupacName: clean,
      warnings,
    };
  }

  N2S.OpsinService = {
    OPSIN_BASE,
    parseIupacName,
  };
})(typeof window !== 'undefined' ? window : globalThis);
