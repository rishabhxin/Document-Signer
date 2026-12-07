(function (root) {
  'use strict';

  const SVG = {
    hero: `<svg viewBox="0 0 640 420" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Orbit by Open Sign free HR workspace preview showing employees, attendance, leave requests, payroll calculations and HR generator shortcuts">
      <rect x="6" y="6" width="628" height="408" rx="22" fill="#F3EBDD" stroke="#EAE6DE" stroke-width="1.5"/>
      <rect x="28" y="26" width="466" height="338" rx="16" fill="#FFFFFF" stroke="#E4DED3" stroke-width="1.4"/>
      <path d="M44 26 H136 V364 H44 C35.16 364 28 356.84 28 348 V42 C28 33.16 35.16 26 44 26 Z" fill="#FFFFFF"/>
      <line x1="136" y1="26" x2="136" y2="364" stroke="#EAE6DE" stroke-width="1.3"/>
      <circle cx="46" cy="50" r="8" stroke="#E88763" stroke-width="2"/><circle cx="50" cy="46" r="2.5" fill="#C96C4E"/>
      <text x="60" y="55" font-family="Manrope, Inter, sans-serif" font-size="14" font-weight="800" fill="#292722">orbit<tspan fill="#E88763">.</tspan></text>
      <rect x="40" y="74" width="84" height="24" rx="8" fill="#F8E1D6"/>
      <circle cx="52" cy="86" r="3.6" fill="#C96C4E"/><rect x="62" y="83" width="48" height="5.5" rx="2.7" fill="#292722"/>
      <circle cx="52" cy="112" r="3" fill="#A5A096"/><rect x="62" y="109" width="52" height="5" rx="2.5" fill="#DDD7CC"/>
      <circle cx="52" cy="134" r="3" fill="#A5A096"/><rect x="62" y="131" width="46" height="5" rx="2.5" fill="#DDD7CC"/>
      <circle cx="52" cy="156" r="3" fill="#A5A096"/><rect x="62" y="153" width="50" height="5" rx="2.5" fill="#DDD7CC"/>
      <circle cx="52" cy="178" r="3" fill="#E88763"/><rect x="62" y="175" width="54" height="5" rx="2.5" fill="#E88763" opacity="0.65"/>
      <circle cx="52" cy="200" r="3" fill="#A5A096"/><rect x="62" y="197" width="42" height="5" rx="2.5" fill="#DDD7CC"/>
      <rect x="40" y="316" width="84" height="30" rx="9" fill="#F5F3EF"/>
      <text x="82" y="334" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="700" fill="#77736D">Local IndexedDB</text>

      <path d="M137 26 H478 C486.84 26 494 33.16 494 42 V348 C494 356.84 486.84 364 478 364 H137 V26 Z" fill="#F5F3EF"/>
      <text x="154" y="54" font-family="Manrope, sans-serif" font-size="13.5" font-weight="800" fill="#292722">HR Overview</text>
      <rect x="404" y="40" width="74" height="22" rx="8" fill="#E88763"/>
      <text x="441" y="54" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">+ Employee</text>

      <!-- 3 Warm Summary Cards -->
      <rect x="154" y="74" width="102" height="60" rx="12" fill="#F8E1D6"/>
      <text x="164" y="92" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#77736D">Employees</text>
      <text x="164" y="119" font-family="Manrope, sans-serif" font-size="17" font-weight="800" fill="#292722">42</text>

      <rect x="266" y="74" width="102" height="60" rx="12" fill="#E5EEE2"/>
      <text x="276" y="92" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#345431">Present Today</text>
      <text x="276" y="119" font-family="Manrope, sans-serif" font-size="17" font-weight="800" fill="#292722">39</text>

      <rect x="378" y="74" width="100" height="60" rx="12" fill="#FBF3DE"/>
      <text x="388" y="92" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#7F5A10">Leave / Pending</text>
      <text x="388" y="119" font-family="Manrope, sans-serif" font-size="17" font-weight="800" fill="#292722">3</text>

      <!-- Attendance + Quick Generators -->
      <rect x="154" y="146" width="176" height="106" rx="12" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="166" y="165" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#292722">Attendance Summary</text>
      <rect x="166" y="182" width="146" height="10" rx="5" fill="#E5EEE2"/><rect x="166" y="182" width="122" height="10" rx="5" fill="#A9BDA5"/>
      <rect x="166" y="202" width="146" height="10" rx="5" fill="#FBF3DE"/><rect x="166" y="202" width="42" height="10" rx="5" fill="#E8C477"/>
      <rect x="166" y="222" width="146" height="10" rx="5" fill="#F8E1D6"/><rect x="166" y="222" width="28" height="10" rx="5" fill="#E88763"/>

      <rect x="340" y="146" width="138" height="106" rx="12" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="352" y="165" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#292722">Quick Generators</text>
      <rect x="352" y="176" width="114" height="20" rx="7" fill="#F8E1D6"/><text x="360" y="189" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#C96C4E">Create Payslip</text>
      <rect x="352" y="201" width="114" height="20" rx="7" fill="#E5EEE2"/><text x="360" y="214" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#345431">Offer Letter</text>
      <rect x="352" y="226" width="114" height="20" rx="7" fill="#F3EBDD"/><text x="360" y="239" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#292722">CTC Calculator</text>

      <!-- Bottom Payroll & Directory -->
      <rect x="154" y="264" width="324" height="84" rx="12" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="166" y="283" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#292722">Employee Records &amp; Payroll</text>
      <circle cx="176" cy="306" r="8" fill="#E88763"/><rect x="190" y="302" width="76" height="5.5" rx="2.7" fill="#292722" opacity="0.75"/><rect x="412" y="299" width="54" height="13" rx="6.5" fill="#E5EEE2"/>
      <circle cx="176" cy="330" r="8" fill="#A9BDA5"/><rect x="190" y="326" width="68" height="5.5" rx="2.7" fill="#292722" opacity="0.75"/><rect x="412" y="323" width="54" height="13" rx="6.5" fill="#F8E1D6"/>

      <!-- Floating Right-Top Payslip Card -->
      <rect x="454" y="54" width="166" height="138" rx="14" fill="#FFFFFF" stroke="#E0D9CC" stroke-width="1.5"/>
      <rect x="466" y="68" width="142" height="24" rx="8" fill="#F8E1D6"/>
      <text x="476" y="83" font-family="Manrope, sans-serif" font-size="9.5" font-weight="800" fill="#C96C4E">77+ HR Generators</text>
      <rect x="468" y="102" width="138" height="22" rx="7" fill="#F5F3EF"/><text x="476" y="116" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#292722">Bulk Payslips (ZIP)</text>
      <rect x="468" y="130" width="138" height="22" rx="7" fill="#F5F3EF"/><text x="476" y="144" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#292722">Experience &amp; Relieving</text>
      <rect x="468" y="158" width="138" height="22" rx="7" fill="#E5EEE2"/><text x="537" y="172" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#345431">PDF · DOCX · Print</text>

      <!-- Floating Right-Bottom Upcoming Events -->
      <rect x="454" y="210" width="166" height="132" rx="14" fill="#FFFFFF" stroke="#E0D9CC" stroke-width="1.5"/>
      <text x="468" y="232" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#292722">Upcoming Events</text>
      <rect x="468" y="244" width="138" height="26" rx="8" fill="#F3EBDD"/><text x="478" y="260" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#292722">🎂 Work Anniversaries</text>
      <rect x="468" y="276" width="138" height="26" rx="8" fill="#E5EEE2"/><text x="478" y="292" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#345431">📅 Holiday Calendar</text>
      <rect x="468" y="308" width="138" height="22" rx="8" fill="#F2DCE0"/><text x="478" y="322" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#8E3A4C">Zero Login · Free</text>
    </svg>`,

    people: `<svg viewBox="0 0 420 250" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Employee directory, profile and department chart preview">
      <rect width="420" height="250" rx="16" fill="#F5F3EF" stroke="#EAE6DE" stroke-width="1.4"/>
      <rect x="18" y="18" width="218" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="32" y="42" font-family="Manrope, sans-serif" font-size="11.5" font-weight="800" fill="#292722">Employee Directory</text>
      <rect x="32" y="56" width="190" height="44" rx="10" fill="#F8E1D6" opacity="0.6"/><circle cx="52" cy="78" r="11" fill="#E88763"/><rect x="70" y="72" width="76" height="5.5" rx="2.7" fill="#292722"/><rect x="70" y="83" width="54" height="4.5" rx="2.2" fill="#77736D"/>
      <rect x="32" y="110" width="190" height="44" rx="10" fill="#F5F3EF"/><circle cx="52" cy="132" r="11" fill="#A9BDA5"/><rect x="70" y="126" width="68" height="5.5" rx="2.7" fill="#292722"/><rect x="70" y="137" width="60" height="4.5" rx="2.2" fill="#77736D"/>
      <rect x="32" y="164" width="190" height="44" rx="10" fill="#F5F3EF"/><circle cx="52" cy="186" r="11" fill="#E8C477"/><rect x="70" y="180" width="80" height="5.5" rx="2.7" fill="#292722"/><rect x="70" y="191" width="48" height="4.5" rx="2.2" fill="#77736D"/>
      <rect x="248" y="18" width="154" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="262" y="42" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#292722">Departments</text>
      <rect x="262" y="58" width="126" height="36" rx="9" fill="#E5EEE2"/><text x="274" y="80" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#345431">Engineering</text>
      <rect x="262" y="104" width="126" height="36" rx="9" fill="#F8E1D6"/><text x="274" y="126" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#C96C4E">People &amp; HR</text>
      <rect x="262" y="150" width="126" height="36" rx="9" fill="#F3EBDD"/><text x="274" y="172" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#292722">Operations</text>
    </svg>`,

    attendance: `<svg viewBox="0 0 420 250" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Attendance calendar and leave balance preview">
      <rect width="420" height="250" rx="16" fill="#F5F3EF" stroke="#EAE6DE" stroke-width="1.4"/>
      <rect x="18" y="18" width="234" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="34" y="42" font-family="Manrope, sans-serif" font-size="11.5" font-weight="800" fill="#292722">Attendance Sheet</text>
      <rect x="34" y="58" width="32" height="28" rx="7" fill="#E5EEE2"/><text x="50" y="76" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#345431">P</text>
      <rect x="74" y="58" width="32" height="28" rx="7" fill="#E5EEE2"/><text x="90" y="76" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#345431">P</text>
      <rect x="114" y="58" width="32" height="28" rx="7" fill="#FBF3DE"/><text x="130" y="76" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#7F5A10">HD</text>
      <rect x="154" y="58" width="32" height="28" rx="7" fill="#E5EEE2"/><text x="170" y="76" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#345431">P</text>
      <rect x="194" y="58" width="32" height="28" rx="7" fill="#F8E1D6"/><text x="210" y="76" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#C96C4E">LV</text>
      <rect x="34" y="102" width="192" height="106" rx="10" fill="#F5F3EF"/>
      <text x="48" y="126" font-family="Manrope, sans-serif" font-size="10" font-weight="800" fill="#292722">Shift &amp; Overtime</text>
      <rect x="48" y="140" width="164" height="10" rx="5" fill="#EAE6DE"/><rect x="48" y="140" width="136" height="10" rx="5" fill="#E88763"/>
      <text x="48" y="172" font-family="Inter, sans-serif" font-size="9.5" fill="#77736D">Export monthly register as CSV</text>

      <rect x="264" y="18" width="138" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="278" y="42" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#292722">Leave Policies</text>
      <rect x="278" y="58" width="110" height="42" rx="9" fill="#E5EEE2"/><text x="288" y="76" font-family="Inter, sans-serif" font-size="9" fill="#345431">Earned Leave</text><text x="288" y="92" font-family="Manrope, sans-serif" font-size="12" font-weight="800" fill="#292722">18 days/yr</text>
      <rect x="278" y="110" width="110" height="42" rx="9" fill="#FBF3DE"/><text x="288" y="128" font-family="Inter, sans-serif" font-size="9" fill="#7F5A10">Casual Leave</text><text x="288" y="144" font-family="Manrope, sans-serif" font-size="12" font-weight="800" fill="#292722">8 days/yr</text>
      <rect x="278" y="162" width="110" height="42" rx="9" fill="#F2DCE0"/><text x="288" y="180" font-family="Inter, sans-serif" font-size="9" fill="#8E3A4C">Sick Leave</text><text x="288" y="196" font-family="Manrope, sans-serif" font-size="12" font-weight="800" fill="#292722">10 days/yr</text>
    </svg>`,

    payroll: `<svg viewBox="0 0 420 250" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Payroll calculator and PDF payslip generator preview">
      <rect width="420" height="250" rx="16" fill="#F5F3EF" stroke="#EAE6DE" stroke-width="1.4"/>
      <rect x="18" y="18" width="212" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <text x="34" y="42" font-family="Manrope, sans-serif" font-size="11.5" font-weight="800" fill="#292722">Payroll Calculator</text>
      <rect x="34" y="56" width="180" height="44" rx="10" fill="#F8E1D6"/><text x="46" y="74" font-family="Inter, sans-serif" font-size="9" fill="#C96C4E">Configurable Indian Statutory</text><text x="46" y="92" font-family="Manrope, sans-serif" font-size="13" font-weight="800" fill="#292722">EPF · ESI · PT · TDS</text>
      <rect x="34" y="112" width="85" height="46" rx="9" fill="#E5EEE2"/><text x="44" y="131" font-family="Inter, sans-serif" font-size="8.5" fill="#345431">Earnings</text><text x="44" y="148" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#292722">Auto-Prorated</text>
      <rect x="129" y="112" width="85" height="46" rx="9" fill="#FBF3DE"/><text x="139" y="131" font-family="Inter, sans-serif" font-size="8.5" fill="#7F5A10">LOP &amp; OT</text><text x="139" y="148" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#292722">Editable</text>
      <rect x="34" y="170" width="180" height="42" rx="9" fill="#F5F3EF"/><text x="46" y="195" font-family="Inter, sans-serif" font-size="9.5" font-weight="600" fill="#292722">Bulk Payslip ZIP &amp; CSV Export</text>

      <rect x="242" y="18" width="160" height="214" rx="14" fill="#FFFFFF" stroke="#EAE6DE"/>
      <rect x="254" y="32" width="136" height="24" rx="7" fill="#2F2D28"/><text x="322" y="47" text-anchor="middle" font-family="Manrope, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">SALARY SLIP · PDF</text>
      <rect x="256" y="70" width="60" height="5" rx="2.5" fill="#A5A096"/><rect x="350" y="70" width="38" height="5" rx="2.5" fill="#292722"/>
      <rect x="256" y="88" width="54" height="5" rx="2.5" fill="#A5A096"/><rect x="354" y="88" width="34" height="5" rx="2.5" fill="#292722"/>
      <rect x="256" y="106" width="66" height="5" rx="2.5" fill="#A5A096"/><rect x="346" y="106" width="42" height="5" rx="2.5" fill="#292722"/>
      <line x1="256" y1="126" x2="388" y2="126" stroke="#EAE6DE"/>
      <rect x="256" y="140" width="132" height="36" rx="9" fill="#E5EEE2"/><text x="322" y="162" text-anchor="middle" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#345431">Download PDF</text>
      <rect x="256" y="186" width="132" height="30" rx="9" fill="#F8E1D6"/><text x="322" y="205" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#C96C4E">No Employee Login</text>
    </svg>`,

    empty: `<svg viewBox="0 0 156 90" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="14" y="12" width="128" height="66" rx="14" fill="#F3EBDD" stroke="#EAE6DE" stroke-width="1.3"/>
      <rect x="30" y="24" width="56" height="42" rx="9" fill="#FFFFFF" stroke="#DDD7CB" stroke-width="1.2"/>
      <rect x="40" y="35" width="36" height="5" rx="2.5" fill="#F8E1D6"/>
      <rect x="40" y="45" width="26" height="5" rx="2.5" fill="#EAE6DE"/>
      <rect x="40" y="55" width="32" height="5" rx="2.5" fill="#E5EEE2"/>
      <circle cx="112" cy="45" r="17" fill="#F8E1D6" stroke="#E88763" stroke-width="1.4"/>
      <path d="M112 37 V53 M104 45 H120" stroke="#C96C4E" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
  };

  root.OrbitIllustrations = SVG;
})(typeof window !== 'undefined' ? window : globalThis);
