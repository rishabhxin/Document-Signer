(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const DOC_TYPE_RULES = [
    { type: "employment_contract", label: "Employment Contract", patterns: [/\bemployment\s+agreement\b/i, /\boffer\s+of\s+employment\b/i, /\bappointment\s+letter\b/i, /\bprobation\s+period\b/i, /\bcompensation\b/i, /\bemployee\b/i, /\bemployer\b/i], defaultParties: ["Employer", "Employee"] },
    { type: "nda", label: "Non-Disclosure Agreement (NDA)", patterns: [/\bnon-?disclosure\b/i, /\bconfidentiality\s+agreement\b/i, /\bdisclosing\s+party\b/i, /\breceiving\s+party\b/i, /\bproprietary\s+information\b/i], defaultParties: ["Disclosing Party", "Receiving Party"] },
    { type: "lease_agreement", label: "Lease / Rental Agreement", patterns: [/\blease\s+agreement\b/i, /\brental\s+agreement\b/i, /\blandlord\b/i, /\btenant\b/i, /\blessor\b/i, /\blessee\b/i, /\bsecurity\s+deposit\b/i], defaultParties: ["Landlord", "Tenant"] },
    { type: "invoice_purchase", label: "Invoice / Purchase Agreement", patterns: [/\bpurchase\s+order\b/i, /\bpurchase\s+agreement\b/i, /\btax\s+invoice\b/i, /\bproforma\s+invoice\b/i, /\bsales\s+agreement\b/i, /\bbuyer\b/i, /\bseller\b/i, /\bvendor\b/i], defaultParties: ["Buyer", "Seller"] },
    { type: "consent_form", label: "Consent / Authorization Form", patterns: [/\bconsent\s+form\b/i, /\binformed\s+consent\b/i, /\bi\s+hereby\s+(?:consent|authorize|agree|confirm)\b/i, /\bwaiver\s+and\s+release\b/i, /\bapplicant\b/i, /\bpatient\b/i], defaultParties: ["Applicant"] },
    { type: "hr_document", label: "HR Document", patterns: [/\bappraisal\b/i, /\brelieving\s+letter\b/i, /\bexperience\s+letter\b/i, /\bwarning\s+letter\b/i, /\bhr\s+policy\b/i, /\bexit\s+clearance\b/i, /\bhuman\s+resources\b/i], defaultParties: ["Employer", "Employee"] },
    { type: "business_agreement", label: "Legal / Business Agreement", patterns: [/\bmaster\s+services\s+agreement\b/i, /\bservice\s+agreement\b/i, /\bpartnership\s+deed\b/i, /\bmemorandum\s+of\s+understanding\b/i, /\bin\s+witness\s+whereof\b/i, /\bparty\s+of\s+the\s+first\s+part\b/i, /\bfirst\s+party\b/i, /\bsecond\s+party\b/i], defaultParties: ["First Party", "Second Party"] },
  ];

  const EXECUTION_CUE_RE =
    /\b(in\s+witness\s+whereof|accepted\s+and\s+agreed|agreed\s+and\s+accepted|agreed\s+to\s+and\s+accepted|executed\s+by|duly\s+executed|signed\s+and\s+delivered|on\s+behalf\s+of|for\s+and\s+on\s+behalf\s+of|signed\s+by\s+the\s+parties|authorized\s+signator(?:y|ies)|authorised\s+signator(?:y|ies)|signature\s+of\s+the\s+authori[sz]ed|acknowledg(?:e)?ment\s+and\s+acceptance|execution\s+block|signatories|witnesseth|party\s+a|party\s+b|first\s+party|second\s+party|unterschrift|firma|signature\s+du)\b|हस्ताक्षर/i;

  const PARTY_DEF_PATTERNS = [
    { role: "Employer", re: /\bemployer\b/i },
    { role: "Employee", re: /\bemployee\b/i },
    { role: "Client", re: /\b(?:client|customer)\b/i },
    { role: "Vendor", re: /\b(?:vendor|supplier|contractor|service\s+provider|consultant)\b/i },
    { role: "Landlord", re: /\b(?:landlord|lessor)\b/i },
    { role: "Tenant", re: /\b(?:tenant|lessee)\b/i },
    { role: "Buyer", re: /\b(?:buyer|purchaser)\b/i },
    { role: "Seller", re: /\b(?:seller)\b/i },
    { role: "First Party", re: /\b(?:first\s+party|party\s+of\s+the\s+first\s+part)\b/i },
    { role: "Second Party", re: /\b(?:second\s+party|party\s+of\s+the\s+second\s+part)\b/i },
    { role: "Party A", re: /\bparty\s*a\b/i },
    { role: "Party B", re: /\bparty\s*b\b/i },
    { role: "Disclosing Party", re: /\bdisclosing\s+party\b/i },
    { role: "Receiving Party", re: /\breceiving\s+party\b/i },
    { role: "Witness", re: /\bwitness\b/i },
    { role: "Applicant", re: /\bapplicant\b/i },
    { role: "Company Representative", re: /\b(?:authori[sz]ed\s+representative|company\s+representative|director)\b/i },
  ];

  function detectExecutionZonesOnPage(np) {
    const zones = [];
    for (const seg of np.segments) {
      if (EXECUTION_CUE_RE.test(seg.cleanText)) {
        const startY = Math.max(0, seg.y - 0.02);
        const endY = Math.min(1, seg.y + 0.36);
        const existing = zones.find((z) => startY <= z.endY + 0.03 && endY >= z.startY - 0.03);
        if (existing) {
          existing.startY = Math.min(existing.startY, startY);
          existing.endY = Math.max(existing.endY, endY);
          existing.cues.push(seg.cleanText);
        } else {
          zones.push({ startY, endY, cues: [seg.cleanText] });
        }
      }
    }
    for (const tbl of np.tables || []) {
      const tblText = tbl.segments.map((s) => s.cleanText).join(" ");
      if (/\b(signature|sign\s+here|signed\s+by|initials?|witness|authori[sz]ed|date|name|party|designation)\b/i.test(tblText)) {
        zones.push({ startY: Math.max(0, tbl.y - 0.02), endY: Math.min(1, tbl.y + tbl.height + 0.03), cues: ["Signature Table"] });
      }
    }
    return zones;
  }

  NS.analyzeDocumentContext = function analyzeDocumentContext(normalizedPages) {
    const fullTextParts = [];
    const partyCounts = new Map();

    for (const np of normalizedPages) {
      for (const seg of np.segments) {
        if (seg.cleanText) fullTextParts.push(seg.cleanText);
      }
    }
    const fullText = fullTextParts.join(" ");

    let bestDoc = { type: "general", label: "General Document", score: 0, defaultParties: [] };
    for (const rule of DOC_TYPE_RULES) {
      let score = 0;
      for (const pat of rule.patterns) if (pat.test(fullText)) score += 1;
      if (score > bestDoc.score) bestDoc = { type: rule.type, label: rule.label, score, defaultParties: rule.defaultParties };
    }

    for (const pd of PARTY_DEF_PATTERNS) {
      const m = fullText.match(new RegExp(pd.re.source, "gi"));
      if (m && m.length > 0) partyCounts.set(pd.role, m.length);
    }

    const detectedParties = Array.from(partyCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([role]) => role);

    const executionPages = [];
    for (const np of normalizedPages) {
      const zones = detectExecutionZonesOnPage(np);
      np.executionZones = zones;
      if (zones.length > 0) executionPages.push(np.pageIndex);
    }

    return {
      docType: bestDoc.type,
      docTypeLabel: bestDoc.label,
      totalPages: normalizedPages.length,
      detectedParties: detectedParties.length ? detectedParties : bestDoc.defaultParties,
      executionPages,
      hasExecutionLanguage: EXECUTION_CUE_RE.test(fullText),
    };
  };

  NS.isInExecutionZone = function isInExecutionZone(y, normalizedPage) {
    const zones = normalizedPage.executionZones || [];
    if (zones.some((z) => y >= z.startY && y <= z.endY)) return true;
    return normalizedPage.signatureSectionY !== null && y >= normalizedPage.signatureSectionY - 0.03;
  };
})(typeof self !== "undefined" ? self : window);
