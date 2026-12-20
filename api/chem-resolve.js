/**
 * Open Chem — Stateless Chemical Resolution Proxy Fallback (/api/chem-resolve)
 * Forwards ONLY explicit chemical query strings to official EBI OPSIN or NCBI PubChem
 * when direct browser CORS requests fail. Stores zero query history or workspace data.
 */

const OPSIN_BASE = 'https://www.ebi.ac.uk/opsin/ws';
const PUG_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const service = String(req.query?.service || '').toLowerCase();
  const op = String(req.query?.op || '').toLowerCase();
  const q = String(req.query?.q || '').trim();

  if (!q || q.length > 600) {
    return res.status(400).json({ error: 'Missing or overly long chemical query.' });
  }

  let targetUrl = null;
  let fetchOpts = { method: 'GET', headers: { 'User-Agent': 'OpenChem-By-OpenSign/1.0' } };
  let isText = false;

  if (service === 'opsin') {
    const ext = op === 'cml' ? 'cml' : 'json';
    targetUrl = `${OPSIN_BASE}/${encodeURIComponent(q)}.${ext}`;
    isText = ext === 'cml';
  } else if (service === 'pubchem') {
    if (op === 'cids_name') {
      targetUrl = `${PUG_BASE}/compound/name/${encodeURIComponent(q)}/cids/JSON`;
    } else if (op === 'cids_inchikey') {
      targetUrl = `${PUG_BASE}/compound/inchikey/${encodeURIComponent(q)}/cids/JSON`;
    } else if (op === 'cids_inchi') {
      targetUrl = `${PUG_BASE}/compound/inchi/cids/JSON`;
      fetchOpts = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'OpenChem-By-OpenSign/1.0' }, body: `inchi=${encodeURIComponent(q)}` };
    } else if (op === 'cids_smiles') {
      targetUrl = `${PUG_BASE}/compound/smiles/cids/JSON`;
      fetchOpts = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'OpenChem-By-OpenSign/1.0' }, body: `smiles=${encodeURIComponent(q)}` };
    } else if (op === 'props') {
      if (!/^\d+(,\d+){0,15}$/.test(q)) return res.status(400).json({ error: 'Invalid CID list.' });
      const props = 'Title,IUPACName,MolecularFormula,MolecularWeight,ConnectivitySMILES,SMILES,InChI,InChIKey';
      targetUrl = `${PUG_BASE}/compound/cid/${q}/property/${props}/JSON`;
    } else if (op === 'synonyms') {
      if (!/^\d+$/.test(q)) return res.status(400).json({ error: 'Invalid CID.' });
      targetUrl = `${PUG_BASE}/compound/cid/${q}/synonyms/JSON`;
    } else if (op === 'sdf2d') {
      if (!/^\d+$/.test(q)) return res.status(400).json({ error: 'Invalid CID.' });
      targetUrl = `${PUG_BASE}/compound/cid/${q}/SDF?record_type=2d`;
      isText = true;
    } else if (op === 'sdf3d') {
      if (!/^\d+$/.test(q)) return res.status(400).json({ error: 'Invalid CID.' });
      targetUrl = `${PUG_BASE}/compound/cid/${q}/SDF?record_type=3d`;
      isText = true;
    }
  }

  if (!targetUrl) {
    return res.status(400).json({ error: 'Unsupported chemical resolution operation.' });
  }

  try {
    const upstream = await fetch(targetUrl, fetchOpts);
    const bodyText = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8');
    return res.send(bodyText);
  } catch (err) {
    return res.status(502).json({ error: 'Upstream chemical service unreachable.' });
  }
};
