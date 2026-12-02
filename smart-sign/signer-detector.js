(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const ROLE_PATTERNS = [
    { role: "Employee", re: /\bemployee\b/i },
    { role: "Employer", re: /\bemployer\b/i },
    { role: "Witness", re: /\bwitness(?:\s*\d+)?\b/i },
    { role: "Applicant", re: /\bapplicant\b/i },
    { role: "Landlord", re: /\b(?:landlord|lessor|owner)\b/i },
    { role: "Tenant", re: /\b(?:tenant|lessee|renter)\b/i },
    { role: "Vendor", re: /\b(?:vendor|supplier|contractor|freelancer|service\s+provider|consultant)\b/i },
    { role: "Client", re: /\b(?:client|customer)\b/i },
    { role: "First Party", re: /\b(?:first\s+party|party\s+of\s+the\s+first\s+part)\b/i },
    { role: "Second Party", re: /\b(?:second\s+party|party\s+of\s+the\s+second\s+part)\b/i },
    { role: "Party A", re: /\bparty\s*(?:a|1|one)\b/i },
    { role: "Party B", re: /\bparty\s*(?:b|2|two)\b/i },
    { role: "Disclosing Party", re: /\bdisclosing\s+party\b/i },
    { role: "Receiving Party", re: /\breceiving\s+party\b/i },
    { role: "Buyer", re: /\b(?:buyer|purchaser)\b/i },
    { role: "Seller", re: /\b(?:seller)\b/i },
    { role: "Company Representative", re: /\b(?:company\s+representative|authori[sz]ed\s+representative|authori[sz]ed\s+signatory|director|company|organization)\b/i },
  ];

  const NUMBERED_HEADER_RE = /^\d+\.\s+([A-Za-z][A-Za-z0-9\s&.,/-]{2,48}):?$/;
  const APPROVAL_HEADER_RE = /^(?:\d+\.\s*)?approved\s+as\s+to\s+([a-z\s]{2,24}):?$/i;

  function titleCase(str) {
    return str.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).trim();
  }

  function extractRoleFromText(text) {
    if (!text) return null;
    const appMatch = text.match(APPROVAL_HEADER_RE);
    if (appMatch) return `Approval (${titleCase(appMatch[1])})`;
    for (const p of ROLE_PATTERNS) if (p.re.test(text)) return p.role;
    return null;
  }

  NS.extractRoleFromText = extractRoleFromText;

  NS.detectSignersForPage = function detectSignersForPage(normalizedPage, docContext) {
    const anchors = [];
    const sigY = normalizedPage.signatureSectionY;

    for (const seg of normalizedPage.segments) {
      if (seg.wordCount > 10) continue;
      let role = extractRoleFromText(seg.cleanText);
      if (!role && sigY !== null && seg.y >= sigY - 0.02) {
        const m = seg.cleanText.match(NUMBERED_HEADER_RE);
        if (m && seg.cleanText === seg.cleanText.toUpperCase()) role = titleCase(m[1].trim().split(/\s+/).slice(0, 3).join(" "));
      }
      if (!role) continue;
      const isHeader = seg.wordCount <= 6 || seg.cleanText === seg.cleanText.toUpperCase() || /\b(for|by|behalf|signature|signatory|party|approved|witness|executed)\b/i.test(seg.cleanText);
      if (isHeader) anchors.push({ role, x: seg.x, y: seg.y, cx: seg.x + seg.width / 2, width: seg.width });
    }

    const leftAnchors = anchors.filter((a) => a.cx < 0.48);
    const rightAnchors = anchors.filter((a) => a.cx >= 0.48);
    return { anchors, isTwoColumn: leftAnchors.length > 0 && rightAnchors.length > 0, docParties: docContext?.detectedParties || [] };
  };

  NS.assignSignerToField = function assignSignerToField(field, signerContext) {
    const direct = extractRoleFromText(field.sourceText || "");
    if (direct) return { signer: direct, signerConfidence: 95, needsSignerAssignment: false };

    const { anchors, isTwoColumn } = signerContext;
    const fieldCx = field.x + field.width / 2;
    let best = null, bestDist = Infinity;

    for (const a of anchors) {
      if (isTwoColumn) {
        const sameSide = (fieldCx < 0.48 && a.cx < 0.48) || (fieldCx >= 0.48 && a.cx >= 0.48);
        if (!sameSide) continue;
      }
      const dy = field.y - a.y;
      if (dy < -0.025 || dy > 0.25) continue;
      const dist = Math.abs(dy) * 1.45 + Math.abs(fieldCx - a.cx) * 0.75;
      if (dist < bestDist) { bestDist = dist; best = a; }
    }

    if (best && bestDist <= 0.36) return { signer: best.role, signerConfidence: 84, needsSignerAssignment: false };
    return { signer: "Unassigned", signerConfidence: 0, needsSignerAssignment: true };
  };
})(typeof self !== "undefined" ? self : window);
