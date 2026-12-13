(function (root) {
  'use strict';

  const TEMPLATES = [
    /* ---------- BUSINESS (6) ---------- */
    {
      id: 'tpl-business-proposal',
      category: 'Business',
      title: 'Business Proposal',
      desc: 'Executive summary, deliverables, timeline table, pricing breakdown, and approval sign-off.',
      featured: true,
      html: `<h1>Business Proposal</h1>
<p class="od-subtitle">Prepared for Client Leadership &middot; December 2026</p>
<h2>1. Executive Summary</h2>
<p>This proposal outlines our recommended scope, delivery timeline, and commercial terms to help your organisation streamline operations and achieve measurable outcomes within Q1.</p>
<h2>2. Proposed Deliverables &amp; Timeline</h2>
<table><thead><tr><th>Phase</th><th>Key Deliverable</th><th>Owner</th><th>Target Date</th></tr></thead><tbody><tr><td>Phase 1</td><td>Discovery &amp; Architecture Audit</td><td>Strategy Lead</td><td>Week 2</td></tr><tr><td>Phase 2</td><td>Core Implementation &amp; QA</td><td>Delivery Team</td><td>Week 6</td></tr><tr><td>Phase 3</td><td>Launch, Training &amp; Handover</td><td>Client Success</td><td>Week 8</td></tr></tbody></table>
<h2>3. Investment Summary</h2>
<ul><li>Fixed-scope delivery with weekly progress check-ins.</li><li>Includes documentation, team onboarding, and 30-day post-launch support.</li></ul>
<div class="od-callout"><strong>Next Step:</strong> Once approved, export directly via <em>Send for Signature</em> to capture formal client sign-off in Open Sign.</div>
<h2>4. Authorisation</h2>
<p><strong>Client Name:</strong> _______________________ &nbsp;&nbsp; <strong>Date:</strong> _______________</p>`
    },
    {
      id: 'tpl-business-plan',
      category: 'Business',
      title: 'Business Plan',
      desc: 'Vision, market opportunity, operating model, go-to-market plan, and financial milestones.',
      html: `<h1>Annual Business Plan</h1>
<p class="od-subtitle">Fiscal Year 2026&ndash;2027 Strategic Roadmap</p>
<h2>1. Company Vision &amp; Mission</h2>
<p>Define your core purpose, target audience, and the concrete customer problem your product or service resolves.</p>
<h2>2. Market &amp; Competitive Positioning</h2>
<ul><li><strong>Target Segment:</strong> Growing SMBs and distributed teams.</li><li><strong>Core Advantage:</strong> Fast onboarding, transparent pricing, and browser-native reliability.</li></ul>
<h2>3. Quarterly Financial Milestones</h2>
<table><thead><tr><th>Quarter</th><th>Primary Goal</th><th>Target Revenue</th><th>Key Metric</th></tr></thead><tbody><tr><td>Q1</td><td>Product Launch</td><td>&#8377;12,00,000</td><td>250 active teams</td></tr><tr><td>Q2</td><td>Partner Channel</td><td>&#8377;24,00,000</td><td>92% retention</td></tr><tr><td>Q3</td><td>Enterprise Tier</td><td>&#8377;40,00,000</td><td>40 annual accounts</td></tr></tbody></table>`
    },
    {
      id: 'tpl-project-report',
      category: 'Business',
      title: 'Project Report',
      desc: 'Status overview, completed milestones, risk register, and upcoming sprint priorities.',
      featured: true,
      html: `<h1>Project Status Report</h1>
<p class="od-subtitle">Reporting Period: December 2026 &middot; Status: On Track</p>
<h2>1. Summary of Progress</h2>
<p>All primary engineering and design milestones for the current cycle were completed on schedule with zero critical blockers.</p>
<h2>2. Milestone Tracker</h2>
<table><thead><tr><th>Workstream</th><th>Status</th><th>Completion</th><th>Notes</th></tr></thead><tbody><tr><td>Design System</td><td>Completed</td><td>100%</td><td>Approved by stakeholders</td></tr><tr><td>Core Build</td><td>In Progress</td><td>85%</td><td>Final QA underway</td></tr><tr><td>Documentation</td><td>Scheduled</td><td>40%</td><td>User guides drafted</td></tr></tbody></table>
<h2>3. Risks &amp; Mitigations</h2>
<ol><li><strong>Third-party API latency:</strong> Mitigated via local caching and retry backoff.</li><li><strong>Holiday availability:</strong> Cross-trained backup reviewers assigned.</li></ol>`
    },
    {
      id: 'tpl-meeting-agenda',
      category: 'Business',
      title: 'Meeting Agenda',
      desc: 'Structured agenda with timeboxes, discussion owners, and pre-read links.',
      html: `<h1>Weekly Leadership Meeting Agenda</h1>
<p class="od-subtitle">Date: 15 December 2026 &middot; Time: 11:00 AM IST &middot; Location: Conference Room / Online</p>
<h2>Attendees</h2>
<p>Product Lead, Engineering Manager, Design Director, Operations Lead</p>
<h2>Agenda Items</h2>
<table><thead><tr><th>Time</th><th>Topic</th><th>Owner</th><th>Desired Outcome</th></tr></thead><tbody><tr><td>11:00</td><td>KPI &amp; Metrics Review</td><td>Operations</td><td>Align on weekly trend</td></tr><tr><td>11:15</td><td>Release Readiness</td><td>Engineering</td><td>Go / No-go sign-off</td></tr><tr><td>11:35</td><td>Customer Feedback</td><td>Product</td><td>Prioritise top 3 fixes</td></tr></tbody></table>`
    },
    {
      id: 'tpl-meeting-minutes',
      category: 'Business',
      title: 'Meeting Notes',
      desc: 'Capture decisions, discussion highlights, and assigned action items with due dates.',
      featured: true,
      html: `<h1>Meeting Notes &amp; Action Items</h1>
<p class="od-subtitle">Project Sync &middot; Recorded on 12 December 2026</p>
<h2>Key Decisions</h2>
<ul><li>Approved the Q1 rollout checklist and customer onboarding guide.</li><li>Standardised all vendor contracts to use Open Sign e-signatures.</li></ul>
<h2>Action Items</h2>
<table><thead><tr><th>Action Item</th><th>Owner</th><th>Due Date</th><th>Status</th></tr></thead><tbody><tr><td>Share updated pricing sheet</td><td>Ananya</td><td>Dec 16</td><td>In Progress</td></tr><tr><td>Finalise client NDA template</td><td>Rohan</td><td>Dec 18</td><td>Pending</td></tr><tr><td>Schedule UAT review session</td><td>Priya</td><td>Dec 20</td><td>Scheduled</td></tr></tbody></table>`
    },
    {
      id: 'tpl-company-profile',
      category: 'Business',
      title: 'Company Profile',
      desc: 'Clean corporate overview showcasing services, strengths, leadership, and contact details.',
      html: `<h1>Company Profile</h1>
<p class="od-subtitle">Delivering Reliable Digital Solutions Since 2024</p>
<h2>Who We Are</h2>
<p>Introduce your organisation's story, industry expertise, and the principles that guide your client partnerships.</p>
<h2>Core Services</h2>
<ul><li>Brand Strategy &amp; Visual Identity</li><li>Web Application Design &amp; Engineering</li><li>Digital Operations &amp; Automation</li></ul>
<h2>Contact Information</h2>
<p><strong>Website:</strong> www.example.com &nbsp;&middot;&nbsp; <strong>Email:</strong> hello@example.com &nbsp;&middot;&nbsp; <strong>Location:</strong> Mumbai, India</p>`
    },

    /* ---------- HR (5) ---------- */
    {
      id: 'tpl-offer-letter',
      category: 'HR',
      title: 'Offer Letter',
      desc: 'Formal employment offer detailing role, start date, CTC compensation, and acceptance block.',
      featured: true,
      html: `<h1>Offer of Employment</h1>
<p class="od-subtitle">Private &amp; Confidential &middot; Date: 12 December 2026</p>
<p>Dear <strong>[Candidate Name]</strong>,</p>
<p>We are delighted to offer you the position of <strong>[Job Title]</strong> in the <strong>[Department]</strong> team, reporting to <strong>[Manager Name]</strong>.</p>
<h2>Compensation &amp; Key Terms</h2>
<table><thead><tr><th>Component</th><th>Details</th></tr></thead><tbody><tr><td>Start Date</td><td>05 January 2027</td></tr><tr><td>Annual CTC</td><td>&#8377;14,00,000 per annum</td></tr><tr><td>Work Location</td><td>Mumbai (Hybrid)</td></tr><tr><td>Probation Period</td><td>3 Months</td></tr></tbody></table>
<p>Please sign and return this offer letter by <strong>20 December 2026</strong> to confirm your acceptance.</p>
<p><strong>Candidate Signature:</strong> ______________________ &nbsp;&nbsp; <strong>Date:</strong> ______________</p>`
    },
    {
      id: 'tpl-appointment-letter',
      category: 'HR',
      title: 'Appointment Letter',
      desc: 'Comprehensive appointment letter covering duties, working hours, leave, and notice period.',
      html: `<h1>Letter of Appointment</h1>
<p class="od-subtitle">Employee Code: EMP-2026-048 &middot; Effective Date: 05 January 2027</p>
<p>Dear <strong>[Employee Name]</strong>,</p>
<p>Further to your acceptance of our employment offer, we are pleased to formally appoint you as <strong>[Designation]</strong> subject to the terms below:</p>
<ol><li><strong>Compensation:</strong> Salary shall be disbursed monthly subject to statutory deductions.</li><li><strong>Working Hours &amp; Leave:</strong> Standard five-day workweek with annual paid leave per company policy.</li><li><strong>Confidentiality:</strong> All proprietary company and client information must remain strictly confidential.</li><li><strong>Notice Period:</strong> Either party may terminate employment with 30 days' written notice.</li></ol>
<p><strong>Authorised Signatory:</strong> ___________________ &nbsp;&nbsp; <strong>Employee Acceptance:</strong> ___________________</p>`
    },
    {
      id: 'tpl-experience-letter',
      category: 'HR',
      title: 'Experience Letter',
      desc: 'Official employment verification certifying tenure, designation, and professional conduct.',
      html: `<h1>Experience Certificate</h1>
<p class="od-subtitle">To Whomsoever It May Concern &middot; Date: 12 December 2026</p>
<p>This is to certify that <strong>[Employee Full Name]</strong> was employed with <strong>[Company Name]</strong> from <strong>[Joining Date]</strong> to <strong>[Last Working Day]</strong> as <strong>[Final Designation]</strong>.</p>
<p>During their tenure, they demonstrated strong professionalism, ownership, and collaborative excellence across key projects. We wish them continued success in all future endeavours.</p>
<p><strong>For [Company Name]</strong><br/>Human Resources Department</p>`
    },
    {
      id: 'tpl-relieving-letter',
      category: 'HR',
      title: 'Relieving Letter',
      desc: 'Formal confirmation of resignation acceptance, handover completion, and release from duties.',
      html: `<h1>Relieving Letter</h1>
<p class="od-subtitle">Ref: HR/REL/2026/104 &middot; Date: 12 December 2026</p>
<p>Dear <strong>[Employee Name]</strong>,</p>
<p>With reference to your resignation dated <strong>[Resignation Date]</strong>, we confirm that you have been relieved from your duties as <strong>[Designation]</strong> effective close of business on <strong>[Last Working Day]</strong>.</p>
<p>All handover formalities and asset clearances have been duly completed. Your full and final settlement will be processed per standard payroll timelines.</p>
<p><strong>Authorised Signatory</strong><br/>People Operations</p>`
    },
    {
      id: 'tpl-employment-agreement',
      category: 'HR',
      title: 'Employment Agreement',
      desc: 'Structured employer-employee contract covering scope, IP assignment, and governing terms.',
      html: `<h1>Employment Agreement</h1>
<p class="od-subtitle">Executed between [Company Name] and [Employee Name]</p>
<h2>1. Position &amp; Responsibilities</h2>
<p>The Employee agrees to perform the duties associated with the role diligently and comply with documented workplace policies.</p>
<h2>2. Intellectual Property</h2>
<p>Work products created within the scope of employment shall be the sole intellectual property of the Company.</p>
<h2>3. Signatures</h2>
<p><strong>Employer Representative:</strong> ___________________ &nbsp;&nbsp; <strong>Employee:</strong> ___________________</p>`
    },

    /* ---------- LEGAL (4) ---------- */
    {
      id: 'tpl-nda',
      category: 'Legal',
      title: 'NDA',
      desc: 'Mutual Non-Disclosure Agreement with confidentiality scope, exclusions, term, and dual sign-off.',
      featured: true,
      html: `<h1>Mutual Non-Disclosure Agreement</h1>
<p class="od-subtitle">Effective Date: 12 December 2026</p>
<p>This Mutual Non-Disclosure Agreement ("Agreement") is entered into between <strong>[Party A Name]</strong> and <strong>[Party B Name]</strong> to evaluate a potential business relationship.</p>
<h2>1. Definition of Confidential Information</h2>
<p>Confidential Information includes non-public technical, commercial, product, pricing, and customer information disclosed in written, electronic, or oral form.</p>
<h2>2. Obligations &amp; Term</h2>
<ul><li>Each party shall protect Confidential Information using at least reasonable care.</li><li>Confidentiality obligations survive for three (3) years from the Effective Date.</li></ul>
<h2>3. Execution</h2>
<table><thead><tr><th>Disclosing / Receiving Party A</th><th>Disclosing / Receiving Party B</th></tr></thead><tbody><tr><td>Signature: _____________________<br/>Name &amp; Title:<br/>Date:</td><td>Signature: _____________________<br/>Name &amp; Title:<br/>Date:</td></tr></tbody></table>`
    },
    {
      id: 'tpl-service-agreement',
      category: 'Legal',
      title: 'Service Agreement',
      desc: 'Client services contract defining deliverables, payment milestones, ownership, and termination.',
      html: `<h1>Master Service Agreement</h1>
<p class="od-subtitle">Agreement Ref: MSA-2026-09</p>
<h2>1. Scope of Services</h2>
<p>Service Provider agrees to deliver the consulting, design, or software services detailed in the approved Statement of Work.</p>
<h2>2. Fees &amp; Payment Terms</h2>
<p>Invoices are payable within 15 calendar days of receipt via bank transfer.</p>
<h2>3. Signatures</h2>
<p><strong>Client Authorised Signatory:</strong> ___________________ &nbsp;&nbsp; <strong>Provider Signatory:</strong> ___________________</p>`
    },
    {
      id: 'tpl-freelance-agreement',
      category: 'Legal',
      title: 'Freelance Agreement',
      desc: 'Independent contractor agreement with milestones, revision limits, and IP transfer on payment.',
      html: `<h1>Freelance Contractor Agreement</h1>
<p class="od-subtitle">Independent Services Contract</p>
<h2>1. Deliverables &amp; Revisions</h2>
<p>The Contractor will deliver the agreed creative/technical work including up to two rounds of consolidated feedback per milestone.</p>
<h2>2. Independent Contractor Status</h2>
<p>The Contractor operates independently and is responsible for their own statutory taxes and filings.</p>
<p><strong>Client Signature:</strong> ___________________ &nbsp;&nbsp; <strong>Contractor Signature:</strong> ___________________</p>`
    },
    {
      id: 'tpl-partnership-agreement',
      category: 'Legal',
      title: 'Partnership Agreement',
      desc: 'Co-founder or commercial partnership framework outlining contributions, governance, and splits.',
      html: `<h1>Partnership Agreement</h1>
<p class="od-subtitle">Strategic Joint Venture Framework</p>
<h2>1. Capital &amp; Roles</h2>
<p>Outline each partner's financial contribution, operational responsibilities, and decision-making authority.</p>
<h2>2. Profit Sharing &amp; Governance</h2>
<p>Net profits and losses shall be distributed in accordance with agreed ownership percentages.</p>
<p><strong>Partner 1:</strong> ___________________ &nbsp;&nbsp; <strong>Partner 2:</strong> ___________________</p>`
    },

    /* ---------- EDUCATION (4) ---------- */
    {
      id: 'tpl-assignment',
      category: 'Education',
      title: 'Assignment',
      desc: 'Academic submission layout with student details, structured questions, and references.',
      html: `<h1>Course Assignment Submission</h1>
<p class="od-subtitle">Student Name: [Your Name] &middot; Course: [Subject Code] &middot; Date: 12 December 2026</p>
<h2>Question 1: Analysis</h2>
<p>Present your argument clearly using evidence, structured subheadings, and supporting examples.</p>
<h2>References</h2>
<ol><li>Author, A. (2025). <em>Title of Reference Work</em>. Publisher.</li></ol>`
    },
    {
      id: 'tpl-research-paper',
      category: 'Education',
      title: 'Research Paper',
      desc: 'Abstract, introduction, methodology, findings table, conclusion, and bibliography.',
      html: `<h1>Research Paper Title</h1>
<p class="od-subtitle">Author Name &middot; Department / Institution &middot; December 2026</p>
<h2>Abstract</h2>
<p>Summarise the research objective, methodology, key results, and primary conclusions in 150&ndash;200 words.</p>
<h2>1. Introduction &amp; Methodology</h2>
<p>Describe the hypothesis, dataset or literature scope, and analytical methods employed.</p>
<h2>2. Findings &amp; Conclusion</h2>
<p>Detail empirical results and outline areas for future investigation.</p>`
    },
    {
      id: 'tpl-lesson-plan',
      category: 'Education',
      title: 'Lesson Plan',
      desc: 'Learning objectives, duration schedule, classroom activities, and assessment rubric.',
      html: `<h1>Classroom Lesson Plan</h1>
<p class="od-subtitle">Topic: Digital Literacy &amp; Documentation &middot; Duration: 60 Minutes</p>
<h2>Learning Objectives</h2>
<ul><li>Understand structured document hierarchy and accessible formatting.</li><li>Practice collaborative peer review using comments and suggestions.</li></ul>
<h2>Lesson Schedule</h2>
<table><thead><tr><th>Minutes</th><th>Activity</th><th>Materials</th></tr></thead><tbody><tr><td>0&ndash;10</td><td>Warm-up discussion</td><td>Whiteboard / Slides</td></tr><tr><td>10&ndash;40</td><td>Guided writing exercise</td><td>OpenDocs Template</td></tr><tr><td>40&ndash;60</td><td>Peer review &amp; recap</td><td>Comments panel</td></tr></tbody></table>`
    },
    {
      id: 'tpl-study-notes',
      category: 'Education',
      title: 'Study Notes',
      desc: 'Clean chapter summaries, key definitions, formula callouts, and revision checklist.',
      html: `<h1>Chapter Revision Notes</h1>
<p class="od-subtitle">Subject: Core Concepts &middot; Exam Revision Sheet</p>
<h2>Key Concepts</h2>
<ul><li><strong>Concept A:</strong> Short definition and practical example.</li><li><strong>Concept B:</strong> Short definition and edge cases to remember.</li></ul>
<div class="od-callout"><strong>Key Formula / Rule:</strong> Highlight essential equations or rules here for rapid pre-exam review.</div>`
    },

    /* ---------- PERSONAL (4) ---------- */
    {
      id: 'tpl-resume',
      category: 'Personal',
      title: 'Resume',
      desc: 'Clean ATS-friendly professional resume with summary, experience, skills, and education.',
      featured: true,
      html: `<h1>Aarav Sharma</h1>
<p class="od-subtitle">Product Designer &amp; Frontend Engineer &middot; Mumbai, India &middot; aarav@example.com</p>
<h2>Professional Summary</h2>
<p>Multidisciplinary product builder with 6+ years designing and shipping accessible web applications, design systems, and collaborative workflow tools.</p>
<h2>Experience</h2>
<h3>Senior Product Engineer &mdash; Studio North (2023 &ndash; Present)</h3>
<ul><li>Led browser-first document tooling architecture serving teams across desktop and mobile.</li><li>Improved page load performance and reduced onboarding steps by simplifying navigation.</li></ul>
<h3>Frontend Developer &mdash; PixelCraft (2020 &ndash; 2023)</h3>
<ul><li>Built responsive component libraries and interactive publishing dashboards.</li></ul>
<h2>Skills &amp; Education</h2>
<p><strong>Skills:</strong> HTML5, CSS3, JavaScript, TypeScript, Design Systems, Accessibility (WCAG), PDF &amp; DOCX Tooling.</p>
<p><strong>Education:</strong> B.Tech in Computer Science &middot; University of Mumbai</p>`
    },
    {
      id: 'tpl-cover-letter',
      category: 'Personal',
      title: 'Cover Letter',
      desc: 'Crisp, persuasive application letter tailored to hiring managers.',
      html: `<h1>Cover Letter</h1>
<p class="od-subtitle">12 December 2026 &middot; Application for [Role Title]</p>
<p>Dear Hiring Manager,</p>
<p>I am writing to express my interest in the <strong>[Role Title]</strong> position at <strong>[Company Name]</strong>. Over the past several years, I have focused on building thoughtful, reliable digital products that users enjoy working in every day.</p>
<p>I would welcome the opportunity to discuss how my background aligns with your team's upcoming goals. Thank you for your time and consideration.</p>
<p>Warm regards,<br/><strong>[Your Name]</strong></p>`
    },
    {
      id: 'tpl-daily-planner',
      category: 'Personal',
      title: 'Daily Planner',
      desc: 'Top 3 priorities, hourly schedule table, checklist, and end-of-day reflection.',
      html: `<h1>Daily Focus Planner</h1>
<p class="od-subtitle">Date: 12 December 2026</p>
<h2>Top 3 Priorities</h2>
<ul class="od-checklist"><li><input type="checkbox" /> Finalise client proposal in OpenDocs</li><li><input type="checkbox" /> Review team comments &amp; accept edits</li><li><input type="checkbox" /> Send contract for e-signature via Open Sign</li></ul>
<h2>Schedule</h2>
<table><thead><tr><th>Time</th><th>Focus Block</th></tr></thead><tbody><tr><td>09:30 AM</td><td>Deep work &mdash; writing &amp; design</td></tr><tr><td>01:30 PM</td><td>Team sync &amp; reviews</td></tr><tr><td>04:00 PM</td><td>Wrap-up &amp; next-day plan</td></tr></tbody></table>`
    },
    {
      id: 'tpl-personal-letter',
      category: 'Personal',
      title: 'Personal Letter',
      desc: 'Clean, timeless personal correspondence template with date and sign-off.',
      html: `<h1>Personal Letter</h1>
<p class="od-subtitle">Mumbai &middot; 12 December 2026</p>
<p>Dear [Recipient Name],</p>
<p>I hope this letter finds you well. Write your personal update, thank-you note, or formal request clearly in this spacious single-column layout.</p>
<p>With warm regards,<br/><strong>[Your Name]</strong></p>`
    },
    {
      id: 'tpl-warning-letter',
      category: 'HR',
      title: 'Employee Warning Letter',
      desc: 'Formal written warning documenting policy or performance expectations.',
      html: `<h1>Written Warning Notice</h1>
<p class="od-subtitle">Date: {{date}} &middot; Confidential HR Record</p>
<p><strong>To:</strong> {{name}} ({{designation}})<br/><strong>Company:</strong> {{company}}</p>
<h2>1. Purpose of Notice</h2>
<p>This written warning documents ongoing concerns regarding performance/attendance expectations previously discussed on {{date}}.</p>
<h2>2. Expected Corrective Action</h2>
<ul><li>Meet agreed deliverables and attendance standards immediately.</li><li>Participate in a 30-day review check-in with your reporting manager.</li></ul>
<h2>3. Acknowledgment</h2>
<table><thead><tr><th>Role</th><th>Name</th><th>Signature &amp; Date</th></tr></thead><tbody><tr><td>Employee</td><td>{{name}}</td><td></td></tr><tr><td>HR / Manager</td><td></td><td></td></tr></tbody></table>`
    },
    {
      id: 'tpl-rental-agreement',
      category: 'Legal',
      title: 'Residential Rental Agreement',
      desc: 'Standard lease agreement covering rent, deposit, term and obligations.',
      html: `<h1>Residential Rental Agreement</h1>
<p class="od-subtitle">Executed on {{date}} &middot; Property: {{address}}</p>
<p>This Rental Agreement is entered into between <strong>{{company}}</strong> ("Landlord") and <strong>{{name}}</strong> ("Tenant").</p>
<h2>1. Premises &amp; Term</h2>
<p>The Landlord agrees to lease the residential premises located at <strong>{{address}}</strong> for a fixed term of 11 months commencing on {{date}}.</p>
<h2>2. Rent &amp; Security Deposit</h2>
<table><thead><tr><th>Item</th><th>Amount</th><th>Due Schedule</th></tr></thead><tbody><tr><td>Monthly Rent</td><td>{{amount}}</td><td>5th of every month</td></tr><tr><td>Refundable Security Deposit</td><td>{{amount}}</td><td>Upon execution</td></tr></tbody></table>
<h2>3. Signatures</h2>
<p>Landlord Signature: _______________________ &nbsp;&nbsp; Tenant Signature: _______________________</p>`
    },
    {
      id: 'tpl-thesis',
      category: 'Education',
      title: 'Academic Thesis Outline',
      desc: 'Structured thesis manuscript with abstract, literature review and methodology.',
      html: `<h1>Thesis Title: Investigating Modern Digital Systems</h1>
<p class="od-subtitle">Submitted by {{name}} &middot; {{company}} &middot; {{date}}</p>
<h2>Abstract</h2>
<p>Provide a concise 200-word summary of your research problem, methodology, primary findings, and scholarly contribution.</p>
<h2>1. Introduction</h2>
<p>Establish the research context, problem statement, and primary hypotheses addressed in this thesis.</p>
<h2>2. Literature Review</h2>
<p>Synthesise prior peer-reviewed research and identify the empirical gap your study fills.</p>
<h2>3. Methodology &amp; Data Analysis</h2>
<table><thead><tr><th>Phase</th><th>Method</th><th>Sample / Dataset</th></tr></thead><tbody><tr><td>Phase 1</td><td>Quantitative Baseline</td><td>n = 120</td></tr><tr><td>Phase 2</td><td>Comparative Evaluation</td><td>Controlled cohort</td></tr></tbody></table>
<h2>4. Results &amp; Conclusion</h2>
<p>Summarise empirical findings, limitations, and recommendations for future research.</p>`
    },
    {
      id: 'tpl-lab-report',
      category: 'Education',
      title: 'Scientific Lab Report',
      desc: 'Experiment report with objective, apparatus, observations and conclusion.',
      html: `<h1>Laboratory Experiment Report</h1>
<p class="od-subtitle">Researcher: {{name}} &middot; Institution: {{company}} &middot; Date: {{date}}</p>
<h2>1. Objective</h2>
<p>State the scientific hypothesis and measurable objective of the laboratory experiment.</p>
<h2>2. Apparatus &amp; Materials</h2>
<ul><li>Primary instrument / analytical balance</li><li>Standard reagents and control sample</li></ul>
<h2>3. Observation Table</h2>
<table><thead><tr><th>Trial</th><th>Input Value</th><th>Observed Measurement</th><th>Notes</th></tr></thead><tbody><tr><td>Trial 1</td><td>10.0 mL</td><td>24.2 °C</td><td>Control</td></tr><tr><td>Trial 2</td><td>20.0 mL</td><td>26.8 °C</td><td>Replicate</td></tr></tbody></table>
<h2>4. Conclusion &amp; Error Analysis</h2>
<p>Interpret observed trends, quantify experimental uncertainty, and state whether results support the hypothesis.</p>`
    },
    {
      id: 'tpl-application-letter',
      category: 'Personal',
      title: 'Formal Application Letter',
      desc: 'Clean formal letter for academic, leave, or job applications.',
      html: `<h1>Formal Application Letter</h1>
<p>{{date}}</p>
<p><strong>To,</strong><br/>The Hiring / Admissions Committee<br/>{{company}}<br/>{{address}}</p>
<p><strong>Subject:</strong> Application for {{designation}}</p>
<p>Dear Sir / Madam,</p>
<p>I am writing to formally submit my application for the position of <strong>{{designation}}</strong> at <strong>{{company}}</strong>. With a strong track record of delivery and relevant experience, I am confident in my ability to contribute meaningfully from day one.</p>
<p>Please find my supporting credentials attached for your review. I welcome the opportunity to discuss my candidacy at your convenience.</p>
<p>Sincerely,<br/><strong>{{name}}</strong></p>`
    },
  ];

  root.OpenDocsTemplates = {
    CATEGORIES: ['All', 'Business', 'HR', 'Legal', 'Education', 'Personal'],
    TEMPLATES,
    getById(id) {
      return TEMPLATES.find((t) => t.id === id) || null;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
