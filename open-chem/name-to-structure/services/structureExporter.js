(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;

  function safeSlug(name) {
    return String(name || 'molecule').trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'molecule';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /**
   * Build valid Chemical Markup Language (CML 2.4) XML preserving atom coordinates, charges, isotopes & stereo.
   */
  function buildCmlString(record) {
    if (record.cml && record.cml.includes('<molecule')) return record.cml;
    const sc = record.scene;
    const idMap = new Map();
    const atomsXml = sc.atoms.map((a, idx) => {
      const aid = `a${idx + 1}`;
      idMap.set(a.id, aid);
      const x2 = (a.x / 48).toFixed(4);
      const y2 = (-a.y / 48).toFixed(4);
      const chg = a.charge ? ` formalCharge="${a.charge}"` : '';
      const iso = a.isotope ? ` isotopeNumber="${a.isotope}"` : '';
      return `      <atom id="${aid}" elementType="${a.el}" x2="${x2}" y2="${y2}"${chg}${iso}/>`;
    }).join('\n');

    const bondsXml = (sc.bonds || []).map((b, idx) => {
      const r1 = idMap.get(b.a1), r2 = idMap.get(b.a2);
      if (!r1 || !r2) return '';
      const ord = b.order === 4 ? 'A' : String(b.order || 1);
      if (b.stereo === 'wedge' || b.stereo === 'hash') {
        return `      <bond id="b${idx + 1}" atomRefs2="${r1} ${r2}" order="${ord}"><bondStereo>${b.stereo === 'wedge' ? 'W' : 'H'}</bondStereo></bond>`;
      }
      return `      <bond id="b${idx + 1}" atomRefs2="${r1} ${r2}" order="${ord}"/>`;
    }).filter(Boolean).join('\n');

    const title = String(record.preferredName || 'Open Chem Structure').replace(/[<>&"]/g, '');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<cml xmlns="http://www.xml-cml.org/schema" convention="conventions:molecular">\n  <molecule id="m1" title="${title}">\n    <atomArray>\n${atomsXml}\n    </atomArray>\n    <bondArray>\n${bondsXml}\n    </bondArray>\n  </molecule>\n</cml>\n`;
  }

  /**
   * Build an annotated SDF record with verified chemical metadata properties.
   */
  function buildSdfRecord(record) {
    const mol = record.molV2000 || OC.Formats.exportMolV2000(record.scene.atoms, record.scene.bonds, record.preferredName);
    const props = [];
    if (record.preferredName) props.push(`> <NAME>\n${record.preferredName}\n`);
    if (record.iupacName) props.push(`> <IUPAC_NAME>\n${record.iupacName}\n`);
    if (record.formulaPlain) props.push(`> <FORMULA>\n${record.formulaPlain}\n`);
    if (record.mw) props.push(`> <MOLECULAR_WEIGHT>\n${record.mw.toFixed(4)}\n`);
    if (record.canonicalSmiles) props.push(`> <SMILES>\n${record.canonicalSmiles}\n`);
    if (record.inchi) props.push(`> <INCHI>\n${record.inchi}\n`);
    if (record.inchikey) props.push(`> <INCHIKEY>\n${record.inchikey}\n`);
    if (record.cas) props.push(`> <CAS>\n${record.cas}\n`);
    if (record.pubchemCid) props.push(`> <PUBCHEM_CID>\n${record.pubchemCid}\n`);
    if (record.source) props.push(`> <SOURCE>\n${record.source}\n`);
    return `${mol.trimEnd()}\n${props.join('\n')}\n$$$$\n`;
  }

  async function exportSingle(record, format, { showAllLabels = false, bgMode = 'white' } = {}) {
    if (!record || !record.scene) throw new Error('No validated structure to export.');
    const slug = safeSlug(record.preferredName || record.query);

    if (format === 'svg') {
      const svg = N2S.Renderer2D.buildSvgString(record.scene, { showAllLabels, bgMode, width: 960, height: 640 });
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${slug}.svg`);
      return `${slug}.svg`;
    }

    if (format === 'png') {
      const svg = N2S.Renderer2D.buildSvgString(record.scene, { showAllLabels, bgMode, width: 1200, height: 800 });
      const dataUrl = await OC.Formats.svgToPngDataUrl(svg, { width: 1200, height: 800, scale: 1, transparent: bgMode === 'transparent', bgColor: '#FFFFFF' });
      const bin = atob(dataUrl.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([arr], { type: 'image/png' }), `${slug}.png`);
      return `${slug}.png`;
    }

    if (format === 'mol') {
      const mol = record.molV2000 || OC.Formats.exportMolV2000(record.scene.atoms, record.scene.bonds, record.preferredName);
      downloadBlob(new Blob([mol], { type: 'chemical/x-mdl-molfile;charset=utf-8' }), `${slug}.mol`);
      return `${slug}.mol`;
    }

    if (format === 'sdf') {
      const sdf = buildSdfRecord(record);
      downloadBlob(new Blob([sdf], { type: 'chemical/x-mdl-sdfile;charset=utf-8' }), `${slug}.sdf`);
      return `${slug}.sdf`;
    }

    if (format === 'smiles') {
      const smi = record.isomericSmiles || record.canonicalSmiles;
      if (!smi) throw new Error('SMILES representation is unavailable for this structure.');
      downloadBlob(new Blob([`${smi}\t${record.preferredName || slug}\n`], { type: 'chemical/x-daylight-smiles;charset=utf-8' }), `${slug}.smi`);
      return `${slug}.smi`;
    }

    if (format === 'inchi') {
      if (!record.inchi) throw new Error('Verified InChI is not available for this structure (resolve via OPSIN or PubChem first).');
      downloadBlob(new Blob([`${record.inchi}\n`], { type: 'chemical/x-inchi;charset=utf-8' }), `${slug}.inchi`);
      return `${slug}.inchi`;
    }

    if (format === 'cml') {
      const cml = buildCmlString(record);
      downloadBlob(new Blob([cml], { type: 'chemical/x-cml;charset=utf-8' }), `${slug}.cml`);
      return `${slug}.cml`;
    }

    if (format === 'cdxml') {
      const cdxml = OC.Formats.exportCdxml(record.scene);
      downloadBlob(new Blob([cdxml], { type: 'chemical/x-cdxml;charset=utf-8' }), `${slug}.cdxml`);
      return `${slug}.cdxml`;
    }

    throw new Error(`Unsupported export format: ${format}`);
  }

  function exportBatchSdf(records) {
    const valid = (records || []).filter((r) => r && r.status === 'success' && r.scene);
    if (!valid.length) throw new Error('No successful structures available for batch SDF export.');
    const sdf = valid.map(buildSdfRecord).join('');
    downloadBlob(new Blob([sdf], { type: 'chemical/x-mdl-sdfile;charset=utf-8' }), `openchem-batch-${valid.length}-structures.sdf`);
    return `openchem-batch-${valid.length}-structures.sdf`;
  }

  N2S.Exporter = {
    buildCmlString,
    buildSdfRecord,
    exportSingle,
    exportBatchSdf,
  };
})(typeof window !== 'undefined' ? window : globalThis);
