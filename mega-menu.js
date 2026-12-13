(() => {
  'use strict';

  /* =========================================================================
     1. CATEGORY GRADIENT PALETTES (Visual Wayfinding)
     ========================================================================= */
  const PALETTES = {
    flagship: {
      accent: '#7C3AED',
      grad: ['#056cb8', '#7c3aed', '#ec4899'],
      tint: 'linear-gradient(135deg, rgba(5,108,184,0.11), rgba(124,58,237,0.11), rgba(236,72,153,0.10))',
      iconBorder: 'rgba(124, 58, 237, 0.22)',
      borderHover: 'rgba(124, 58, 237, 0.44)',
      glow: 'rgba(124, 58, 237, 0.38)',
      glowHover: 'rgba(236, 72, 153, 0.52)',
      shadow: 'rgba(124, 58, 237, 0.26)',
      dot: '#7C3AED',
    },
    esign: {
      accent: '#056CB8',
      grad: ['#056cb8', '#06b6d4'],
      tint: 'linear-gradient(135deg, rgba(5,108,184,0.11), rgba(6,182,212,0.12))',
      iconBorder: 'rgba(5, 108, 184, 0.2)',
      borderHover: 'rgba(5, 108, 184, 0.42)',
      glow: 'rgba(5, 108, 184, 0.38)',
      glowHover: 'rgba(6, 182, 212, 0.54)',
      shadow: 'rgba(5, 108, 184, 0.25)',
      dot: '#056CB8',
    },
    pdf: {
      accent: '#E42527',
      grad: ['#e42527', '#f97316'],
      tint: 'linear-gradient(135deg, rgba(228,37,39,0.11), rgba(249,115,22,0.12))',
      iconBorder: 'rgba(228, 37, 39, 0.2)',
      borderHover: 'rgba(228, 37, 39, 0.4)',
      glow: 'rgba(228, 37, 39, 0.36)',
      glowHover: 'rgba(249, 115, 22, 0.52)',
      shadow: 'rgba(228, 37, 39, 0.24)',
      dot: '#E42527',
    },
    orbit: {
      accent: '#089949',
      grad: ['#089949', '#14b8a6'],
      tint: 'linear-gradient(135deg, rgba(8,153,73,0.11), rgba(20,184,166,0.12))',
      iconBorder: 'rgba(8, 153, 73, 0.2)',
      borderHover: 'rgba(8, 153, 73, 0.4)',
      glow: 'rgba(8, 153, 73, 0.36)',
      glowHover: 'rgba(20, 184, 166, 0.52)',
      shadow: 'rgba(8, 153, 73, 0.24)',
      dot: '#089949',
    },
    business: {
      accent: '#F59E0B',
      grad: ['#f59e0b', '#ef4444'],
      tint: 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(239,68,68,0.11))',
      iconBorder: 'rgba(245, 158, 11, 0.22)',
      borderHover: 'rgba(245, 158, 11, 0.42)',
      glow: 'rgba(245, 158, 11, 0.36)',
      glowHover: 'rgba(239, 68, 68, 0.5)',
      shadow: 'rgba(245, 158, 11, 0.24)',
      dot: '#F59E0B',
    },
    seo: {
      accent: '#7C3AED',
      grad: ['#7c3aed', '#6366f1'],
      tint: 'linear-gradient(135deg, rgba(124,58,237,0.11), rgba(99,102,241,0.12))',
      iconBorder: 'rgba(124, 58, 237, 0.2)',
      borderHover: 'rgba(124, 58, 237, 0.42)',
      glow: 'rgba(124, 58, 237, 0.36)',
      glowHover: 'rgba(99, 102, 241, 0.52)',
      shadow: 'rgba(124, 58, 237, 0.24)',
      dot: '#7C3AED',
    },
    dev: {
      accent: '#0EA5E9',
      grad: ['#0ea5e9', '#3b82f6'],
      tint: 'linear-gradient(135deg, rgba(14,165,233,0.11), rgba(59,130,246,0.12))',
      iconBorder: 'rgba(14, 165, 233, 0.2)',
      borderHover: 'rgba(14, 165, 233, 0.42)',
      glow: 'rgba(14, 165, 233, 0.36)',
      glowHover: 'rgba(59, 130, 246, 0.52)',
      shadow: 'rgba(14, 165, 233, 0.24)',
      dot: '#0EA5E9',
    },
  };

  /* =========================================================================
     2. MULTI-COLOR INLINE SVG ICON SYSTEM (46x46 Vibrant Gradient Vectors)
     ========================================================================= */
  let gradSeq = 1;

  function buildGradientDef(id, paletteKey) {
    const stops = (PALETTES[paletteKey] || PALETTES.esign).grad;
    if (stops.length === 3) {
      return `<linearGradient id="${id}" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse"><stop stop-color="${stops[0]}"/><stop offset="0.52" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/></linearGradient>`;
    }
    return `<linearGradient id="${id}" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse"><stop stop-color="${stops[0]}"/><stop offset="1" stop-color="${stops[1]}"/></linearGradient>`;
  }

  function makeIcon(shape, paletteKey) {
    const gid = `osmmg${gradSeq++}`;
    const def = `<defs>${buildGradientDef(gid, paletteKey)}</defs>`;
    const u = `url(#${gid})`;

    const bodies = {
      pen: `<path d="M10 38L16.5 18.5L31.5 10.5L37.5 16.5L29.5 31.5L10 38Z" fill="${u}" fill-opacity="0.18" stroke="${u}" stroke-width="2.5" stroke-linejoin="round"/><path d="M10 38L23 25" stroke="${u}" stroke-width="2.5" stroke-linecap="round"/><circle cx="25" cy="23" r="3" fill="${u}"/>`,
      signature: `<path d="M8 30C12.5 19.5 16.8 15 19.2 18C21.6 21 17 30 21.5 30C26 30 28 21.5 31.5 22.4C34.5 23.2 35.8 28 40 26.2" stroke="${u}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 36.5H40" stroke="${u}" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/><circle cx="38" cy="14" r="3.8" fill="${u}" fill-opacity="0.25" stroke="${u}" stroke-width="2.2"/>`,
      spark: `<rect x="9" y="8" width="26" height="32" rx="6" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M15 18H26M15 24H22M15 30H20" stroke="${u}" stroke-width="2.3" stroke-linecap="round"/><path d="M34 13L36 18.5L41.5 20.5L36 22.5L34 28L32 22.5L26.5 20.5L32 18.5L34 13Z" fill="${u}"/>`,
      doc: `<path d="M12 7H29L37 15V39C37 40.6 35.6 42 34 42H12C10.4 42 9 40.6 9 39V10C9 8.4 10.4 7 12 7Z" fill="${u}" fill-opacity="0.16" stroke="${u}" stroke-width="2.5" stroke-linejoin="round"/><path d="M28 7V16H37M15 23H31M15 29H29M15 35H23" stroke="${u}" stroke-width="2.4" stroke-linecap="round"/>`,
      orbit: `<circle cx="24" cy="24" r="7" fill="${u}" fill-opacity="0.22" stroke="${u}" stroke-width="2.5"/><ellipse cx="24" cy="24" rx="17" ry="8.5" transform="rotate(-24 24 24)" stroke="${u}" stroke-width="2.4"/><circle cx="36.5" cy="16.5" r="3.4" fill="${u}"/>`,
      collab: `<rect x="8" y="9" width="13" height="13" rx="4" fill="${u}" fill-opacity="0.22" stroke="${u}" stroke-width="2.4"/><rect x="27" y="9" width="13" height="13" rx="4" fill="${u}" fill-opacity="0.12" stroke="${u}" stroke-width="2.4"/><rect x="8" y="27" width="13" height="13" rx="4" fill="${u}" fill-opacity="0.12" stroke="${u}" stroke-width="2.4"/><rect x="27" y="27" width="13" height="13" rx="4" fill="${u}" fill-opacity="0.24" stroke="${u}" stroke-width="2.4"/>`,
      compare: `<rect x="7" y="9" width="14" height="30" rx="4" fill="${u}" fill-opacity="0.18" stroke="${u}" stroke-width="2.4"/><rect x="27" y="9" width="14" height="30" rx="4" fill="${u}" fill-opacity="0.12" stroke="${u}" stroke-width="2.4"/><path d="M11 18H17M11 24H17M31 18H37M31 24H37" stroke="${u}" stroke-width="2.2" stroke-linecap="round"/>`,
      edit: `<rect x="8" y="9" width="26" height="32" rx="5.5" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4"/><path d="M14 18H26M14 24H22" stroke="${u}" stroke-width="2.4" stroke-linecap="round"/><path d="M26 35L38 23L41 26L29 38L24 39.5L26 35Z" fill="#FFFFFF" stroke="${u}" stroke-width="2.3" stroke-linejoin="round"/>`,
      merge: `<path d="M24 9L40 17L24 25L8 17L24 9Z" fill="${u}" fill-opacity="0.2" stroke="${u}" stroke-width="2.4" stroke-linejoin="round"/><path d="M8 24.5L24 32.5L40 24.5M8 31.5L24 39.5L40 31.5" stroke="${u}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
      compress: `<rect x="14" y="14" width="20" height="20" rx="5" fill="${u}" fill-opacity="0.18" stroke="${u}" stroke-width="2.4"/><path d="M7 7L16 16M16 10V16H10M41 7L32 16M32 10V16H38M7 41L16 32M10 32H16V38M41 41L32 32M38 32H32V38" stroke="${u}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
      split: `<rect x="7" y="11" width="13" height="26" rx="4" fill="${u}" fill-opacity="0.18" stroke="${u}" stroke-width="2.4"/><rect x="28" y="11" width="13" height="26" rx="4" fill="${u}" fill-opacity="0.18" stroke="${u}" stroke-width="2.4"/><path d="M24 7V41" stroke="${u}" stroke-width="2.3" stroke-dasharray="4 4" stroke-linecap="round"/>`,
      image: `<rect x="8" y="10" width="32" height="28" rx="6" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4"/><circle cx="17.5" cy="19" r="3" fill="${u}"/><path d="M11 33L20.5 23.5L27.5 30L32 25.5L38 33" stroke="${u}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
      watermark: `<rect x="9" y="8" width="30" height="32" rx="6" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M24 15C24 15 17 22.5 17 27C17 30.8 20.1 33.8 24 33.8C27.9 33.8 31 30.8 31 27C31 22.5 24 15 24 15Z" fill="${u}" fill-opacity="0.28" stroke="${u}" stroke-width="2.3"/>`,
      hash: `<rect x="8" y="8" width="32" height="32" rx="7" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M19 15L16 33M32 15L29 33M14 21H34M13 28H33" stroke="${u}" stroke-width="2.4" stroke-linecap="round"/>`,
      calc: `<rect x="10" y="7" width="28" height="34" rx="6" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4"/><rect x="15" y="12" width="18" height="6" rx="2.5" fill="${u}" fill-opacity="0.28"/><circle cx="17" cy="25" r="2.2" fill="${u}"/><circle cx="24" cy="25" r="2.2" fill="${u}"/><circle cx="31" cy="25" r="2.2" fill="${u}"/><circle cx="17" cy="32" r="2.2" fill="${u}"/><circle cx="24" cy="32" r="2.2" fill="${u}"/><circle cx="31" cy="32" r="2.2" fill="${u}"/>`,
      users: `<circle cx="19" cy="17" r="6" fill="${u}" fill-opacity="0.2" stroke="${u}" stroke-width="2.4"/><path d="M9 36C9 30.5 13.5 27 19 27C24.5 27 29 30.5 29 36" stroke="${u}" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="18.5" r="4.5" stroke="${u}" stroke-width="2.2"/><path d="M32 27.5C36 27.5 39 30 39 34.5" stroke="${u}" stroke-width="2.3" stroke-linecap="round"/>`,
      calendar: `<rect x="8" y="11" width="32" height="28" rx="6" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4"/><path d="M8 19H40M16 7V13M32 7V13" stroke="${u}" stroke-width="2.4" stroke-linecap="round"/><rect x="14" y="24" width="7" height="6" rx="2" fill="${u}"/><path d="M25 27H34M25 32H31" stroke="${u}" stroke-width="2.3" stroke-linecap="round"/>`,
      badge: `<rect x="9" y="10" width="30" height="28" rx="6" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4"/><circle cx="18" cy="22" r="4" fill="${u}" fill-opacity="0.26" stroke="${u}" stroke-width="2.2"/><path d="M26 20H34M26 26H32M13 31H23" stroke="${u}" stroke-width="2.3" stroke-linecap="round"/>`,
      invoice: `<path d="M11 7H37V40L32 37L27.5 40L24 37L20.5 40L16 37L11 40V7Z" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.4" stroke-linejoin="round"/><path d="M17 16H31M17 22H27M17 28H23" stroke="${u}" stroke-width="2.4" stroke-linecap="round"/>`,
      starQr: `<rect x="8" y="8" width="13" height="13" rx="3" fill="${u}" fill-opacity="0.2" stroke="${u}" stroke-width="2.4"/><rect x="27" y="8" width="13" height="13" rx="3" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><rect x="8" y="27" width="13" height="13" rx="3" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M28 28H33V33H28ZM35 35H40V40H35ZM28 36H32" fill="${u}"/>`,
      globe: `<circle cx="24" cy="24" r="15" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M9.5 24H38.5M24 9C28.5 13.2 31 18.4 31 24C31 29.6 28.5 34.8 24 39C19.5 34.8 17 29.6 17 24C17 18.4 19.5 13.2 24 9Z" stroke="${u}" stroke-width="2.2"/>`,
      tag: `<path d="M8 23V11C8 9.3 9.3 8 11 8H23L39 24L25 38L8 23Z" fill="${u}" fill-opacity="0.16" stroke="${u}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.6" fill="${u}"/>`,
      code: `<rect x="7" y="10" width="34" height="28" rx="6" fill="${u}" fill-opacity="0.14" stroke="${u}" stroke-width="2.4"/><path d="M18 19L13 24L18 29M30 19L35 24L30 29M26 17L22 31" stroke="${u}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
      shield: `<path d="M24 6L38 11.5V23.5C38 32.5 31.8 39.2 24 42C16.2 39.2 10 32.5 10 23.5V11.5L24 6Z" fill="${u}" fill-opacity="0.16" stroke="${u}" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 24L22.2 28.2L30.5 19.5" stroke="${u}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
      link: `<rect x="7" y="17" width="18" height="14" rx="7" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.5"/><rect x="23" y="17" width="18" height="14" rx="7" fill="${u}" fill-opacity="0.15" stroke="${u}" stroke-width="2.5"/><path d="M19 24H29" stroke="${u}" stroke-width="2.6" stroke-linecap="round"/>`,
    };

    return `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">${def}${bodies[shape] || bodies.doc}</svg>`;
  }

  /* =========================================================================
     3. EXACT OPEN SIGN PRODUCT & ROUTE REGISTRY (Root-Relative URLs)
     ========================================================================= */
  const CATEGORIES = [
    { id: 'flagship', label: 'Recent & Flagship', palette: 'flagship' },
    { id: 'esign', label: 'E-Signature', palette: 'esign' },
    { id: 'pdf', label: 'PDF & Document', palette: 'pdf' },
    { id: 'orbit', label: 'Orbit (HR & Payroll)', palette: 'orbit' },
    { id: 'business', label: 'Business', palette: 'business' },
    { id: 'seo', label: 'SEO & Marketing', palette: 'seo' },
    { id: 'dev', label: 'Developer & Utility', palette: 'dev' },
  ];

  const REGISTRY = {
    flagship: [
      { id: 'open-sign', title: 'Open Sign', desc: 'Sign PDFs locally with zero uploads.', href: '/', icon: 'pen', palette: 'esign' },
      { id: 'open-docs', title: 'OpenDocs', desc: 'Minimal browser-first collaborative document editor.', href: '/open-docs', icon: 'doc', palette: 'flagship' },
      { id: 'orbit-hr', title: 'Orbit HR', desc: 'HR workspace with 77+ instant generators.', href: '/orbit', icon: 'orbit', palette: 'orbit' },
      { id: 'ordinary', title: 'Ordinary', desc: 'Private real-time team collaboration rooms.', href: '/ordinary', newTab: true, icon: 'collab', palette: 'flagship' },
      { id: 'e-signature', title: 'E-Signature', desc: 'Complete browser-based e-signature workflows.', href: '/e-sign', icon: 'signature', palette: 'esign' },
      { id: 'compare-pdf', title: 'Compare PDF', desc: 'Spot visual and text PDF diffs.', href: '/compare-pdfs/', icon: 'compare', palette: 'pdf' },
    ],
    esign: [
      { id: 'esign-overview', title: 'E-Signature Overview', desc: 'Explore complete browser-based signing workflows.', href: '/e-sign', icon: 'signature', palette: 'esign' },
      { id: 'sign-pdf-online', title: 'Sign PDF Online', desc: 'Sign PDFs locally with zero uploads.', href: '/', icon: 'pen', palette: 'esign' },
      { id: 'smart-sign', title: 'Smart Sign', desc: 'Auto-detect signature fields inside your browser.', href: '/#features', icon: 'spark', palette: 'esign' },
      { id: 'sig-generator', title: 'Signature Generator', desc: 'Draw, type, or export PNG signatures.', href: '/signature-generator.html', icon: 'signature', palette: 'esign' },
    ],
    pdf: [
      { id: 'pdf-editor', title: 'PDF Editor', desc: 'Edit text, forms, and annotations locally.', href: '/tools/pdf-editor/', icon: 'edit', palette: 'pdf' },
      { id: 'pdf-merger', title: 'PDF Merger', desc: 'Merge multiple PDFs locally in seconds.', href: '/tools/pdf-merger/', icon: 'merge', palette: 'pdf' },
      { id: 'pdf-compressor', title: 'PDF Compressor', desc: 'Shrink PDF size while preserving clarity.', href: '/tools/pdf-compressor/', icon: 'compress', palette: 'pdf' },
      { id: 'pdf-splitter', title: 'PDF Splitter', desc: 'Extract single pages or custom ranges.', href: '/tools/pdf-splitter/', icon: 'split', palette: 'pdf' },
      { id: 'pdf-to-jpg', title: 'PDF to JPG', desc: 'Export PDF pages as crisp images.', href: '/tools/pdf-to-jpg/', icon: 'image', palette: 'pdf' },
      { id: 'jpg-to-pdf', title: 'JPG to PDF', desc: 'Bundle images into clean PDF sheets.', href: '/tools/jpg-to-pdf', icon: 'doc', palette: 'pdf' },
      { id: 'compare-pdf', title: 'Compare PDF', desc: 'Spot visual and text PDF diffs.', href: '/compare-pdfs/', icon: 'compare', palette: 'pdf' },
      { id: 'pdf-watermark', title: 'PDF Watermark', desc: 'Stamp text or logo watermarks cleanly.', soon: true, icon: 'watermark', palette: 'pdf' },
      { id: 'page-numbers', title: 'Page Numbers', desc: 'Add formatted page numbers to PDFs.', soon: true, icon: 'hash', palette: 'pdf' },
      { id: 'metadata-editor', title: 'Metadata Editor', desc: 'Inspect and edit PDF document properties.', soon: true, icon: 'tag', palette: 'pdf' },
    ],
    orbit: [
      { id: 'hr-dashboard', title: 'HR Dashboard', desc: 'Manage employees, leave, and attendance locally.', href: '/orbit/index.html?workspace=1', icon: 'orbit', palette: 'orbit' },
      { id: 'payslip-gen', title: 'Payslip Generator', desc: 'Generate monthly Indian salary slips instantly.', href: '/orbit/index.html?gen=payslip-generator', icon: 'calc', palette: 'orbit' },
      { id: 'bulk-payslip', title: 'Bulk Payslip', desc: 'Batch generate team payslips from CSV.', href: '/orbit/index.html?gen=bulk-payslip', icon: 'merge', palette: 'orbit' },
      { id: 'ctc-calc', title: 'CTC Calculator', desc: 'Compute in-hand salary from annual CTC.', href: '/orbit/index.html?gen=ctc-calculator', icon: 'calc', palette: 'orbit' },
      { id: 'gratuity-fnf', title: 'Gratuity & F&F', desc: 'Calculate statutory gratuity and final settlement.', href: '/orbit/index.html?gen=gratuity-calculator', icon: 'calc', palette: 'orbit' },
      { id: 'offer-letter', title: 'Offer Letter', desc: 'Draft formal candidate job offer letters.', href: '/orbit/index.html?gen=offer-letter', icon: 'doc', palette: 'orbit' },
      { id: 'appointment-letter', title: 'Appointment Letter', desc: 'Create structured employee appointment contracts.', href: '/orbit/index.html?gen=appointment-letter', icon: 'doc', palette: 'orbit' },
      { id: 'experience-letter', title: 'Experience Letter', desc: 'Generate verified employee experience certificates.', href: '/orbit/index.html?gen=experience-letter', icon: 'doc', palette: 'orbit' },
      { id: 'attendance-sheet', title: 'Attendance Sheet', desc: 'Build printable monthly staff attendance trackers.', href: '/tools/attendance-sheet-generator/', icon: 'calendar', palette: 'orbit' },
      { id: 'kpi-kra', title: 'KPI & KRA Calc', desc: 'Calculate weighted employee appraisal scores.', href: '/tools/kpi-kra-calculator/', icon: 'calc', palette: 'orbit' },
      { id: 'job-desc', title: 'Job Description', desc: 'Write clear hiring role descriptions fast.', href: '/orbit/index.html?gen=jd-generator', icon: 'users', palette: 'orbit' },
      { id: 'emp-id', title: 'Employee ID & Forms', desc: 'Create staff ID cards and forms.', href: '/orbit/index.html?gen=emp-id-card', icon: 'badge', palette: 'orbit' },
    ],
    business: [
      { id: 'invoice-gen', title: 'Invoice Generator', desc: 'Create GST-ready branded invoices as PDF.', href: '/invoice-generator.html', icon: 'invoice', palette: 'business' },
      { id: 'quotation-gen', title: 'Quotation Generator', desc: 'Prepare client price quotes and estimates.', href: '/tools/quotation-generator/', icon: 'doc', palette: 'business' },
      { id: 'google-review-qr', title: 'Google Review QR', desc: 'Generate Google Business review QR posters.', href: '/tools/google-business-profile-qr-code-generator/', icon: 'starQr', palette: 'business' },
    ],
    seo: [
      { id: 'robots-txt', title: 'Robots.txt', desc: 'Generate crawler rules and sitemap directives.', href: '/tools/robots-txt-generator/', icon: 'globe', palette: 'seo' },
      { id: 'meta-tags', title: 'Meta Tags', desc: 'Craft SEO titles, descriptions, and canonicals.', href: '/tools/meta-tag-generator/', icon: 'tag', palette: 'seo' },
      { id: 'open-graph', title: 'Open Graph', desc: 'Preview and generate social share cards.', href: '/tools/open-graph-generator/', icon: 'image', palette: 'seo' },
      { id: 'schema-markup', title: 'Schema Markup', desc: 'Build valid JSON-LD structured data blocks.', href: '/tools/schema-markup-generator/', icon: 'code', palette: 'seo' },
      { id: 'sitemap-gen', title: 'Sitemap Generator', desc: 'Generate clean XML sitemaps automatically.', soon: true, icon: 'globe', palette: 'seo' },
      { id: 'utm-builder', title: 'UTM Link Builder', desc: 'Build tracked campaign URLs in seconds.', soon: true, icon: 'link', palette: 'seo' },
    ],
    dev: [
      { id: 'json-xml', title: 'JSON & XML', desc: 'Format, validate, and minify structured payloads.', href: '/tools/json-xml-formatter/', icon: 'code', palette: 'dev' },
      { id: 'qr-code', title: 'QR Code', desc: 'Create custom PNG and SVG QR codes.', href: '/tools/qr-code-generator/', icon: 'starQr', palette: 'dev' },
      { id: 'ai-metadata', title: 'AI Metadata Remover', desc: 'Strip EXIF and hidden metadata locally.', href: '/tools/ai-metadata-remover/', icon: 'shield', palette: 'dev' },
      { id: 'wp-to-html', title: 'WordPress to HTML', desc: 'Convert WordPress exports into static HTML.', href: '/tools/wordpress-to-html', icon: 'code', palette: 'dev' },
    ],
  };

  // Curated High-Level Views for Top Sub-Header Tabs ("Suites" & "Smart Tools ✦")
  const SUITES_ITEMS = [
    REGISTRY.flagship[0], // Open Sign
    REGISTRY.flagship[1], // OpenDocs
    REGISTRY.flagship[2], // Orbit HR
    REGISTRY.flagship[3], // Ordinary
  ];

  const SMART_TOOLS_ITEMS = [
    { ...REGISTRY.esign[2], palette: 'flagship' },     // Smart Sign
    { ...REGISTRY.dev[2], palette: 'flagship' },       // AI Metadata Remover
    { ...REGISTRY.dev[3], palette: 'flagship' },       // WordPress to HTML
    { ...REGISTRY.flagship[5], palette: 'flagship' },  // Compare PDF
    { ...REGISTRY.orbit[2], palette: 'flagship' },     // Bulk Payslip
    { ...REGISTRY.seo[3], palette: 'flagship' },       // Schema Markup
  ];

  const ALL_UNIQUE_ITEMS = (() => {
    const seen = new Set();
    const out = [];
    for (const cat of CATEGORIES) {
      for (const item of REGISTRY[cat.id] || []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          out.push({ ...item, catLabel: cat.label, catId: cat.id });
        }
      }
    }
    return out;
  })();

  /* =========================================================================
     4. CENTRALIZED DOM MOUNTING & STATE MANAGEMENT
     ========================================================================= */
  const state = {
    isOpen: false,
    mode: 'apps', // 'apps' | 'suites' | 'smart' | 'all'
    activeCategory: 'flagship',
    query: '',
  };

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function styleVars(paletteKey) {
    const p = PALETTES[paletteKey] || PALETTES.esign;
    return [
      `--osmm-accent:${p.accent}`,
      `--osmm-tint:${p.tint}`,
      `--osmm-icon-border:${p.iconBorder}`,
      `--osmm-border-hover:${p.borderHover}`,
      `--osmm-glow:${p.glow}`,
      `--osmm-glow-hover:${p.glowHover}`,
      `--osmm-shadow:${p.shadow}`,
    ].join(';');
  }

  function renderCardHtml(item, idx) {
    const vars = styleVars(item.palette);
    const delay = `${Math.min(idx, 12) * 20}ms`;
    const iconSvg = makeIcon(item.icon, item.palette);

    if (item.soon) {
      return `
        <div class="osmm-card is-soon" role="listitem" aria-disabled="true" style="${vars};--osmm-delay:${delay}">
          <span class="osmm-soon-pill">Soon</span>
          <span class="osmm-icon">${iconSvg}</span>
          <div class="osmm-card-body">
            <h3 class="osmm-card-title">${escHtml(item.title)}</h3>
            <p class="osmm-card-desc">${escHtml(item.desc)}</p>
          </div>
        </div>
      `;
    }

    const targetAttrs = item.newTab ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `
      <a href="${escHtml(item.href)}" class="osmm-card" role="listitem"${targetAttrs} style="${vars};--osmm-delay:${delay}">
        <span class="osmm-card-arrow" aria-hidden="true">↗</span>
        <span class="osmm-icon">${iconSvg}</span>
        <div class="osmm-card-body">
          <h3 class="osmm-card-title">${escHtml(item.title)}</h3>
          <p class="osmm-card-desc">${escHtml(item.desc)}</p>
        </div>
      </a>
    `;
  }

  function mountMegaMenu() {
    const trigger = document.getElementById('osMegaTrigger');
    if (!trigger || document.getElementById('osMegaPanel')) return;

    const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
    const kbdLabel = isMac ? '⌘K' : 'Ctrl K';

    const backdrop = document.createElement('div');
    backdrop.id = 'osMegaBackdrop';
    backdrop.className = 'osmm-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');

    const panel = document.createElement('section');
    panel.id = 'osMegaPanel';
    panel.className = 'osmm-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Open Sign Products & Tools');
    panel.setAttribute('aria-hidden', 'true');

    panel.innerHTML = `
      <div class="osmm-subbar">
        <div class="osmm-modes" role="tablist" aria-label="Directory Views">
          <button type="button" class="osmm-mode-btn is-active" role="tab" aria-selected="true" data-osmm-mode="apps">Apps</button>
          <button type="button" class="osmm-mode-btn" role="tab" aria-selected="false" data-osmm-mode="suites">Suites</button>
          <button type="button" class="osmm-mode-btn osmm-mode-btn--smart" role="tab" aria-selected="false" data-osmm-mode="smart">
            <span class="osmm-smart-inner"><span>Smart Tools</span><span class="osmm-smart-spark" aria-hidden="true">✦</span></span>
          </button>
        </div>
        <div class="osmm-subbar-right">
          <button type="button" class="osmm-explore-btn" id="osmmExploreAllBtn">
            <span>Explore All Tools</span>
            <span class="osmm-explore-arrow" aria-hidden="true">→</span>
          </button>
          <button type="button" class="osmm-close-btn" id="osmmCloseBtn" aria-label="Close Products Menu">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="osmm-body">
        <aside class="osmm-sidebar" aria-label="Product Categories">
          <div class="osmm-search">
            <svg class="osmm-search-ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5"/><path d="M13.5 13.5L17 17"/>
            </svg>
            <input type="search" id="osmmSearchInput" class="osmm-search-input" placeholder="I'm looking for..." autocomplete="off" spellcheck="false" aria-label="Search Open Sign tools" />
            <kbd class="osmm-search-kbd" aria-hidden="true">${kbdLabel}</kbd>
          </div>
          <nav class="osmm-cats" id="osmmCats" aria-label="Categories"></nav>
          <div class="osmm-sidebar-foot">
            <button type="button" class="osmm-all-btn" id="osmmOpenAllBtn">
              <span>Open All Tools</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </aside>

        <div class="osmm-canvas" id="osmmCanvas">
          <div class="osmm-canvas-head">
            <div class="osmm-canvas-title-wrap">
              <h2 class="osmm-canvas-title" id="osmmCanvasTitle">Recent &amp; Flagship</h2>
              <span class="osmm-canvas-count" id="osmmCanvasCount" aria-live="polite"></span>
            </div>
            <span class="osmm-browser-pill">
              <span class="osmm-browser-dot" aria-hidden="true"></span>
              100% In-Browser
            </span>
          </div>
          <div class="osmm-grid" id="osmmGrid" role="list"></div>
          <div class="osmm-empty" id="osmmEmpty" hidden>
            <p class="osmm-empty-title">No matching tools found</p>
            <p class="osmm-empty-sub">Try searching for PDF, payslip, invoice, QR, or WordPress.</p>
            <button type="button" class="osmm-empty-reset" id="osmmEmptyReset">Clear search</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    const catsEl = document.getElementById('osmmCats');
    const gridEl = document.getElementById('osmmGrid');
    const titleEl = document.getElementById('osmmCanvasTitle');
    const countEl = document.getElementById('osmmCanvasCount');
    const emptyEl = document.getElementById('osmmEmpty');
    const searchInput = document.getElementById('osmmSearchInput');
    const closeBtn = document.getElementById('osmmCloseBtn');
    const exploreAllBtn = document.getElementById('osmmExploreAllBtn');
    const openAllBtn = document.getElementById('osmmOpenAllBtn');
    const emptyResetBtn = document.getElementById('osmmEmptyReset');
    const modeBtns = Array.from(panel.querySelectorAll('[data-osmm-mode]'));

    function renderCategories() {
      catsEl.innerHTML = CATEGORIES.map((cat) => {
        const active = state.mode === 'apps' && !state.query && state.activeCategory === cat.id;
        const dot = (PALETTES[cat.palette] || PALETTES.esign).dot;
        return `
          <button type="button" class="osmm-cat-btn${active ? ' is-active' : ''}" data-osmm-cat="${cat.id}" aria-current="${active ? 'true' : 'false'}" style="--osmm-dot:${dot}">
            <span class="osmm-cat-left">
              <span class="osmm-cat-dot" aria-hidden="true"></span>
              <span>${escHtml(cat.label)}</span>
            </span>
            <span class="osmm-cat-chev" aria-hidden="true">›</span>
          </button>
        `;
      }).join('');
    }

    function renderCanvas() {
      modeBtns.forEach((btn) => {
        const active =
          (state.mode === 'apps' && btn.dataset.osmmMode === 'apps') ||
          (state.mode === 'all' && btn.dataset.osmmMode === 'apps') ||
          (state.mode === 'suites' && btn.dataset.osmmMode === 'suites') ||
          (state.mode === 'smart' && btn.dataset.osmmMode === 'smart');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      renderCategories();

      const q = state.query.trim().toLowerCase();
      let heading = 'Recent & Flagship';
      let items = [];

      if (q) {
        heading = `Search: "${state.query.trim()}"`;
        items = ALL_UNIQUE_ITEMS.filter((it) =>
          `${it.title} ${it.desc} ${it.catLabel}`.toLowerCase().includes(q)
        );
      } else if (state.mode === 'suites') {
        heading = 'Flagship Suites';
        items = SUITES_ITEMS;
      } else if (state.mode === 'smart') {
        heading = 'Smart Tools';
        items = SMART_TOOLS_ITEMS;
      } else if (state.mode === 'all') {
        heading = 'All Open Sign Tools';
        items = ALL_UNIQUE_ITEMS;
      } else {
        const cat = CATEGORIES.find((c) => c.id === state.activeCategory) || CATEGORIES[0];
        heading = cat.label;
        items = REGISTRY[cat.id] || [];
      }

      titleEl.textContent = heading;
      countEl.textContent = items.length ? `${items.length} ${items.length === 1 ? 'tool' : 'tools'}` : '';

      if (!items.length) {
        gridEl.innerHTML = '';
        emptyEl.hidden = false;
        return;
      }

      emptyEl.hidden = true;
      gridEl.innerHTML = items.map((item, idx) => renderCardHtml(item, idx)).join('');
    }

    function openMenu({ focusSearch = false } = {}) {
      if (window.innerWidth <= 1280) return;
      if (document.body.dataset.view === 'editor' || document.body.dataset.view === 'processing') return;
      state.isOpen = true;
      backdrop.classList.add('is-open');
      panel.classList.add('is-open');
      panel.setAttribute('aria-hidden', 'false');
      trigger.setAttribute('aria-expanded', 'true');
      document.body.classList.add('osmm-open');
      renderCanvas();
      if (focusSearch) setTimeout(() => searchInput?.focus(), 40);
    }

    function closeMenu({ restoreFocus = false } = {}) {
      if (!state.isOpen) return;
      state.isOpen = false;
      backdrop.classList.remove('is-open');
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
      trigger.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('osmm-open');
      if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    // Trigger toggle
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (state.isOpen) closeMenu({ restoreFocus: false });
      else openMenu();
    });

    closeBtn.addEventListener('click', () => closeMenu({ restoreFocus: true }));
    backdrop.addEventListener('click', () => closeMenu({ restoreFocus: false }));

    // Outside click close
    document.addEventListener('click', (e) => {
      if (!state.isOpen) return;
      if (!panel.contains(e.target) && !trigger.contains(e.target)) {
        closeMenu({ restoreFocus: false });
      }
    });

    // Mode tabs
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.query = '';
        searchInput.value = '';
        state.mode = btn.dataset.osmmMode;
        renderCanvas();
      });
    });

    // Explore All / Open All Tools
    const showAllView = () => {
      state.query = '';
      searchInput.value = '';
      state.mode = 'all';
      renderCanvas();
    };
    exploreAllBtn.addEventListener('click', showAllView);
    openAllBtn.addEventListener('click', showAllView);

    // Category selection
    catsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-osmm-cat]');
      if (!btn) return;
      state.query = '';
      searchInput.value = '';
      state.mode = 'apps';
      state.activeCategory = btn.dataset.osmmCat;
      renderCanvas();
    });

    // Live search across all categories
    searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderCanvas();
    });

    emptyResetBtn.addEventListener('click', () => {
      state.query = '';
      searchInput.value = '';
      searchInput.focus();
      renderCanvas();
    });

    // Close menu when navigating via a tool card
    gridEl.addEventListener('click', (e) => {
      if (e.target.closest('a.osmm-card')) {
        closeMenu({ restoreFocus: false });
      }
    });

    // Keyboard accessibility (ESC closes + restores focus; Cmd/Ctrl+K focuses search)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isOpen) {
        e.preventDefault();
        closeMenu({ restoreFocus: true });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (window.innerWidth <= 1280) return;
        if (document.body.dataset.view === 'editor' || document.body.dataset.view === 'processing') return;
        e.preventDefault();
        if (!state.isOpen) openMenu({ focusSearch: true });
        else {
          searchInput.focus();
          searchInput.select();
        }
      }
    });

    // Automatically close Mega Menu when a PDF is dropped/loaded in Open Sign
    window.addEventListener('opensign:document-loaded', () => {
      closeMenu({ restoreFocus: false });
    });

    // Cleanly hand off to existing #sideNav drawer below 1280px
    const mq = window.matchMedia('(max-width: 1280px)');
    const onBp = (ev) => {
      if (ev.matches && state.isOpen) closeMenu({ restoreFocus: false });
    };
    if (mq.addEventListener) mq.addEventListener('change', onBp);
    else if (mq.addListener) mq.addListener(onBp);

    // Expose clean API for debugging/testing
    window.OpenSignMegaMenu = { open: openMenu, close: closeMenu, REGISTRY, CATEGORIES };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountMegaMenu);
  } else {
    mountMegaMenu();
  }
})();
