(function (root) {
  'use strict';

  /**
   * Open Sign — Central Verified Navigation Data & Zoho-Inspired Two-Tone Icon System
   * Single source of truth for Desktop Mega Menus, Universal Search, Mobile Drawer & Footer.
   * Every URL is preserved verbatim from the Open Sign repository.
   */

  const CATEGORY_TONES = {
    esign:     { color: '#4F46E5', bg: '#EEF0FF', hoverBg: '#E0E4FF', label: 'E-Signature' },
    pdf:       { color: '#E85D3F', bg: '#FFF0EB', hoverBg: '#FFE2D9', label: 'PDF & Document' },
    hr:        { color: '#16803C', bg: '#EAF6EE', hoverBg: '#D8EFE0', label: 'HR & Business' },
    seo:       { color: '#EA580C', bg: '#FFF3E5', hoverBg: '#FFE6C9', label: 'SEO & Marketing' },
    dev:       { color: '#2563EB', bg: '#EAF2FF', hoverBg: '#D6E6FF', label: 'Developer & Utility' },
    resources: { color: '#7C3AED', bg: '#F3EDFF', hoverBg: '#E7DCFF', label: 'Resources' },
    about:     { color: '#0D9488', bg: '#E7F6F4', hoverBg: '#D2EEEA', label: 'About' },
    workspace: { color: '#334155', bg: '#EFF1F4', hoverBg: '#E2E6EC', label: 'Workspace Products' },
  };

  /* Crisp 20x20 Two-Tone SVGs (Soft translucent fill + 1.8px stroke + small solid accent) */
  const ICONS = {
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" fill="currentColor" fill-opacity="0.16"/><path d="M12 20h9"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" fill="currentColor" fill-opacity="0.18"/><circle cx="18.5" cy="18.5" r="1.5" fill="currentColor" stroke="none"/></svg>',
    'file-edit': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.14"/><path d="M14 2v6h6M9 15l6-6 2 2-6 6H9v-2Z"/></svg>',
    files: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="12" height="15" rx="2" fill="currentColor" fill-opacity="0.16"/><path d="M5 7v12a2 2 0 0 0 2 2h10"/></svg>',
    'file-archive': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.14"/><path d="M14 2v6h6M10 11h2M10 14h2M10 17h2"/></svg>',
    scissors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6.5" cy="7" r="2.5" fill="currentColor" fill-opacity="0.18"/><circle cx="6.5" cy="17" r="2.5" fill="currentColor" fill-opacity="0.18"/><path d="M8.5 8.5 20 17M8.5 15.5 20 7"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="currentColor" fill-opacity="0.14"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" stroke="none"/><path d="m21 16-5-4.5L7 20"/></svg>',
    compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7.5" height="16" rx="1.8" fill="currentColor" fill-opacity="0.18"/><rect x="13.5" y="4" width="7.5" height="16" rx="1.8" fill="currentColor" fill-opacity="0.08"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" fill="currentColor" fill-opacity="0.14"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 2 8 12 13 22 8 12 3" fill="currentColor" fill-opacity="0.18"/><polyline points="2 13 12 18 22 13"/><polyline points="2 17.5 12 22 22 17.5"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="7.5" r="3.5" fill="currentColor" fill-opacity="0.18"/><path d="M2.5 20v-1.5a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5V20"/><circle cx="17" cy="8.5" r="2.5"/><path d="M21.5 20v-1.2a3.5 3.5 0 0 0-2.8-3.4"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3Z" fill="currentColor" fill-opacity="0.14"/><path d="M9 8h6M9 12h6M9 16h3.5"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="currentColor" fill-opacity="0.14"/><rect x="7.5" y="6" width="9" height="3" rx="1" fill="currentColor" fill-opacity="0.25" stroke="none"/><circle cx="8.5" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="8.5" cy="17.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="17.5" r="1" fill="currentColor" stroke="none"/></svg>',
    briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="7" width="19" height="13" rx="2.5" fill="currentColor" fill-opacity="0.14"/><path d="M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2M2.5 12.5h19"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5" fill="currentColor" fill-opacity="0.14"/><path d="M3 10h18M8 3v4M16 3v4"/><rect x="7" y="13.5" width="4" height="3" rx="0.8" fill="currentColor" stroke="none"/></svg>',
    tags: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.5V5a1.5 1.5 0 0 1 1.5-1.5h6.5l9 9-7.5 7.5-9.5-8.5Z" fill="currentColor" fill-opacity="0.16"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14"/><path d="M3.5 9.5h17M3.5 14.5h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="currentColor" fill-opacity="0.12"/><polyline points="9 9 6 12 9 15"/><polyline points="15 9 18 12 15 15"/><line x1="13" y1="8.5" x2="11" y2="15.5"/></svg>',
    'qr-code': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.2" fill="currentColor" fill-opacity="0.18"/><rect x="14" y="3" width="7" height="7" rx="1.2" fill="currentColor" fill-opacity="0.18"/><rect x="3" y="14" width="7" height="7" rx="1.2" fill="currentColor" fill-opacity="0.18"/><rect x="14" y="14" width="3" height="3" fill="currentColor" stroke="none"/><rect x="18.5" y="18.5" width="2.5" height="2.5" fill="currentColor" stroke="none"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.6-3 8.1-7 9-4-.9-7-4.4-7-9V6l7-3Z" fill="currentColor" fill-opacity="0.16"/><path d="M9.2 12l2 2 4-4.2"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z" fill="currentColor" fill-opacity="0.14"/><path d="M6.5 17H20v4H6.5A2.5 2.5 0 0 1 4 18.5"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity="0.18"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity="0.1"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity="0.1"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity="0.18"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" fill="currentColor" fill-opacity="0.14"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14"/><path d="M12 11v5"/><circle cx="12" cy="8" r="1" fill="currentColor" stroke="none"/></svg>',
  };

  function resolveUrl(path, basePrefix) {
    if (!path) return './';
    if (/^(?:https?:\/\/|mailto:|tel:|#)/i.test(path)) return path;
    if (path.startsWith('/')) return path;
    const pfx = basePrefix || '';
    if (path === './') return pfx ? `${pfx}index.html` : './';
    return `${pfx}${path}`;
  }

  /**
   * Verified Master Search Directory (Every live product, tool, feature, article, and page)
   */
  const SEARCH_ITEMS = [
    // Workspace Products
    { label: 'Sign PDF Online (Open Sign)', desc: 'Upload, sign, and download PDFs locally in your browser.', path: './', category: 'Products', tone: 'esign', icon: 'pen', keywords: 'esign sign pdf free digital signature' },
    { label: 'OpenPhysics by Open Sign', desc: 'Interactive Physics simulations, virtual labs, calculators & Graph Studio.', path: '/open-physics', category: 'Products', tone: 'esign', icon: 'spark', keywords: 'physics simulations pendulum projectile optics waves lab calculator graph solver' },
    { label: 'Name to Structure (Open Chem)', desc: 'Convert IUPAC names, common names, CAS numbers & SMILES into editable 2D/3D structures.', path: '/open-chem/name-to-structure', category: 'Products', tone: 'esign', icon: 'spark', keywords: 'name to structure iupac opsin pubchem cas smiles inchi molecule chemistry 2d 3d' },
    { label: 'Open Chem by Open Sign', desc: 'Browser-based chemical drawing, reaction editor & molecular analysis.', path: '/open-chem', category: 'Products', tone: 'resources', icon: 'spark', keywords: 'chem chemistry molecule smiles mol sdf nmr' },
    { label: 'OpenDocs by Open Sign', desc: 'Online document editor for DOCX, PDF, templates & collaboration.', path: '/open-docs', category: 'Products', tone: 'workspace', icon: 'doc', keywords: 'word processor docs editor docx' },
    { label: 'Ordinary by Open Sign', desc: 'Browser-first team collaboration, whiteboard & live chat workspace.', path: '/ordinary/index.html', newTab: true, category: 'Products', tone: 'workspace', icon: 'grid', keywords: 'collab workspace whiteboard team chat' },
    { label: 'Orbit by Open Sign', desc: 'Free HR workspace with payroll, attendance, leave & 77 HR generators.', path: 'orbit/index.html', newTab: true, category: 'Products', tone: 'hr', icon: 'users', keywords: 'hr hrms payroll employee records' },

    // E-Signature
    { label: 'E-Signature Overview', desc: 'Explore Open Sign electronic signature capabilities and workflows.', path: 'e-sign/index.html', category: 'E-Signature', tone: 'esign', icon: 'pen', keywords: 'esignature software overview' },
    { label: 'Smart Sign Auto-Detect', desc: 'Local Web Worker detection for signature, initial, date & name fields.', path: 'index.html#features', category: 'E-Signature', tone: 'esign', icon: 'spark', keywords: 'ai auto detect signature fields' },
    { label: 'Signature Generator', desc: 'Draw, type, or upload transparent PNG electronic signatures.', path: 'signature-generator.html', category: 'E-Signature', tone: 'esign', icon: 'pen', keywords: 'create signature transparent png' },
    { label: 'How Open Sign Works', desc: 'Step-by-step online PDF signing and WhatsApp multi-signer flow.', path: 'index.html#workflow', category: 'E-Signature', tone: 'esign', icon: 'layers', keywords: 'workflow guide steps' },

    // PDF & Document Tools
    { label: 'PDF Editor', desc: 'Edit text, fill AcroForms, add signatures, checkboxes & annotations.', path: 'tools/pdf-editor/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'file-edit', keywords: 'edit pdf form filler annotate' },
    { label: 'PDF Merger', desc: 'Combine multiple PDF documents into one ordered file locally.', path: 'tools/pdf-merger/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'files', keywords: 'merge combine join pdf' },
    { label: 'PDF Compressor', desc: 'Reduce PDF file size cleanly without losing readability.', path: 'tools/pdf-compressor/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'file-archive', keywords: 'compress shrink optimize pdf' },
    { label: 'PDF Splitter', desc: 'Split pages or extract custom page ranges from any PDF.', path: 'tools/pdf-splitter/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'scissors', keywords: 'split extract pdf pages' },
    { label: 'PDF to JPG Converter', desc: 'Convert PDF pages into crisp high-resolution JPG images.', path: 'tools/pdf-to-jpg/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'image', keywords: 'pdf to image jpg export' },
    { label: 'JPG to PDF Converter', desc: 'Turn JPG, PNG, and WebP images into a clean multi-page PDF.', path: '/tools/jpg-to-pdf', category: 'PDF & Document', tone: 'pdf', icon: 'image', keywords: 'image to pdf jpg png' },
    { label: 'Compare PDF', desc: 'Find word-level and visual differences between two PDF versions.', path: 'compare-pdfs/index.html', category: 'PDF & Document', tone: 'pdf', icon: 'compare', keywords: 'diff compare two pdfs' },

    // HR & Business
    { label: 'Open HR Dashboard (Orbit)', desc: 'Launch Orbit employee directory, attendance & payroll workspace.', path: 'orbit/index.html?workspace=1', newTab: true, category: 'HR & Business', tone: 'hr', icon: 'grid', keywords: 'orbit dashboard hr' },
    { label: 'Payslip Generator', desc: 'Generate formatted Indian salary slips with earnings & deductions.', path: 'orbit/index.html?gen=payslip-generator', category: 'HR & Business', tone: 'hr', icon: 'receipt', keywords: 'salary slip payslip payroll' },
    { label: 'Bulk Payslip Generator', desc: 'Generate multiple employee payslips at once from spreadsheet data.', path: 'orbit/index.html?gen=bulk-payslip', category: 'HR & Business', tone: 'hr', icon: 'files', keywords: 'bulk salary slips csv' },
    { label: 'CTC & Salary Calculator', desc: 'Break down annual CTC into take-home pay, PF, and deductions.', path: 'orbit/index.html?gen=ctc-calculator', category: 'HR & Business', tone: 'hr', icon: 'calc', keywords: 'ctc in hand salary calculator' },
    { label: 'Gratuity & F&F Calculator', desc: 'Calculate statutory gratuity and full & final settlement payouts.', path: 'orbit/index.html?gen=gratuity-calculator', category: 'HR & Business', tone: 'hr', icon: 'calc', keywords: 'gratuity fnf full final' },
    { label: 'Offer Letter Generator', desc: 'Create structured employment offer letters ready to sign.', path: 'orbit/index.html?gen=offer-letter', category: 'HR & Business', tone: 'hr', icon: 'doc', keywords: 'hr offer letter' },
    { label: 'Appointment Letter', desc: 'Generate formal employee appointment letters in seconds.', path: 'orbit/index.html?gen=appointment-letter', category: 'HR & Business', tone: 'hr', icon: 'doc', keywords: 'appointment letter hr' },
    { label: 'Experience Letter', desc: 'Draft verified employee experience certificates.', path: 'orbit/index.html?gen=experience-letter', category: 'HR & Business', tone: 'hr', icon: 'doc', keywords: 'experience certificate' },
    { label: 'Relieving & Increment Letters', desc: 'Create relieving and salary appraisal letters cleanly.', path: 'orbit/index.html?gen=relieving-letter', category: 'HR & Business', tone: 'hr', icon: 'doc', keywords: 'relieving increment appraisal' },
    { label: 'Attendance Sheet Generator', desc: 'Build printable monthly employee attendance sheets.', path: 'tools/attendance-sheet-generator/index.html', category: 'HR & Business', tone: 'hr', icon: 'calendar', keywords: 'attendance tracker sheet' },
    { label: 'Leave & Working Days Calc', desc: 'Calculate working days, holidays, and leave balances.', path: 'orbit/index.html?gen=leave-balance-calc', category: 'HR & Business', tone: 'hr', icon: 'calendar', keywords: 'leave balance working days' },
    { label: 'Notice Period Calculator', desc: 'Compute last working day based on resignation date and notice.', path: 'orbit/index.html?gen=notice-period-calc', category: 'HR & Business', tone: 'hr', icon: 'calendar', keywords: 'notice period lwd' },
    { label: 'KPI & KRA Calculator', desc: 'Calculate weighted employee KPI and KRA appraisal scores.', path: 'tools/kpi-kra-calculator/index.html', category: 'HR & Business', tone: 'hr', icon: 'calc', keywords: 'kpi kra performance score' },
    { label: 'Job Description Generator', desc: 'Draft clear role descriptions for hiring teams.', path: 'orbit/index.html?gen=jd-generator', category: 'HR & Business', tone: 'hr', icon: 'briefcase', keywords: 'jd job description' },
    { label: 'Employee ID Card & Forms', desc: 'Create staff ID cards and standard HR onboarding forms.', path: 'orbit/index.html?gen=emp-id-card', category: 'HR & Business', tone: 'hr', icon: 'users', keywords: 'employee id badge' },
    { label: 'Invoice Generator', desc: 'Create GST-ready invoices with custom logo, taxes & PDF export.', path: 'invoice-generator.html', category: 'HR & Business', tone: 'hr', icon: 'receipt', keywords: 'gst invoice bill pdf' },
    { label: 'Quotation Generator', desc: 'Prepare professional client price quotes and commercial estimates.', path: 'tools/quotation-generator/index.html', category: 'HR & Business', tone: 'hr', icon: 'briefcase', keywords: 'quote estimate proposal' },
    { label: 'Google Review Generator', desc: 'Create Google Business Profile review QR codes & short links.', path: 'tools/google-business-profile-qr-code-generator/index.html', category: 'HR & Business', tone: 'seo', icon: 'qr-code', keywords: 'google review qr gbp' },

    // SEO & Marketing
    { label: 'Robots.txt Generator', desc: 'Configure search crawler rules and XML sitemap directives.', path: 'tools/robots-txt-generator/index.html', category: 'SEO & Marketing', tone: 'seo', icon: 'globe', keywords: 'robots txt seo crawl' },
    { label: 'Meta Tag Generator', desc: 'Generate SEO title, description, canonical & viewport tags.', path: 'tools/meta-tag-generator/index.html', category: 'SEO & Marketing', tone: 'seo', icon: 'tags', keywords: 'meta tags seo head' },
    { label: 'Open Graph Generator', desc: 'Preview and generate social share OG & Twitter/X meta tags.', path: 'tools/open-graph-generator/index.html', category: 'SEO & Marketing', tone: 'seo', icon: 'image', keywords: 'open graph og social card' },
    { label: 'Schema Markup Generator', desc: 'Create valid JSON-LD structured data for rich search results.', path: 'tools/schema-markup-generator/index.html', category: 'SEO & Marketing', tone: 'seo', icon: 'code', keywords: 'json ld schema faq' },

    // Developer & Utility
    { label: 'WordPress to HTML Converter', desc: 'Convert WordPress XML, themes, backups & SQL into static HTML/CSS/JS.', path: 'tools/wordpress-to-html/index.html', category: 'Developer & Utility', tone: 'dev', icon: 'code', keywords: 'wordpress wp to html static converter' },
    { label: 'JSON & XML Formatter', desc: 'Beautify, minify, validate and convert JSON & XML payloads.', path: 'tools/json-xml-formatter/index.html', category: 'Developer & Utility', tone: 'dev', icon: 'code', keywords: 'json xml format validate' },
    { label: 'QR Code Generator', desc: 'Generate crisp custom QR codes for links, Wi-Fi & vCards.', path: 'tools/qr-code-generator/index.html', category: 'Developer & Utility', tone: 'dev', icon: 'qr-code', keywords: 'qr code png svg' },
    { label: 'AI & Metadata Remover', desc: 'Strip EXIF, C2PA, and hidden metadata from images & PDFs locally.', path: 'tools/ai-metadata-remover/index.html', category: 'Developer & Utility', tone: 'dev', icon: 'shield', keywords: 'strip exif metadata privacy' },

    // Resources & Articles
    { label: 'Articles & Guides', desc: 'Engineering deep-dives, HR guides, and document productivity articles.', path: 'articles/index.html', category: 'Resources', tone: 'resources', icon: 'book', keywords: 'blog articles tutorials' },
    { label: 'Behind Open Sign Smart Sign Engineering', desc: 'How local JavaScript, PDF.js & Web Workers detect signature fields.', path: 'articles/behind-opensign-smart-sign-engineering.html', category: 'Resources', tone: 'resources', icon: 'spark', keywords: 'smart sign engineering article' },
    { label: 'How to Measure KPIs for Employees', desc: 'Practical examples, formulas, and tracking tips for employee KPIs.', path: 'articles/how-to-measure-kpis-for-employees.html', category: 'Resources', tone: 'resources', icon: 'calc', keywords: 'kpi employee guide article' },

    // About / Company
    { label: 'About Open Sign', desc: 'Our mission, local-first philosophy, and connected tool ecosystem.', path: 'about.html', category: 'About', tone: 'about', icon: 'info', keywords: 'about company opensign' },
    { label: 'Security & Privacy', desc: 'How browser-local PDF processing and zero-retention signing work.', path: 'about.html#security', category: 'About', tone: 'about', icon: 'shield', keywords: 'privacy security local' },
    { label: 'Contact Us', desc: 'Reach the Open Sign team for support, feedback, or inquiries.', path: 'contact.html', category: 'About', tone: 'about', icon: 'mail', keywords: 'contact support help' },
  ];

  root.OpenSignNavData = {
    CATEGORY_TONES,
    ICONS,
    SEARCH_ITEMS,
    resolveUrl,
  };
})(typeof window !== 'undefined' ? window : globalThis);
