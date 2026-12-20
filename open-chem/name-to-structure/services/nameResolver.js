(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});

  function buildFinalRecord({
    query,
    detectedType,
    preferredName,
    iupacName,
    source,
    sourceUrl,
    pubchemCid,
    cas,
    inchi,
    inchikey,
    cml,
    parsed,
    validation,
    extraWarnings = [],
    externalServicesUsed = [],
  }) {
    const an = validation.analysis;
    const warnings = [...(extraWarnings || []), ...(validation.warnings || [])];
    return {
      status: 'success',
      query,
      detectedType,
      source,
      sourceUrl: sourceUrl || null,
      externalServicesUsed,
      preferredName: preferredName || iupacName || query,
      iupacName: iupacName || null,
      formulaPlain: an?.formula?.plain || null,
      formulaHtml: an?.formula?.html || null,
      mw: an?.mw || null,
      exactMass: an?.exactMass || null,
      canonicalSmiles: parsed.canonicalSmiles || null,
      isomericSmiles: parsed.isomericSmiles || null,
      inchi: inchi || null,
      inchikey: inchikey || null,
      cas: cas || null,
      pubchemCid: pubchemCid || null,
      cml: cml || null,
      molV2000: parsed.molV2000,
      scene: parsed.scene,
      oclMol: parsed.oclMol || null,
      parserUsed: parsed.parserUsed,
      stats: validation.stats,
      warnings,
      conformer3D: null, // Lazily populated when user requests 3D view
    };
  }

  /**
   * Hydrate a selected PubChem CID into a fully validated structure record.
   */
  async function resolvePubChemCid(cid, { query = '', detectedType = 'name', expectedCas = null } = {}) {
    const comp = await N2S.PubChemService.fetchCompoundByCid(cid, expectedCas);
    if (!comp) {
      return { status: 'error', code: 'service_unavailable', title: 'Service unavailable', message: 'Could not retrieve compound details from PubChem. Please try again.' };
    }

    const parsed = N2S.StructureParser.parseStructure({
      molfile: comp.sdf2d,
      smiles: comp.isomericSmiles || comp.canonicalSmiles,
      title: comp.title || query,
    });
    if (!parsed.ok) {
      return { status: 'error', code: 'invalid_structure', title: 'Invalid structure', message: parsed.error };
    }

    const validation = N2S.StructureValidator.validateScene(parsed.scene);
    if (!validation.valid) {
      return { status: 'error', code: 'invalid_structure', title: 'Invalid structure', message: validation.errors.join(' '), warnings: validation.warnings };
    }

    return buildFinalRecord({
      query: query || comp.title || `CID ${cid}`,
      detectedType,
      preferredName: comp.title || query,
      iupacName: comp.iupacName,
      source: 'PubChem',
      sourceUrl: comp.pubchemUrl,
      pubchemCid: comp.cid,
      cas: comp.cas,
      inchi: comp.inchi,
      inchikey: comp.inchikey,
      cml: null,
      parsed,
      validation,
      externalServicesUsed: ['PubChem'],
    });
  }

  /**
   * Main single-input resolver with explicit ambiguity handling & source attribution.
   * Options: { forceType: null | 'smiles' | 'name' | 'iupac', allowMultiCandidate: true }
   */
  async function resolve(rawInput, { forceType = null, allowMultiCandidate = true } = {}) {
    const det = N2S.InputDetection.detectInput(rawInput);
    if (det.type === 'empty') {
      return { status: 'error', code: 'empty', title: 'Enter a chemical name or identifier', message: 'Type an IUPAC name, common name, CAS number, SMILES, InChI, or InChIKey.' };
    }

    const effectiveType = forceType || det.type;

    // 1. Explicit Ambiguity Prompt (e.g., "CO", "NO", "CS")
    if (effectiveType === 'ambiguous') {
      return {
        status: 'ambiguous_input',
        query: det.normalized,
        detected: det,
        title: 'Ambiguous input',
        message: det.notes,
        alternatives: det.alternatives,
      };
    }

    // 2. Malformed InChI or CAS checksum failure or Malformed SMILES — never silently reinterpret!
    if (effectiveType === 'inchi' && !det.validFormat) {
      return { status: 'error', code: 'invalid_structure', title: 'Malformed InChI', message: 'The input starts with "InChI=" but does not match a valid InChI format. Check for missing slashes or spaces.', detected: det };
    }
    if (effectiveType === 'cas' && !det.validFormat) {
      return { status: 'error', code: 'invalid_structure', title: 'Invalid CAS Registry Number', message: `"${det.normalized}" failed the official CAS check-digit verification. Check the digits and try again.`, detected: det };
    }
    if (effectiveType === 'invalid_smiles') {
      return {
        status: 'error',
        code: 'invalid_structure',
        title: 'Invalid SMILES syntax',
        message: `"${det.normalized}" contains SMILES symbols but could not be parsed as a valid chemical structure.`,
        detected: det,
        allowRetryAsName: true,
      };
    }

    // 3. Direct Local SMILES Parsing (100% Local — no external API call required!)
    if (effectiveType === 'smiles') {
      const parsed = N2S.StructureParser.parseStructure({ smiles: det.normalized, title: 'SMILES Structure' });
      if (!parsed.ok) {
        return { status: 'error', code: 'invalid_structure', title: 'Invalid SMILES', message: parsed.error, detected: det };
      }
      const validation = N2S.StructureValidator.validateScene(parsed.scene);
      if (!validation.valid) {
        return { status: 'error', code: 'invalid_structure', title: 'Invalid structure', message: validation.errors.join(' '), warnings: validation.warnings, detected: det };
      }
      return buildFinalRecord({
        query: det.normalized,
        detectedType: 'SMILES',
        preferredName: 'Parsed SMILES Structure',
        iupacName: null,
        source: 'Local structure parser',
        sourceUrl: null,
        pubchemCid: null,
        cas: null,
        inchi: null,
        inchikey: null,
        cml: null,
        parsed,
        validation,
        externalServicesUsed: [],
      });
    }

    // 4. Direct Database Identifiers: InChI, InChIKey, CAS Registry Number, PubChem CID
    if (['inchi', 'inchikey', 'cas', 'cid'].includes(effectiveType)) {
      const lookupMode = effectiveType === 'cas' ? 'name' : effectiveType;
      const cidRes = await N2S.PubChemService.resolveCids(det.normalized, lookupMode);
      if (cidRes.serviceError) {
        return { status: 'error', code: 'service_unavailable', title: 'Service unavailable', message: 'The PubChem chemical resolution service is temporarily unavailable. Try again.', detected: det };
      }
      if (!cidRes.cids.length) {
        return {
          status: 'error',
          code: 'not_found',
          title: 'No structure found',
          message: `We couldn't find a verified PubChem record for ${det.label} "${det.normalized}". Check the identifier and try again.`,
          detected: det,
        };
      }
      if (cidRes.cids.length > 1 && allowMultiCandidate && effectiveType !== 'cid') {
        const candidates = await N2S.PubChemService.fetchProperties(cidRes.cids.slice(0, 6));
        if (candidates.length > 1) {
          return {
            status: 'multiple_matches',
            query: det.normalized,
            detected: det,
            expectedCas: effectiveType === 'cas' ? det.normalized : null,
            candidates,
          };
        }
      }
      return await resolvePubChemCid(cidRes.cids[0], {
        query: det.normalized,
        detectedType: det.label,
        expectedCas: effectiveType === 'cas' ? det.normalized : null,
      });
    }

    // 5. Systematic IUPAC Name — OPSIN primary parser + optional PubChem enrichment
    if (effectiveType === 'iupac') {
      const opsin = await N2S.OpsinService.parseIupacName(det.normalized);
      if (opsin.found) {
        const parsed = N2S.StructureParser.parseStructure({
          smiles: opsin.smiles,
          cml: opsin.cml,
          title: det.normalized,
        });
        if (!parsed.ok) {
          return { status: 'error', code: 'invalid_structure', title: 'Invalid structure', message: parsed.error, warnings: opsin.warnings, detected: det };
        }
        const validation = N2S.StructureValidator.validateScene(parsed.scene);
        if (!validation.valid) {
          return { status: 'error', code: 'invalid_structure', title: 'Invalid structure', message: validation.errors.join(' '), warnings: [...opsin.warnings, ...validation.warnings], detected: det };
        }

        // Cross-reference PubChem CID via OPSIN's exact InChIKey when available (non-blocking if unavailable)
        let pubchemCid = null;
        let pubchemUrl = null;
        let preferredTitle = det.normalized;
        let cas = null;
        const usedSvcs = ['OPSIN'];
        if (opsin.inchikey) {
          const pcLookup = await N2S.PubChemService.resolveCids(opsin.inchikey, 'inchikey');
          if (pcLookup.cids?.length) {
            pubchemCid = pcLookup.cids[0];
            pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/compound/${pubchemCid}`;
            usedSvcs.push('PubChem');
            const props = (await N2S.PubChemService.fetchProperties([pubchemCid]))[0];
            if (props?.title) preferredTitle = props.title;
            cas = await N2S.PubChemService.fetchVerifiedCas(pubchemCid);
          }
        }

        return buildFinalRecord({
          query: det.normalized,
          detectedType: 'IUPAC Name',
          preferredName: preferredTitle,
          iupacName: opsin.iupacName,
          source: 'OPSIN',
          sourceUrl: pubchemUrl || opsin.sourceUrl,
          pubchemCid,
          cas,
          inchi: opsin.stdinchi || opsin.inchi,
          inchikey: opsin.inchikey,
          cml: opsin.cml,
          parsed,
          validation,
          extraWarnings: opsin.warnings,
          externalServicesUsed: usedSvcs,
        });
      }

      // If OPSIN could not interpret, try PubChem as complementary resolver
      const pcFallback = await N2S.PubChemService.resolveCids(det.normalized, 'name');
      if (pcFallback.cids?.length) {
        if (pcFallback.cids.length > 1 && allowMultiCandidate) {
          const candidates = await N2S.PubChemService.fetchProperties(pcFallback.cids.slice(0, 6));
          if (candidates.length > 1) {
            return { status: 'multiple_matches', query: det.normalized, detected: det, candidates };
          }
        }
        return await resolvePubChemCid(pcFallback.cids[0], { query: det.normalized, detectedType: 'IUPAC / Chemical Name' });
      }

      if (opsin.serviceError && pcFallback.serviceError) {
        return { status: 'error', code: 'service_unavailable', title: 'Service unavailable', message: 'OPSIN and PubChem chemical resolution services are temporarily unavailable. Try again.', detected: det };
      }
      return {
        status: 'error',
        code: 'unsupported_nomenclature',
        title: 'Unsupported nomenclature',
        message: opsin.error || 'This name could not be interpreted by the OPSIN nomenclature parser or found in PubChem.',
        warnings: opsin.warnings,
        detected: det,
      };
    }

    // 6. Common Chemical Name / Synonym — PubChem primary, OPSIN secondary
    const pcRes = await N2S.PubChemService.resolveCids(det.normalized, 'name');
    if (pcRes.cids?.length) {
      if (pcRes.cids.length > 1 && allowMultiCandidate) {
        const candidates = await N2S.PubChemService.fetchProperties(pcRes.cids.slice(0, 6));
        // Only prompt ambiguity if candidates genuinely represent distinct compounds (different titles/formulas)
        if (candidates.length > 1) {
          return {
            status: 'multiple_matches',
            query: det.normalized,
            detected: det,
            candidates,
          };
        }
      }
      return await resolvePubChemCid(pcRes.cids[0], { query: det.normalized, detectedType: 'Common Name / Synonym' });
    }

    // Fallback to OPSIN in case a systematic name wasn't matched in PubChem
    const opsinFallback = await N2S.OpsinService.parseIupacName(det.normalized);
    if (opsinFallback.found) {
      const parsed = N2S.StructureParser.parseStructure({ smiles: opsinFallback.smiles, cml: opsinFallback.cml, title: det.normalized });
      if (parsed.ok) {
        const validation = N2S.StructureValidator.validateScene(parsed.scene);
        if (validation.valid) {
          return buildFinalRecord({
            query: det.normalized,
            detectedType: 'IUPAC Name',
            preferredName: det.normalized,
            iupacName: opsinFallback.iupacName,
            source: 'OPSIN',
            sourceUrl: opsinFallback.sourceUrl,
            pubchemCid: null,
            cas: null,
            inchi: opsinFallback.stdinchi || opsinFallback.inchi,
            inchikey: opsinFallback.inchikey,
            cml: opsinFallback.cml,
            parsed,
            validation,
            extraWarnings: opsinFallback.warnings,
            externalServicesUsed: ['OPSIN'],
          });
        }
      }
    }

    if (pcRes.serviceError && opsinFallback.serviceError) {
      return { status: 'error', code: 'service_unavailable', title: 'Service unavailable', message: 'The chemical resolution service is temporarily unavailable. Try again.', detected: det };
    }

    return {
      status: 'error',
      code: 'not_found',
      title: 'No structure found',
      message: `We couldn't identify "${det.normalized}". Check the spelling or try a CAS number, SMILES, or IUPAC name.`,
      detected: det,
    };
  }

  /**
   * Batch conversion: resolves one chemical name/identifier per line sequentially
   * (gentle pacing to respect EBI/NCBI rate limits; single errors never abort the batch).
   */
  async function resolveBatch(lines, onRowUpdate) {
    const cleanLines = (lines || []).map((l) => String(l || '').trim()).filter(Boolean).slice(0, 25);
    const results = [];
    for (let i = 0; i < cleanLines.length; i++) {
      const q = cleanLines[i];
      try {
        const res = await resolve(q, { allowMultiCandidate: false });
        results.push({ index: i, query: q, result: res });
      } catch (err) {
        results.push({ index: i, query: q, result: { status: 'error', title: 'Error', message: err.message || 'Conversion failed.' } });
      }
      if (typeof onRowUpdate === 'function') onRowUpdate(i, results[results.length - 1], cleanLines.length);
      if (i < cleanLines.length - 1) await new Promise((r) => setTimeout(r, 220));
    }
    return results;
  }

  N2S.NameResolver = {
    resolve,
    resolvePubChemCid,
    resolveBatch,
  };
})(typeof window !== 'undefined' ? window : globalThis);
