(function (root) {
  'use strict';

  const CATEGORIES = [
    { key: 'all', label: 'All Generators (77)' },
    { key: 'payroll', label: 'A. Salary & Payroll (17)' },
    { key: 'letters', label: 'B. Employee Letters (20)' },
    { key: 'forms', label: 'C. HR Forms & Docs (20)' },
    { key: 'recruitment', label: 'D. Recruitment (8)' },
    { key: 'calculators', label: 'E. HR Calculators (12)' },
  ];

  /* =========================================================================
     COMPLETE 77-GENERATOR CATALOG (5 CATEGORIES)
     kind: 'calc' | 'letter' | 'bulk_payslip' | 'payslip'
     ========================================================================= */
  const GENERATORS = [
    // A. SALARY & PAYROLL GENERATORS (17)
    { id: 'payslip-generator', cat: 'payroll', kind: 'payslip', name: 'Payslip Generator', desc: 'Generate a clean branded PDF salary slip with configurable deductions.', classicUrl: '../payslip-generator.html' },
    { id: 'bulk-payslip', cat: 'payroll', kind: 'bulk_payslip', name: 'Bulk Payslip Generator', desc: 'Import CSV employee payroll rows, validate, and export individual PDFs or ZIP.', classicUrl: '../tools/bulk-payslip-generator/index.html' },
    { id: 'salary-slip', cat: 'payroll', kind: 'payslip', name: 'Salary Slip Generator', desc: 'Formatted monthly salary slip with earnings, statutory deductions & net pay.' },
    { id: 'salary-calculator', cat: 'payroll', kind: 'calc', calcType: 'ctc', name: 'Salary Calculator', desc: 'Compute monthly gross, EPF, ESI, PT, TDS estimate & net take-home salary.' },
    { id: 'ctc-calculator', cat: 'payroll', kind: 'calc', calcType: 'ctc', name: 'CTC Calculator', desc: 'Break annual Cost-to-Company into Basic, HRA, allowances & employer PF.' },
    { id: 'inhand-calculator', cat: 'payroll', kind: 'calc', calcType: 'ctc', name: 'In-hand Salary Calculator', desc: 'Estimate monthly in-hand take-home pay under New or Old Indian tax regime.' },
    { id: 'gross-calculator', cat: 'payroll', kind: 'calc', calcType: 'gross', name: 'Gross Salary Calculator', desc: 'Sum Basic, HRA, conveyance, special allowance & recurring allowances.' },
    { id: 'net-calculator', cat: 'payroll', kind: 'calc', calcType: 'ctc', name: 'Net Salary Calculator', desc: 'Calculate net payable after statutory deductions, LOP & reimbursements.' },
    { id: 'overtime-calculator', cat: 'payroll', kind: 'calc', calcType: 'overtime', name: 'Overtime Calculator', desc: 'Calculate overtime payout from monthly salary, hours & overtime multiplier.' },
    { id: 'arrears-calculator', cat: 'payroll', kind: 'calc', calcType: 'arrears', name: 'Arrears Calculator', desc: 'Compute retroactive salary arrears across revised months.' },
    { id: 'bonus-calculator', cat: 'payroll', kind: 'calc', calcType: 'bonus', name: 'Bonus Calculator', desc: 'Calculate statutory or performance bonus from base wages & percentage.' },
    { id: 'gratuity-calculator', cat: 'payroll', kind: 'calc', calcType: 'gratuity', name: 'Gratuity Calculator', desc: 'Estimate Indian Gratuity using (15/26) × Last Drawn Basic+DA × Years.' },
    { id: 'leave-encashment-calc', cat: 'payroll', kind: 'calc', calcType: 'encash', name: 'Leave Encashment Calculator', desc: 'Compute encashable leave payout based on daily wage & unavailed days.' },
    { id: 'fnf-calculator', cat: 'payroll', kind: 'calc', calcType: 'fnf', name: 'Full & Final Settlement Calculator', desc: 'Combine worked days pay, leave encashment, gratuity, bonus & recoveries.' },
    { id: 'notice-salary-calc', cat: 'payroll', kind: 'calc', calcType: 'notice_pay', name: 'Notice Period Salary Calculator', desc: 'Calculate notice buyout or recovery amount for shortfall days.' },
    { id: 'increment-calculator', cat: 'payroll', kind: 'calc', calcType: 'increment', name: 'Salary Increment Calculator', desc: 'Compute revised CTC, monthly raise & increment percentage.' },
    { id: 'payroll-summary', cat: 'payroll', kind: 'letter', tplKey: 'payroll_summary', name: 'Payroll Summary Generator', desc: 'Generate a printable monthly payroll summary statement for finance review.' },

    // B. EMPLOYEE LETTER GENERATORS (20)
    { id: 'offer-letter', cat: 'letters', kind: 'letter', tplKey: 'offer', name: 'Offer Letter Generator', desc: 'Formal job offer letter with role, CTC, joining date & acceptance line.' },
    { id: 'appointment-letter', cat: 'letters', kind: 'letter', tplKey: 'appointment', name: 'Appointment Letter Generator', desc: 'Detailed appointment letter covering probation, notice period & policies.' },
    { id: 'employment-agreement', cat: 'letters', kind: 'letter', tplKey: 'agreement', name: 'Employment Agreement Generator', desc: 'Standard employment contract draft ready for Open Sign eSignature.' },
    { id: 'experience-letter', cat: 'letters', kind: 'letter', tplKey: 'experience', name: 'Experience Letter Generator', desc: 'Certify employment tenure, designation & professional conduct.' },
    { id: 'relieving-letter', cat: 'letters', kind: 'letter', tplKey: 'relieving', name: 'Relieving Letter Generator', desc: 'Confirm last working day and formal release from duties.' },
    { id: 'resignation-acceptance', cat: 'letters', kind: 'letter', tplKey: 'resignation_acc', name: 'Resignation Acceptance Letter Generator', desc: 'Acknowledge resignation and confirm notice period & handover date.' },
    { id: 'salary-revision-letter', cat: 'letters', kind: 'letter', tplKey: 'salary_rev', name: 'Salary Revision Letter Generator', desc: 'Communicate updated compensation effective date and revised CTC.' },
    { id: 'promotion-letter', cat: 'letters', kind: 'letter', tplKey: 'promotion', name: 'Promotion Letter Generator', desc: 'Announce elevated title, reporting line and revised pay.' },
    { id: 'increment-letter', cat: 'letters', kind: 'letter', tplKey: 'increment', name: 'Increment Letter Generator', desc: 'Annual appraisal increment confirmation with revised annual package.' },
    { id: 'warning-letter', cat: 'letters', kind: 'letter', tplKey: 'warning', name: 'Warning Letter Generator', desc: 'Formal written disciplinary warning detailing expectations & timeline.' },
    { id: 'show-cause-notice', cat: 'letters', kind: 'letter', tplKey: 'show_cause', name: 'Show Cause Notice Generator', desc: 'Issue formal show cause notice requesting written explanation.' },
    { id: 'termination-letter', cat: 'letters', kind: 'letter', tplKey: 'termination', name: 'Termination Letter Generator', desc: 'Formal employment termination notice with F&F and asset return terms.' },
    { id: 'probation-confirmation', cat: 'letters', kind: 'letter', tplKey: 'probation_conf', name: 'Probation Confirmation Letter Generator', desc: 'Confirm successful completion of probation and permanent status.' },
    { id: 'probation-extension', cat: 'letters', kind: 'letter', tplKey: 'probation_ext', name: 'Probation Extension Letter Generator', desc: 'Communicate extended probation duration and key review goals.' },
    { id: 'transfer-letter', cat: 'letters', kind: 'letter', tplKey: 'transfer', name: 'Transfer Letter Generator', desc: 'Formal department or office location transfer notification.' },
    { id: 'employee-verification', cat: 'letters', kind: 'letter', tplKey: 'verification', name: 'Employee Verification Letter Generator', desc: 'Confirm active employment for banking, visa or landlord checks.' },
    { id: 'employment-certificate', cat: 'letters', kind: 'letter', tplKey: 'certificate', name: 'Employment Certificate Generator', desc: 'Official certificate confirming current role and joining date.' },
    { id: 'noc-letter', cat: 'letters', kind: 'letter', tplKey: 'noc', name: 'No Objection Certificate Generator', desc: 'Issue company NOC for visa, higher studies or travel.' },
    { id: 'internship-offer', cat: 'letters', kind: 'letter', tplKey: 'intern_offer', name: 'Internship Offer Letter Generator', desc: 'Internship offer detailing stipend, duration & mentor.' },
    { id: 'internship-completion', cat: 'letters', kind: 'letter', tplKey: 'intern_comp', name: 'Internship Completion Certificate Generator', desc: 'Certify successful internship completion & project contribution.' },

    // C. HR FORMS & DOCUMENT GENERATORS (20)
    { id: 'emp-info-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Employee Information Form', desc: 'Collect personal, emergency contact, bank & statutory details.' },
    { id: 'emp-joining-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Employee Joining Form', desc: 'Day-1 onboarding data collection and document submission checklist.' },
    { id: 'emp-exit-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Employee Exit Form', desc: 'Structured exit declaration with final contact & F&F details.' },
    { id: 'emp-clearance-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Employee Clearance Form', desc: 'No-dues sign-off sheet across IT, Finance, Admin & Manager.' },
    { id: 'leave-app-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Leave Application Form', desc: 'Printable leave application with dates, category & handover note.' },
    { id: 'leave-approval-letter', cat: 'forms', kind: 'letter', tplKey: 'leave_approval', name: 'Leave Approval Letter', desc: 'Written confirmation of approved leave dates & return schedule.' },
    { id: 'att-correction-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Attendance Correction Form', desc: 'Missing punch & attendance regularisation request form.' },
    { id: 'ot-approval-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Overtime Approval Form', desc: 'Manager pre-approval record for scheduled overtime hours.' },
    { id: 'reimbursement-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Reimbursement Form', desc: 'Itemised employee expense reimbursement claim sheet.' },
    { id: 'expense-claim-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Expense Claim Form', desc: 'Travel, meal and business expense voucher for accounts.' },
    { id: 'asset-handover-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Employee Asset Handover Form', desc: 'Track laptop, ID badge, SIM and accessories issued or returned.' },
    { id: 'nda-generator', cat: 'forms', kind: 'letter', tplKey: 'nda', name: 'NDA Generator', desc: 'Employee confidentiality and non-disclosure agreement draft.' },
    { id: 'company-policy-gen', cat: 'forms', kind: 'letter', tplKey: 'policy', name: 'Company Policy Generator', desc: 'Structured workplace, leave, WFH or IT security policy document.' },
    { id: 'hr-handbook-gen', cat: 'forms', kind: 'letter', tplKey: 'handbook', name: 'HR Handbook Generator', desc: 'Concise employee handbook outline covering conduct & benefits.' },
    { id: 'emp-id-card', cat: 'forms', kind: 'letter', tplKey: 'id_card', name: 'Employee ID Card Generator', desc: 'Printable employee ID card layout with code, department & blood group.' },
    { id: 'emp-warning-notice', cat: 'forms', kind: 'letter', tplKey: 'warning', name: 'Employee Warning Notice', desc: 'Structured HR incident & corrective action notice.' },
    { id: 'perf-appraisal-form', cat: 'forms', kind: 'letter', tplKey: 'appraisal_form', name: 'Performance Appraisal Form', desc: 'KPI, KRA, competency ratings & manager summary sheet.' },
    { id: 'pip-generator', cat: 'forms', kind: 'letter', tplKey: 'pip', name: 'Performance Improvement Plan', desc: '30/60/90-day structured PIP with measurable milestones.' },
    { id: 'exit-interview-form', cat: 'forms', kind: 'letter', tplKey: 'form_generic', name: 'Exit Interview Form', desc: 'Structured exit feedback questionnaire for departing staff.' },
    { id: 'emp-undertaking', cat: 'forms', kind: 'letter', tplKey: 'undertaking', name: 'Employee Undertaking Generator', desc: 'Signed employee declaration for company assets or training bond.' },

    // D. RECRUITMENT GENERATORS (8)
    { id: 'jd-generator', cat: 'recruitment', kind: 'letter', tplKey: 'jd', name: 'Job Description Generator', desc: 'Role overview, responsibilities, required skills & qualifications.' },
    { id: 'job-offer-gen', cat: 'recruitment', kind: 'letter', tplKey: 'offer', name: 'Job Offer Generator', desc: 'Concise candidate job offer summary & compensation breakdown.' },
    { id: 'interview-eval-form', cat: 'recruitment', kind: 'letter', tplKey: 'interview_eval', name: 'Interview Evaluation Form', desc: 'Structured candidate scorecard covering technical & culture fit.' },
    { id: 'candidate-assessment', cat: 'recruitment', kind: 'letter', tplKey: 'interview_eval', name: 'Candidate Assessment Form', desc: 'Skill grading sheet and hiring panel recommendation.' },
    { id: 'interview-invite', cat: 'recruitment', kind: 'letter', tplKey: 'interview_invite', name: 'Interview Invitation Letter', desc: 'Formal interview schedule, location/link & panel details.' },
    { id: 'candidate-rejection', cat: 'recruitment', kind: 'letter', tplKey: 'rejection', name: 'Candidate Rejection Letter', desc: 'Respectful post-interview update thanking the applicant.' },
    { id: 'recruitment-req', cat: 'recruitment', kind: 'letter', tplKey: 'form_generic', name: 'Recruitment Requisition Form', desc: 'Internal headcount request with budget & target joining date.' },
    { id: 'intern-jd-gen', cat: 'recruitment', kind: 'letter', tplKey: 'jd', name: 'Internship Job Description Generator', desc: 'Internship role scope, learning outcomes & stipend details.' },

    // E. HR CALCULATORS (12)
    { id: 'notice-period-calc', cat: 'calculators', kind: 'calc', calcType: 'notice_days', name: 'Notice Period Calculator', desc: 'Compute exact Last Working Day from resignation date & notice days.' },
    { id: 'leave-balance-calc', cat: 'calculators', kind: 'calc', calcType: 'leave_bal', name: 'Leave Balance Calculator', desc: 'Calculate accrued, availed, carry-forward & remaining leave balance.' },
    { id: 'att-pct-calc', cat: 'calculators', kind: 'calc', calcType: 'att_pct', name: 'Attendance Percentage Calculator', desc: 'Compute attendance rate from working days & present days.' },
    { id: 'attrition-calc', cat: 'calculators', kind: 'calc', calcType: 'attrition', name: 'Employee Attrition Calculator', desc: 'Calculate attrition rate from exits & average period headcount.' },
    { id: 'turnover-calc', cat: 'calculators', kind: 'calc', calcType: 'attrition', name: 'Employee Turnover Calculator', desc: 'Measure annualised workforce turnover percentage.' },
    { id: 'absenteeism-calc', cat: 'calculators', kind: 'calc', calcType: 'absent', name: 'Absenteeism Calculator', desc: 'Calculate unplanned absenteeism percentage across scheduled days.' },
    { id: 'working-days-calc', cat: 'calculators', kind: 'calc', calcType: 'work_days', name: 'Working Days Calculator', desc: 'Count business working days between two dates excluding weekends & holidays.' },
    { id: 'experience-calc', cat: 'calculators', kind: 'calc', calcType: 'tenure', name: 'Experience Calculator', desc: 'Compute total work experience in years, months and days.' },
    { id: 'tenure-calc', cat: 'calculators', kind: 'calc', calcType: 'tenure', name: 'Tenure Calculator', desc: 'Calculate exact employee tenure from joining date to reference date.' },
    { id: 'shift-hours-calc', cat: 'calculators', kind: 'calc', calcType: 'shift_hrs', name: 'Shift Hours Calculator', desc: 'Compute net payable shift duration excluding break minutes.' },
    { id: 'cost-per-hire-calc', cat: 'calculators', kind: 'calc', calcType: 'cph', name: 'Cost Per Hire Calculator', desc: 'Calculate average recruiting spend divided by total hires.' },
    { id: 'training-cost-calc', cat: 'calculators', kind: 'calc', calcType: 'train_cost', name: 'Training Cost Calculator', desc: 'Estimate total and per-employee training programme investment.' },
  ];

  /* =========================================================================
     TEMPLATE BODY COMPOSER FOR LETTERS & HR FORMS
     ========================================================================= */
  function buildTemplateText(gen, f, ws) {
    const org = ws?.orgName || 'Organisation';
    const emp = f.employeeName || '[Employee Name]';
    const code = f.employeeCode || 'EMP-001';
    const role = f.designation || '[Designation]';
    const dept = f.department || '[Department]';
    const dt = f.effectiveDate || ws?.today || new Date().toISOString().slice(0, 10);
    const ctc = f.amount ? `${ws?.payrollConfig?.currencySymbol || '₹'}${Number(f.amount).toLocaleString('en-IN')}` : '[Amount / CTC]';
    const notes = f.customNotes ? `\nAdditional Details:\n${f.customNotes}` : '';

    switch (gen.tplKey) {
      case 'offer':
        return `Dear ${emp},\n\nWe are pleased to offer you the position of ${role} in the ${dept} department at ${org}.\n\nKey Terms of Offer:\n- Designation: ${role}\n- Department: ${dept}\n- Proposed Date of Joining: ${dt}\n- Annual Compensation (CTC): ${ctc}\n- Work Location: ${f.location || 'Office / Hybrid'}\n\nPlease sign and return a copy of this letter to confirm your acceptance.${notes}\n\nWe look forward to welcoming you to ${org}.`;
      case 'appointment':
        return `Dear ${emp},\n\nFurther to your acceptance of our offer, we are pleased to formally appoint you as ${role} (${dept}) at ${org} with effect from ${dt}.\n\n1. Compensation: Your annual CTC will be ${ctc}, payable monthly after applicable statutory deductions.\n2. Probation: You will be on probation for 3 months from your joining date.\n3. Notice Period: Either party may terminate employment with 30 days' written notice post-confirmation.\n4. Confidentiality: You agree to safeguard all proprietary company and client information.${notes}`;
      case 'agreement':
        return `EMPLOYMENT AGREEMENT\n\nThis Employment Agreement is entered into on ${dt} between ${org} ("Employer") and ${emp} ("Employee", ID: ${code}).\n\n1. Position & Duties: Employee is engaged as ${role} in ${dept}.\n2. Remuneration: Annual gross CTC of ${ctc}.\n3. Working Hours & Leave: Governed by ${org}'s HR & Leave Policy.\n4. Intellectual Property & Non-Disclosure: All work product created during employment belongs exclusively to ${org}.${notes}`;
      case 'experience':
        return `TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that ${emp} (Employee ID: ${code}) was employed with ${org} as ${role} in the ${dept} department from ${f.startDate || '[Joining Date]'} to ${dt}.\n\nDuring their tenure with us, ${emp} demonstrated professionalism, diligence and strong contribution to their team.${notes}\n\nWe wish them continued success in all future endeavours.`;
      case 'relieving':
        return `Dear ${emp},\n\nWith reference to your resignation, we confirm that you have been formally relieved from your duties as ${role} (${dept}) at ${org} effective close of business on ${dt}.\n\nAll handover formalities and clearances have been noted. Your Full & Final settlement will be processed in accordance with company policy.${notes}\n\nWe thank you for your contributions and wish you all the best.`;
      case 'resignation_acc':
        return `Dear ${emp},\n\nWe acknowledge receipt of your resignation from the position of ${role} (${dept}) at ${org}.\n\nYour resignation has been accepted, and your Last Working Day is confirmed as ${dt}. Please complete all knowledge transfer and asset clearance formalities prior to your relieving date.${notes}`;
      case 'salary_rev':
      case 'increment':
        return `Dear ${emp} (${code}),\n\nIn recognition of your performance and contribution in the ${dept} department, we are pleased to inform you that your annual compensation (CTC) has been revised to ${ctc}, effective ${dt}.\n\nAll other terms and conditions of your employment remain unchanged.${notes}\n\nCongratulations and thank you for your dedication to ${org}.`;
      case 'promotion':
        return `Dear ${emp} (${code}),\n\nWe are delighted to inform you of your promotion to the position of ${role} in the ${dept} department at ${org}, effective ${dt}.\n\nIn connection with this new role, your revised annual compensation will be ${ctc}.${notes}\n\nCongratulations on this well-earned milestone.`;
      case 'warning':
        return `CONFIDENTIAL — WRITTEN WARNING\n\nDear ${emp} (${code}),\n\nThis letter serves as a formal written warning regarding workplace conduct / performance expectations in the ${dept} department as discussed on ${dt}.\n\nRequired Corrective Action:\n${f.customNotes || 'Please ensure consistent adherence to company attendance, quality, and conduct standards over the next 30 days.'}\n\nFailure to demonstrate sustained improvement may result in further disciplinary action.`;
      case 'show_cause':
        return `SHOW CAUSE NOTICE\n\nDear ${emp} (${code}),\n\nIt has been brought to management's attention on ${dt} that an incident requiring formal clarification occurred in ${dept}.\n\nDetails:\n${f.customNotes || '[Specify incident details and dates]'}\n\nYou are hereby requested to submit a written explanation within 48 hours of receiving this notice.`;
      case 'termination':
        return `NOTICE OF TERMINATION OF EMPLOYMENT\n\nDear ${emp} (${code}),\n\nThis letter confirms that your employment as ${role} with ${org} will stand terminated effective ${dt}.\n\nPlease return all company assets, ID cards and access credentials on or before your final day. Full & Final settlement will be processed per policy.${notes}`;
      case 'probation_conf':
        return `Dear ${emp} (${code}),\n\nWe are pleased to confirm that you have successfully completed your probationary period as ${role} (${dept}) at ${org}. Your employment is confirmed as permanent effective ${dt}.${notes}`;
      case 'probation_ext':
        return `Dear ${emp} (${code}),\n\nFollowing your recent probation review, ${org} has decided to extend your probationary period until ${dt} to provide additional time to achieve role benchmarks in ${dept}.${notes}`;
      case 'transfer':
        return `Dear ${emp} (${code}),\n\nYou are hereby informed of your transfer to ${dept} (${f.location || 'New Office Location'}) as ${role}, effective ${dt}. All continuity of service and benefits remain intact.${notes}`;
      case 'verification':
      case 'certificate':
        return `TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that ${emp} (Employee ID: ${code}) is a bonafide full-time employee of ${org}, currently serving as ${role} in the ${dept} department since ${f.startDate || '[Joining Date]'}.\n\nThis certificate is issued upon request as of ${dt}.${notes}`;
      case 'noc':
        return `NO OBJECTION CERTIFICATE\n\nThis is to certify that ${emp} (Employee ID: ${code}), working as ${role} at ${org}, has been granted No Objection by the company for the stated purpose effective ${dt}.\n\n${f.customNotes || 'Purpose: Personal travel / passport / higher education application.'}`;
      case 'intern_offer':
        return `Dear ${emp},\n\nWe are pleased to offer you an internship as ${role} in the ${dept} team at ${org}, commencing ${dt}.\n\n- Monthly Stipend: ${ctc}\n- Duration: 3 Months (configurable)${notes}`;
      case 'intern_comp':
        return `INTERNSHIP COMPLETION CERTIFICATE\n\nThis certifies that ${emp} successfully completed an internship with ${org} in the ${dept} department as ${role} from ${f.startDate || '[Start Date]'} to ${dt}.${notes}`;
      case 'leave_approval':
        return `Dear ${emp} (${code}),\n\nYour leave request for ${dept} starting ${dt} has been approved.\n\nDetails:\n${f.customNotes || 'Please ensure handovers are shared with your manager before proceeding on leave.'}`;
      case 'nda':
        return `NON-DISCLOSURE & CONFIDENTIALITY AGREEMENT\n\nExecuted on ${dt} between ${org} and ${emp} (${role}).\n\n1. Confidential Information includes source code, client lists, financial data, pricing, and HR records.\n2. Obligations survive termination of employment.\n3. Return of all documents and digital copies is mandatory upon exit.${notes}`;
      case 'policy':
      case 'handbook':
        return `${gen.name.replace(' Generator', '').toUpperCase()} — ${org}\nEffective Date: ${dt}\n\n1. Purpose & Scope: Applies to all employees and contractors of ${org}.\n2. Standards & Guidelines:\n${f.customNotes || '- Standard working hours, attendance ethics & leave guidelines\n- Workplace respect, data privacy & IT security\n- Expense reimbursement & grievance escalation process'}`;
      case 'id_card':
        return `EMPLOYEE IDENTITY CARD\n\nOrganisation: ${org}\nFull Name: ${emp}\nEmployee ID: ${code}\nDesignation: ${role}\nDepartment: ${dept}\nIssue Date: ${dt}\nEmergency / Notes: ${f.customNotes || 'Blood Group: O+ | Valid while employed with ' + org}`;
      case 'appraisal_form':
      case 'pip':
        return `${gen.name.toUpperCase()}\n\nEmployee: ${emp} (${code}) | Role: ${role} | Dept: ${dept} | Review Date: ${dt}\n\nKey Objectives, Ratings & Action Plan:\n${f.customNotes || '1. Core Deliverable Quality — Target: 95%\n2. Ownership & Communication — Target: On-time updates\n3. Review Checkpoint: 30 / 60 / 90 days'}`;
      case 'undertaking':
        return `EMPLOYEE UNDERTAKING\n\nI, ${emp} (Employee ID: ${code}, ${role}), hereby acknowledge and undertake to abide by the policies and asset custody terms of ${org} as of ${dt}.${notes}`;
      case 'jd':
        return `JOB DESCRIPTION — ${role.toUpperCase()}\nDepartment: ${dept} | Location: ${f.location || 'Hybrid / On-site'} | Posted: ${dt}\n\nAbout ${org}:\nJoin our growing ${dept} team.\n\nKey Responsibilities:\n- Own core ${dept} deliverables and collaborate across teams\n- Maintain high quality documentation and execution standards\n\nQualifications & Details:\n${f.customNotes || '- Relevant experience in ' + role + '\n- Strong communication and problem-solving skills'}`;
      case 'interview_eval':
        return `CANDIDATE EVALUATION FORM\n\nCandidate: ${emp} | Role: ${role} | Department: ${dept} | Interview Date: ${dt}\n\nEvaluation Criteria (1–5 Scale):\n- Role / Technical Competence: [  / 5 ]\n- Problem Solving: [  / 5 ]\n- Communication & Team Fit: [  / 5 ]\n\nPanel Notes & Recommendation:\n${f.customNotes || 'Overall recommendation: [Shortlist / Hold / Reject]'}`;
      case 'interview_invite':
        return `Dear ${emp},\n\nThank you for applying for the ${role} opening at ${org}. We would like to invite you for an interview on ${dt}.\n\nDetails:\n${f.customNotes || 'Mode: Video / In-office | Duration: 45 minutes'}\n\nPlease reply to confirm your availability.`;
      case 'rejection':
        return `Dear ${emp},\n\nThank you for taking the time to interview for the ${role} position at ${org}. While we were impressed by your background, we have decided to move forward with another candidate at this time.\n\nWe appreciate your interest in ${org} and wish you every success.${notes}`;
      case 'payroll_summary':
        return `MONTHLY PAYROLL SUMMARY STATEMENT — ${org}\nPeriod / Date: ${dt}\nActive Employees: ${(ws?.employees || []).length}\nLatest Run Net Disbursal: ${ws?.payrollRuns?.[0] ? (ws.payrollConfig?.currencySymbol || '₹') + ws.payrollRuns[0].totalNet.toLocaleString('en-IN') : ctc}${notes}`;
      default:
        return `${gen.name.toUpperCase()} — ${org}\n\nEmployee: ${emp} (${code})\nDesignation: ${role} | Department: ${dept}\nDate: ${dt}\n\nForm Details:\n${f.customNotes || '- Verified By:\n- Manager Remarks:\n- HR Remarks:'}`;
    }
  }

  /* =========================================================================
     LIVE CALCULATOR DEFINITIONS FOR ALL 29 CALCULATORS
     ========================================================================= */
  function getCalcSpec(calcType, ws) {
    const sym = ws?.payrollConfig?.currencySymbol || '₹';
    const money = (n) => `${sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

    const specs = {
      ctc: {
        fields: [
          { id: 'ctc', label: `Annual CTC (${sym})`, type: 'number', val: 1200000 },
          { id: 'lop', label: 'LOP Days (this month)', type: 'number', val: 0 },
          { id: 'bonus', label: `Monthly Bonus / Reimb (${sym})`, type: 'number', val: 0 },
          { id: 'regime', label: 'Indian Tax Regime', type: 'select', options: ['new', 'old'], val: ws?.payrollConfig?.regime || 'new' },
        ],
        compute: (v) => {
          const cfg = { ...(ws?.payrollConfig || root.OrbitEngine.createDefaultPayrollConfig()), regime: v.regime || 'new' };
          const s = root.OrbitEngine.calculateSalary({ annualCtc: Number(v.ctc) || 0 }, cfg, { lopDays: Number(v.lop) || 0, bonus: Number(v.bonus) || 0 });
          return [
            ['Monthly Gross Pay', money(s.grossPay)],
            ['Basic / HRA / Special', `${money(s.earnings.basic)} / ${money(s.earnings.hra)} / ${money(s.earnings.special)}`],
            ['EPF (Employee + Employer)', `${money(s.deductions.epf)} + ${money(s.employerContributions.epf)}`],
            ['ESI + Professional Tax', `${money(s.deductions.esi)} + ${money(s.deductions.pt)}`],
            ['Estimated Monthly TDS', money(s.deductions.tds)],
            ['Estimated Monthly In-Hand Net Pay', money(s.netPay), true],
          ];
        },
        note: 'Estimate based on configured FY statutory rules. Verify statutory compliance before filing.',
      },
      gross: {
        fields: [
          { id: 'basic', label: `Monthly Basic (${sym})`, type: 'number', val: 35000 },
          { id: 'hra', label: `HRA (${sym})`, type: 'number', val: 14000 },
          { id: 'conv', label: `Conveyance (${sym})`, type: 'number', val: 1600 },
          { id: 'spec', label: `Special Allowance (${sym})`, type: 'number', val: 19400 },
        ],
        compute: (v) => {
          const m = (Number(v.basic) || 0) + (Number(v.hra) || 0) + (Number(v.conv) || 0) + (Number(v.spec) || 0);
          return [['Monthly Gross Salary', money(m), true], ['Annual Gross Salary', money(m * 12)]];
        },
      },
      overtime: {
        fields: [
          { id: 'sal', label: `Monthly Salary (${sym})`, type: 'number', val: 45000 },
          { id: 'hrs', label: 'Overtime Hours', type: 'number', val: 12 },
          { id: 'mult', label: 'Overtime Multiplier (e.g. 1.5 or 2)', type: 'number', val: 2 },
        ],
        compute: (v) => {
          const hrRate = (Number(v.sal) || 0) / 240;
          const pay = hrRate * (Number(v.hrs) || 0) * (Number(v.mult) || 1.5);
          return [['Base Hourly Rate', money(hrRate)], ['Total Overtime Payout', money(pay), true]];
        },
      },
      arrears: {
        fields: [
          { id: 'oldSal', label: `Old Monthly Gross (${sym})`, type: 'number', val: 50000 },
          { id: 'newSal', label: `Revised Monthly Gross (${sym})`, type: 'number', val: 58000 },
          { id: 'months', label: 'Arrear Months', type: 'number', val: 3 },
        ],
        compute: (v) => {
          const diff = Math.max(0, (Number(v.newSal) || 0) - (Number(v.oldSal) || 0));
          return [['Monthly Difference', money(diff)], ['Total Gross Arrears', money(diff * (Number(v.months) || 0)), true]];
        },
      },
      bonus: {
        fields: [
          { id: 'base', label: `Annual Basic / Eligible Wage (${sym})`, type: 'number', val: 360000 },
          { id: 'pct', label: 'Bonus Percentage (%)', type: 'number', val: 8.33 },
        ],
        compute: (v) => {
          const amt = (Number(v.base) || 0) * ((Number(v.pct) || 0) / 100);
          return [['Bonus Rate', `${v.pct}%`], ['Calculated Bonus Payout', money(amt), true]];
        },
      },
      gratuity: {
        fields: [
          { id: 'basic', label: `Last Drawn Monthly Basic + DA (${sym})`, type: 'number', val: 45000 },
          { id: 'years', label: 'Completed Years of Service', type: 'number', val: 6 },
        ],
        compute: (v) => {
          const yrs = Number(v.years) || 0;
          const grat = (15 / 26) * (Number(v.basic) || 0) * yrs;
          return [['Statutory Eligibility', yrs >= 5 ? 'Eligible (5+ years)' : 'Below 5-year threshold (Estimate)'], ['Estimated Gratuity Amount', money(grat), true]];
        },
        note: 'Formula: (15 / 26) × Last Drawn Basic+DA × Completed Years (Payment of Gratuity Act estimate).',
      },
      encash: {
        fields: [
          { id: 'sal', label: `Monthly Basic / Salary (${sym})`, type: 'number', val: 45000 },
          { id: 'days', label: 'Encashable Leave Days', type: 'number', val: 15 },
        ],
        compute: (v) => {
          const daily = (Number(v.sal) || 0) / 30;
          return [['Daily Rate', money(daily)], ['Leave Encashment Payout', money(daily * (Number(v.days) || 0)), true]];
        },
      },
      fnf: {
        fields: [
          { id: 'sal', label: `Monthly Gross (${sym})`, type: 'number', val: 60000 },
          { id: 'worked', label: 'Final Month Worked Days', type: 'number', val: 18 },
          { id: 'encash', label: 'Encashable Leave Days', type: 'number', val: 10 },
          { id: 'ded', label: `Recoveries / Notice Buyout (${sym})`, type: 'number', val: 0 },
        ],
        compute: (v) => {
          const daily = (Number(v.sal) || 0) / 30;
          const wPay = daily * (Number(v.worked) || 0);
          const lPay = daily * (Number(v.encash) || 0);
          const net = Math.max(0, wPay + lPay - (Number(v.ded) || 0));
          return [['Final Month Worked Pay', money(wPay)], ['Leave Encashment', money(lPay)], ['Estimated Net F&F Settlement', money(net), true]];
        },
      },
      notice_pay: {
        fields: [
          { id: 'sal', label: `Monthly Gross / Basic (${sym})`, type: 'number', val: 60000 },
          { id: 'short', label: 'Shortfall Notice Days', type: 'number', val: 20 },
        ],
        compute: (v) => {
          const amt = ((Number(v.sal) || 0) / 30) * (Number(v.short) || 0);
          return [['Per-Day Notice Rate', money((Number(v.sal) || 0) / 30)], ['Notice Pay / Buyout Amount', money(amt), true]];
        },
      },
      increment: {
        fields: [
          { id: 'cur', label: `Current Annual CTC (${sym})`, type: 'number', val: 1000000 },
          { id: 'pct', label: 'Increment Percentage (%)', type: 'number', val: 12 },
        ],
        compute: (v) => {
          const raise = (Number(v.cur) || 0) * ((Number(v.pct) || 0) / 100);
          const rev = (Number(v.cur) || 0) + raise;
          return [['Annual Hike', money(raise)], ['Monthly Increase', money(raise / 12)], ['Revised Annual CTC', money(rev), true]];
        },
      },
      notice_days: {
        fields: [
          { id: 'resign', label: 'Resignation Date', type: 'date', val: root.OrbitEngine.todayIso() },
          { id: 'days', label: 'Notice Period (Days)', type: 'number', val: 30 },
        ],
        compute: (v) => {
          const d = new Date((v.resign || root.OrbitEngine.todayIso()) + 'T00:00:00');
          d.setDate(d.getDate() + Math.max(0, Number(v.days) || 0));
          return [['Notice Duration', `${v.days} calendar days`], ['Estimated Last Working Day', d.toISOString().slice(0, 10), true]];
        },
      },
      leave_bal: {
        fields: [
          { id: 'open', label: 'Opening / Carry Forward Days', type: 'number', val: 4 },
          { id: 'acc', label: 'Accrued This Year', type: 'number', val: 14 },
          { id: 'used', label: 'Availed / Approved Days', type: 'number', val: 6 },
        ],
        compute: (v) => {
          const bal = (Number(v.open) || 0) + (Number(v.acc) || 0) - (Number(v.used) || 0);
          return [['Total Entitled', `${(Number(v.open) || 0) + (Number(v.acc) || 0)} days`], ['Remaining Leave Balance', `${bal.toFixed(1)} days`, true]];
        },
      },
      att_pct: {
        fields: [
          { id: 'work', label: 'Total Working Days', type: 'number', val: 22 },
          { id: 'pres', label: 'Days Present', type: 'number', val: 20 },
        ],
        compute: (v) => {
          const pct = Number(v.work) > 0 ? ((Number(v.pres) || 0) / Number(v.work)) * 100 : 0;
          return [['Days Absent', `${Math.max(0, (Number(v.work) || 0) - (Number(v.pres) || 0))} days`], ['Attendance Percentage', `${pct.toFixed(1)}%`, true]];
        },
      },
      attrition: {
        fields: [
          { id: 'start', label: 'Starting Headcount', type: 'number', val: 50 },
          { id: 'end', label: 'Ending Headcount', type: 'number', val: 54 },
          { id: 'exits', label: 'Employees Exited in Period', type: 'number', val: 4 },
        ],
        compute: (v) => {
          const avg = ((Number(v.start) || 0) + (Number(v.end) || 0)) / 2;
          const rate = avg > 0 ? ((Number(v.exits) || 0) / avg) * 100 : 0;
          return [['Average Headcount', avg.toFixed(1)], ['Attrition / Turnover Rate', `${rate.toFixed(2)}%`, true]];
        },
      },
      absent: {
        fields: [
          { id: 'sched', label: 'Total Scheduled Employee-Days', type: 'number', val: 440 },
          { id: 'unpl', label: 'Unplanned Absent Days', type: 'number', val: 14 },
        ],
        compute: (v) => {
          const r = Number(v.sched) > 0 ? ((Number(v.unpl) || 0) / Number(v.sched)) * 100 : 0;
          return [['Absenteeism Rate', `${r.toFixed(2)}%`, true]];
        },
      },
      work_days: {
        fields: [
          { id: 'from', label: 'Start Date', type: 'date', val: '2026-12-01' },
          { id: 'to', label: 'End Date', type: 'date', val: '2026-12-31' },
          { id: 'hols', label: 'Public Holidays in Range', type: 'number', val: 1 },
        ],
        compute: (v) => {
          let d = new Date((v.from || '2026-12-01') + 'T00:00:00');
          const end = new Date((v.to || '2026-12-31') + 'T00:00:00');
          let wk = 0;
          while (d <= end) {
            if (d.getDay() !== 0 && d.getDay() !== 6) wk++;
            d.setDate(d.getDate() + 1);
          }
          return [['Weekdays (Mon–Fri)', `${wk} days`], ['Net Working Days', `${Math.max(0, wk - (Number(v.hols) || 0))} days`, true]];
        },
      },
      tenure: {
        fields: [
          { id: 'join', label: 'Start / Joining Date', type: 'date', val: '2023-06-15' },
          { id: 'end', label: 'End / Reference Date', type: 'date', val: root.OrbitEngine.todayIso() },
        ],
        compute: (v) => {
          const s = new Date((v.join || '2023-06-15') + 'T00:00:00');
          const e = new Date((v.end || root.OrbitEngine.todayIso()) + 'T00:00:00');
          const totalDays = Math.max(0, Math.round((e - s) / 86400000));
          const yrs = Math.floor(totalDays / 365);
          const mos = Math.floor((totalDays % 365) / 30);
          const rem = (totalDays % 365) % 30;
          return [['Total Calendar Days', `${totalDays} days`], ['Calculated Tenure / Experience', `${yrs} yrs, ${mos} mos, ${rem} days`, true]];
        },
      },
      shift_hrs: {
        fields: [
          { id: 'start', label: 'Shift Start (HH:MM)', type: 'time', val: '09:30' },
          { id: 'end', label: 'Shift End (HH:MM)', type: 'time', val: '18:30' },
          { id: 'brk', label: 'Break Duration (Mins)', type: 'number', val: 45 },
        ],
        compute: (v) => {
          const [h1, m1] = String(v.start || '09:30').split(':').map(Number);
          const [h2, m2] = String(v.end || '18:30').split(':').map(Number);
          let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
          if (diff < 0) diff += 1440;
          const net = Math.max(0, diff - (Number(v.brk) || 0));
          return [['Gross Shift Span', `${(diff / 60).toFixed(2)} hrs`], ['Net Payable Shift Hours', `${(net / 60).toFixed(2)} hrs`, true]];
        },
      },
      cph: {
        fields: [
          { id: 'ext', label: `External Agency / Job Board Spend (${sym})`, type: 'number', val: 120000 },
          { id: 'int', label: `Internal Recruiting Cost (${sym})`, type: 'number', val: 45000 },
          { id: 'hires', label: 'Total Hires Made', type: 'number', val: 5 },
        ],
        compute: (v) => {
          const tot = (Number(v.ext) || 0) + (Number(v.int) || 0);
          const cph = Number(v.hires) > 0 ? tot / Number(v.hires) : 0;
          return [['Total Recruiting Spend', money(tot)], ['Average Cost Per Hire', money(cph), true]];
        },
      },
      train_cost: {
        fields: [
          { id: 'prog', label: `Trainer / Course Fee (${sym})`, type: 'number', val: 65000 },
          { id: 'mat', label: `Materials & Venue (${sym})`, type: 'number', val: 15000 },
          { id: 'emp', label: 'Employees Trained', type: 'number', val: 20 },
        ],
        compute: (v) => {
          const tot = (Number(v.prog) || 0) + (Number(v.mat) || 0);
          return [['Total Training Cost', money(tot)], ['Cost Per Employee', money(Number(v.emp) > 0 ? tot / Number(v.emp) : 0), true]];
        },
      },
    };
    return specs[calcType] || specs.ctc;
  }

  root.OrbitGenerators = {
    CATEGORIES,
    GENERATORS,
    buildTemplateText,
    getCalcSpec,
  };
})(typeof window !== 'undefined' ? window : globalThis);
