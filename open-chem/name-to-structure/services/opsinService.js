(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OPSIN_BASE = 'https://www.ebi.ac.uk/opsin/ws';

  async function fetchJsonWithTimeout(url, timeoutMs = 11000) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
      });
      let data = null;
      try { data = await res.json(); } catch (_) {}
      return { ok: res.ok, status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchTextWithTimeout(url, accept = 'text/plain', timeoutMs = 10000) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        headers: { Accept: accept },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res.ok) return null;
      return await res.text();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Parse a systematic IUPAC chemical name via official EBI OPSIN web service.
   * Preserves OPSIN status (SUCCESS | WARNING | FAILURE) and parser warnings.
   */
  async function parseIupacName(name) {
    const encoded = encodeURIComponent(String(name || '').trim());
    const url = `${OPSIN_BASE}/${encoded}.json`;

    try {
      const { ok, status, data } = await fetchJsonWithTimeout(url);
      if (!data) {
        if (status === 404) {
          return { found: false, source: 'OPSIN', unsupported: true, warnings: [], error: 'Not recognised by OPSIN IUPAC parser.' };
        }
        return { found: false, source: 'OPSIN', serviceError: true, warnings: [], error: 'OPSIN web service is temporarily unavailable.' };
      }

      const opsinStatus = String(data.status || '').toUpperCase();
      const warnings = [];
      if (data.message && data.message.trim()) {
        warnings.push(`OPSIN: ${data.message.trim()}`);
      }

      if (opsinStatus === 'FAILURE' || (!data.smiles && !data.cml)) {
        return {
          found: false,
          source: 'OPSIN',
          unsupported: true,
          warnings,
          error: data.message || 'This name could not be interpreted by the OPSIN nomenclature parser.',
        };
      }

      // Optionally fetch CML representation from OPSIN when available
      let cml = data.cml || null;
      if (!cml && ok) {
        cml = await fetchTextWithTimeout(`${OPSIN_BASE}/${encoded}.cml`, 'chemical/x-cml');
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
        iupacName: name.trim(),
        warnings,
      };
    } catch (err) {
      return {
        found: false,
        source: 'OPSIN',
        serviceError: true,
        warnings: [],
        error: err?.name === 'AbortError'
          ? 'OPSIN parser timed out.'
          : 'Could not reach the EBI OPSIN service.',
      };
    }
  }

  N2S.OpsinService = {
    OPSIN_BASE,
    parseIupacName,
  };
})(typeof window !== 'undefined' ? window : globalThis);
