(function (root) {
  'use strict';

  /**
   * Ordinary by Open Sign — Cohesive Custom SVG Illustration System
   * Art direction: Clean geometric vector UI compositions, 1.4px ink outlines,
   * soft pastel palette (#E7DDFB, #DDF4EB, #BBD9FA, #F5D5E5, #F7E8B1, #F2B7AA).
   */
  const SVG = {
    /* 1. LANDING HERO — Layered Ordinary Workspace Composition */
    hero: `<svg viewBox="0 0 640 430" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ordinary by Open Sign workspace illustration showing dashboard, team chat, project checklist, mini calendar, document and whiteboard">
      <rect x="8" y="8" width="624" height="414" rx="22" fill="#F0EFFB" stroke="#E8E7EF" stroke-width="1.5"/>
      <!-- Central Dashboard Frame -->
      <rect x="34" y="30" width="460" height="330" rx="16" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.5"/>
      <!-- Left White Sidebar inside Hero Dashboard -->
      <path d="M50 30 H136 V360 H50 C41.16 360 34 352.84 34 344 V46 C34 37.16 41.16 30 50 30 Z" fill="#FFFFFF"/>
      <line x1="136" y1="30" x2="136" y2="360" stroke="#ECEBF4" stroke-width="1.3"/>
      <text x="50" y="59" font-family="Manrope, Inter, sans-serif" font-size="14" font-weight="800" fill="#191925">ordinary<tspan fill="#8176D9">.</tspan></text>
      <!-- Active Sidebar Pill -->
      <rect x="46" y="76" width="78" height="24" rx="8" fill="#E7DDFB"/>
      <circle cx="58" cy="88" r="4" fill="#8176D9"/>
      <rect x="68" y="85" width="44" height="6" rx="3" fill="#191925"/>
      <!-- Inactive Sidebar Rows -->
      <circle cx="58" cy="114" r="3.5" fill="#B5B4C8"/><rect x="68" y="111" width="48" height="5.5" rx="2.7" fill="#D4D2E4"/>
      <circle cx="58" cy="136" r="3.5" fill="#B5B4C8"/><rect x="68" y="133" width="40" height="5.5" rx="2.7" fill="#D4D2E4"/>
      <circle cx="58" cy="158" r="3.5" fill="#B5B4C8"/><rect x="68" y="155" width="52" height="5.5" rx="2.7" fill="#D4D2E4"/>
      <circle cx="58" cy="180" r="3.5" fill="#B5B4C8"/><rect x="68" y="177" width="44" height="5.5" rx="2.7" fill="#D4D2E4"/>
      <circle cx="58" cy="202" r="3.5" fill="#B5B4C8"/><rect x="68" y="199" width="38" height="5.5" rx="2.7" fill="#D4D2E4"/>
      <!-- Sidebar Bottom Avatar -->
      <circle cx="85" cy="312" r="14" fill="#E7DDFB" stroke="#8176D9" stroke-width="1.4"/>
      <text x="85" y="316" text-anchor="middle" font-family="Inter, sans-serif" font-size="9" font-weight="700" fill="#6E62C9">AR</text>
      <rect x="63" y="332" width="44" height="5" rx="2.5" fill="#D4D2E4"/>

      <!-- Main Dashboard Area (#F5F7F8) -->
      <path d="M137 30 H478 C486.84 30 494 37.16 494 46 V344 C494 352.84 486.84 360 478 360 H137 V30 Z" fill="#F5F7F8"/>
      <text x="154" y="58" font-family="Manrope, Inter, sans-serif" font-size="13.5" font-weight="800" fill="#191925">Good afternoon!</text>
      <rect x="154" y="65" width="106" height="5" rx="2.5" fill="#D5D6E2"/>
      <rect x="412" y="45" width="66" height="22" rx="8" fill="#8176D9"/>
      <text x="445" y="59" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">+ Add New</text>

      <!-- 3 Pastel NiOnd Summary Cards -->
      <rect x="154" y="84" width="102" height="62" rx="12" fill="#E7DDFB"/>
      <circle cx="170" cy="100" r="7" fill="#FFFFFF"/>
      <rect x="183" y="97" width="48" height="5.5" rx="2.7" fill="#6E62C9" opacity="0.55"/>
      <text x="164" y="130" font-family="Manrope, Inter, sans-serif" font-size="17" font-weight="800" fill="#191925">12</text>
      <rect x="192" y="122" width="50" height="5" rx="2.5" fill="#6E62C9" opacity="0.35"/>

      <rect x="266" y="84" width="102" height="62" rx="12" fill="#BBD9FA"/>
      <circle cx="282" cy="100" r="7" fill="#FFFFFF"/>
      <rect x="295" y="97" width="46" height="5.5" rx="2.7" fill="#1F5696" opacity="0.55"/>
      <text x="276" y="130" font-family="Manrope, Inter, sans-serif" font-size="17" font-weight="800" fill="#191925">28</text>
      <rect x="304" y="122" width="48" height="5" rx="2.5" fill="#1F5696" opacity="0.32"/>

      <rect x="378" y="84" width="100" height="62" rx="12" fill="#DDF4EB"/>
      <circle cx="394" cy="100" r="7" fill="#FFFFFF"/>
      <rect x="407" y="97" width="46" height="5.5" rx="2.7" fill="#167960" opacity="0.55"/>
      <text x="388" y="130" font-family="Manrope, Inter, sans-serif" font-size="17" font-weight="800" fill="#191925">84%</text>
      <rect x="428" y="122" width="38" height="5" rx="2.5" fill="#167960" opacity="0.35"/>

      <!-- Donut Progress Card -->
      <rect x="154" y="158" width="150" height="106" rx="12" fill="#FFFFFF" stroke="#E8E7EF" stroke-width="1.2"/>
      <rect x="166" y="170" width="66" height="6" rx="3" fill="#191925" opacity="0.75"/>
      <circle cx="204" cy="218" r="26" stroke="#F0EFFB" stroke-width="9"/>
      <circle cx="204" cy="218" r="26" stroke="#31B995" stroke-width="9" stroke-dasharray="84 164" stroke-linecap="round" transform="rotate(-90 204 218)"/>
      <circle cx="204" cy="218" r="26" stroke="#8176D9" stroke-width="9" stroke-dasharray="46 164" stroke-dashoffset="-88" stroke-linecap="round" transform="rotate(-90 204 218)"/>
      <circle cx="204" cy="218" r="26" stroke="#F7E8B1" stroke-width="9" stroke-dasharray="24 164" stroke-dashoffset="-138" stroke-linecap="round" transform="rotate(-90 204 218)"/>
      <text x="204" y="221" text-anchor="middle" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#191925">78%</text>
      <circle cx="246" cy="204" r="3.5" fill="#31B995"/><rect x="254" y="201" width="36" height="5" rx="2.5" fill="#D5D6E2"/>
      <circle cx="246" cy="219" r="3.5" fill="#8176D9"/><rect x="254" y="216" width="32" height="5" rx="2.5" fill="#D5D6E2"/>
      <circle cx="246" cy="234" r="3.5" fill="#EAC36C"/><rect x="254" y="231" width="38" height="5" rx="2.5" fill="#D5D6E2"/>

      <!-- Task Checklist Card -->
      <rect x="314" y="158" width="164" height="106" rx="12" fill="#FFFFFF" stroke="#E8E7EF" stroke-width="1.2"/>
      <rect x="326" y="170" width="58" height="6" rx="3" fill="#191925" opacity="0.75"/>
      <rect x="326" y="187" width="12" height="12" rx="4" fill="#DDF4EB" stroke="#31B995" stroke-width="1.3"/>
      <path d="M329 193 L331.5 195.5 L335.5 190.5" stroke="#167960" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="344" y="190" width="84" height="6" rx="3" fill="#D5D6E2"/>
      <rect x="438" y="187" width="28" height="12" rx="6" fill="#DDF4EB"/>
      <rect x="326" y="209" width="12" height="12" rx="4" fill="#FFFFFF" stroke="#8176D9" stroke-width="1.3"/>
      <rect x="344" y="212" width="76" height="6" rx="3" fill="#191925" opacity="0.65"/>
      <rect x="438" y="209" width="28" height="12" rx="6" fill="#F7E8B1"/>
      <rect x="326" y="231" width="12" height="12" rx="4" fill="#FFFFFF" stroke="#8176D9" stroke-width="1.3"/>
      <rect x="344" y="234" width="68" height="6" rx="3" fill="#191925" opacity="0.65"/>
      <rect x="438" y="231" width="28" height="12" rx="6" fill="#F5D5E5"/>

      <!-- Bottom Timeline Bar Card -->
      <rect x="154" y="274" width="324" height="72" rx="12" fill="#FFFFFF" stroke="#E8E7EF" stroke-width="1.2"/>
      <rect x="166" y="286" width="74" height="5.5" rx="2.7" fill="#191925" opacity="0.75"/>
      <rect x="166" y="302" width="142" height="14" rx="7" fill="#E7DDFB"/>
      <rect x="242" y="322" width="166" height="14" rx="7" fill="#DDF4EB"/>
      <line x1="334" y1="296" x2="334" y2="340" stroke="#8176D9" stroke-width="1.5" stroke-dasharray="3 2"/>

      <!-- Floating Right-Top Team Chat Card -->
      <rect x="450" y="54" width="166" height="132" rx="14" fill="#FFFFFF" stroke="#DDD9EE" stroke-width="1.5"/>
      <rect x="464" y="68" width="138" height="22" rx="8" fill="#F5D5E5" opacity="0.75"/>
      <circle cx="476" cy="79" r="5" fill="#C85A64"/>
      <text x="488" y="82" font-family="Inter, sans-serif" font-size="9" font-weight="700" fill="#191925">Team Chat · #general</text>
      <circle cx="474" cy="108" r="9" fill="#8176D9"/>
      <text x="474" y="111" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.5" font-weight="700" fill="#FFFFFF">SP</text>
      <rect x="489" y="99" width="112" height="24" rx="8" fill="#F5F7F8"/>
      <rect x="497" y="106" width="84" height="4.5" rx="2.2" fill="#77788A" opacity="0.6"/>
      <rect x="497" y="114" width="58" height="4" rx="2" fill="#B5B4C8"/>
      <circle cx="474" cy="144" r="9" fill="#31B995"/>
      <text x="474" y="147" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.5" font-weight="700" fill="#FFFFFF">AK</text>
      <rect x="489" y="135" width="112" height="24" rx="8" fill="#E7DDFB"/>
      <rect x="497" y="142" width="76" height="4.5" rx="2.2" fill="#5D4EC8" opacity="0.7"/>
      <rect x="497" y="150" width="44" height="4" rx="2" fill="#8176D9" opacity="0.5"/>
      <rect x="464" y="166" width="46" height="12" rx="6" fill="#F7E8B1"/>

      <!-- Floating Bottom-Right Mini Calendar + Whiteboard Card -->
      <rect x="456" y="206" width="160" height="110" rx="14" fill="#FFFFFF" stroke="#DDD9EE" stroke-width="1.5"/>
      <text x="470" y="226" font-family="Manrope, sans-serif" font-size="10" font-weight="800" fill="#191925">Calendar</text>
      <rect x="562" y="216" width="40" height="14" rx="7" fill="#DDF4EB"/>
      <g fill="#77788A" font-family="Inter, sans-serif" font-size="8" text-anchor="middle">
        <text x="476" y="246">M</text><text x="496" y="246">T</text><text x="516" y="246">W</text><text x="536" y="246">T</text><text x="556" y="246">F</text><text x="576" y="246">S</text><text x="596" y="246">S</text>
      </g>
      <rect x="507" y="254" width="18" height="18" rx="6" fill="#8176D9"/>
      <text x="516" y="266" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">6</text>
      <rect x="547" y="254" width="18" height="18" rx="6" fill="#F5D5E5"/>
      <text x="556" y="266" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#191925">8</text>
      <rect x="487" y="280" width="18" height="18" rx="6" fill="#F7E8B1"/>
      <text x="496" y="292" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#191925">12</text>
      <rect x="567" y="280" width="18" height="18" rx="6" fill="#DDF4EB"/>
      <text x="576" y="292" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#191925">16</text>

      <!-- Floating Bottom-Left Whiteboard + Document Pill -->
      <rect x="24" y="330" width="190" height="74" rx="14" fill="#FFFFFF" stroke="#DDD9EE" stroke-width="1.5"/>
      <rect x="36" y="343" width="52" height="46" rx="8" fill="#F7E8B1"/>
      <rect x="44" y="355" width="32" height="4.5" rx="2.2" fill="#8A6112" opacity="0.55"/>
      <rect x="44" y="365" width="22" height="4.5" rx="2.2" fill="#8A6112" opacity="0.35"/>
      <path d="M92 366 H112" stroke="#8176D9" stroke-width="1.8" stroke-linecap="round"/>
      <polygon points="114,366 108,362.5 108,369.5" fill="#8176D9"/>
      <rect x="118" y="343" width="84" height="46" rx="8" fill="#BBD9FA" opacity="0.55" stroke="#8176D9" stroke-width="1.2"/>
      <rect x="128" y="355" width="52" height="5" rx="2.5" fill="#191925" opacity="0.65"/>
      <rect x="128" y="366" width="62" height="4.5" rx="2.2" fill="#5D4EC8" opacity="0.45"/>
      <rect x="128" y="376" width="38" height="4.5" rx="2.2" fill="#5D4EC8" opacity="0.35"/>
    </svg>`,

    /* 2. TEAM CHAT ILLUSTRATION */
    chat: `<svg viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Team Chat illustration with channels, message bubbles, reactions and file preview">
      <rect width="420" height="260" rx="16" fill="#F5F7F8" stroke="#E8E7EF" stroke-width="1.4"/>
      <rect x="16" y="16" width="112" height="228" rx="12" fill="#FFFFFF" stroke="#E8E7EF" stroke-width="1.2"/>
      <rect x="28" y="30" width="52" height="6" rx="3" fill="#A1A1B2"/>
      <rect x="24" y="46" width="96" height="26" rx="8" fill="#F5D5E5"/>
      <text x="34" y="63" font-family="Inter, sans-serif" font-size="10.5" font-weight="700" fill="#191925"># general</text>
      <text x="34" y="92" font-family="Inter, sans-serif" font-size="10" fill="#77788A"># design</text>
      <text x="34" y="116" font-family="Inter, sans-serif" font-size="10" fill="#77788A"># product</text>
      <rect x="28" y="144" width="66" height="5.5" rx="2.7" fill="#A1A1B2"/>
      <circle cx="36" cy="168" r="7" fill="#8176D9"/><circle cx="41" cy="173" r="3" fill="#31B995" stroke="#fff" stroke-width="1.5"/>
      <rect x="50" y="165" width="56" height="6" rx="3" fill="#D5D6E2"/>
      <circle cx="36" cy="194" r="7" fill="#F2B7AA"/><circle cx="41" cy="199" r="3" fill="#31B995" stroke="#fff" stroke-width="1.5"/>
      <rect x="50" y="191" width="48" height="6" rx="3" fill="#D5D6E2"/>

      <!-- Main Chat Card -->
      <rect x="138" y="16" width="266" height="228" rx="12" fill="#FFFFFF" stroke="#E8E7EF" stroke-width="1.2"/>
      <circle cx="162" cy="50" r="13" fill="#8176D9"/>
      <text x="162" y="54" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">PN</text>
      <rect x="184" y="34" width="202" height="48" rx="11" fill="#F5F7F8"/>
      <rect x="196" y="45" width="60" height="6" rx="3" fill="#191925" opacity="0.8"/>
      <rect x="196" y="57" width="166" height="5" rx="2.5" fill="#77788A" opacity="0.55"/>
      <rect x="196" y="67" width="122" height="5" rx="2.5" fill="#77788A" opacity="0.4"/>
      <rect x="184" y="88" width="46" height="18" rx="9" fill="#E7DDFB"/>
      <text x="207" y="100" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#6E62C9">👍 4</text>
      <rect x="236" y="88" width="46" height="18" rx="9" fill="#DDF4EB"/>
      <text x="259" y="100" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#167960">🎉 2</text>

      <!-- File Attachment Bubble -->
      <circle cx="162" cy="138" r="13" fill="#31B995"/>
      <text x="162" y="142" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">AR</text>
      <rect x="184" y="122" width="202" height="58" rx="11" fill="#E7DDFB" opacity="0.65"/>
      <rect x="196" y="132" width="178" height="36" rx="8" fill="#FFFFFF" stroke="#E1DFEE"/>
      <rect x="204" y="139" width="22" height="22" rx="6" fill="#F2B7AA" opacity="0.7"/>
      <text x="215" y="153" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.5" font-weight="800" fill="#9E3B2B">PDF</text>
      <rect x="234" y="143" width="96" height="5.5" rx="2.7" fill="#191925" opacity="0.75"/>
      <rect x="234" y="153" width="60" height="4.5" rx="2.2" fill="#A1A1B2"/>

      <!-- Composer Bar -->
      <rect x="150" y="198" width="242" height="34" rx="10" fill="#F5F7F8" stroke="#E1DFEE"/>
      <rect x="162" y="212" width="118" height="6" rx="3" fill="#C9C8DA"/>
      <rect x="336" y="204" width="48" height="22" rx="7" fill="#8176D9"/>
      <text x="360" y="218" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">Send</text>
    </svg>`,

    /* 3. CREATION (WHITEBOARD + DOCS + SLIDES) */
    creation: `<svg viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Creative workspace illustration showing whiteboard sticky notes, document editor and slide deck">
      <defs>
        <pattern id="ordDotPat" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.1" fill="#D4D2E6"/>
        </pattern>
      </defs>
      <rect width="420" height="260" rx="16" fill="#F5F7F8" stroke="#E8E7EF" stroke-width="1.4"/>
      <!-- Whiteboard Canvas -->
      <rect x="18" y="18" width="240" height="174" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <rect x="24" y="24" width="228" height="162" rx="10" fill="url(#ordDotPat)"/>
      <rect x="36" y="42" width="76" height="64" rx="10" fill="#F7E8B1" stroke="#EAC36C" stroke-width="1.2"/>
      <rect x="46" y="56" width="48" height="5.5" rx="2.7" fill="#8A6112" opacity="0.6"/>
      <rect x="46" y="68" width="38" height="5" rx="2.5" fill="#8A6112" opacity="0.35"/>
      <path d="M116 74 H146" stroke="#8176D9" stroke-width="2" stroke-linecap="round"/>
      <polygon points="149,74 142,70 142,78" fill="#8176D9"/>
      <rect x="152" y="44" width="84" height="58" rx="10" fill="#E7DDFB" stroke="#8176D9" stroke-width="1.4"/>
      <rect x="164" y="58" width="54" height="5.5" rx="2.7" fill="#5D4EC8" opacity="0.7"/>
      <rect x="164" y="70" width="44" height="5" rx="2.5" fill="#5D4EC8" opacity="0.4"/>
      <path d="M54 146 C86 116, 128 172, 168 134 C188 116, 206 130, 224 122" stroke="#31B995" stroke-width="2.6" stroke-linecap="round"/>
      <!-- Live Cursor -->
      <rect x="172" y="148" width="52" height="18" rx="9" fill="#8176D9"/>
      <text x="198" y="160" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">Maya</text>

      <!-- Document Preview Card -->
      <rect x="272" y="18" width="130" height="136" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <rect x="284" y="30" width="38" height="16" rx="6" fill="#BBD9FA"/>
      <text x="303" y="41" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="700" fill="#1F5696">DOC</text>
      <rect x="284" y="56" width="84" height="7" rx="3.5" fill="#191925" opacity="0.8"/>
      <rect x="284" y="72" width="102" height="5" rx="2.5" fill="#D5D6E2"/>
      <rect x="284" y="83" width="92" height="5" rx="2.5" fill="#D5D6E2"/>
      <rect x="284" y="94" width="102" height="5" rx="2.5" fill="#D5D6E2"/>
      <rect x="284" y="110" width="102" height="28" rx="8" fill="#DDF4EB"/>
      <rect x="294" y="121" width="64" height="5.5" rx="2.7" fill="#167960" opacity="0.6"/>

      <!-- Presentation / Spreadsheet Strip -->
      <rect x="128" y="168" width="274" height="74" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <rect x="142" y="182" width="114" height="46" rx="9" fill="#F5D5E5" opacity="0.7"/>
      <text x="154" y="201" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#191925">Slide Deck</text>
      <rect x="154" y="210" width="66" height="5" rx="2.5" fill="#A93860" opacity="0.45"/>
      <rect x="268" y="182" width="120" height="46" rx="9" fill="#DDF4EB"/>
      <text x="280" y="201" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#167960">=SUM(E1:E4)</text>
      <rect x="280" y="210" width="76" height="5" rx="2.5" fill="#167960" opacity="0.45"/>
    </svg>`,

    /* 4. PROJECT MANAGEMENT (KANBAN + TIMELINE + CALENDAR) */
    projects: `<svg viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Project management illustration with pastel timeline bars, Kanban tasks and progress indicator">
      <rect width="420" height="260" rx="16" fill="#F5F7F8" stroke="#E8E7EF" stroke-width="1.4"/>
      <!-- Timeline Card -->
      <rect x="18" y="18" width="384" height="114" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <text x="34" y="40" font-family="Manrope, sans-serif" font-size="11.5" font-weight="800" fill="#191925">Project Timeline</text>
      <rect x="336" y="27" width="52" height="18" rx="9" fill="#E7DDFB"/>
      <text x="362" y="39" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#6E62C9">Q4 Plan</text>
      <rect x="34" y="56" width="176" height="18" rx="9" fill="#E7DDFB"/>
      <text x="46" y="68" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#5D4EC8">Design System · 85%</text>
      <rect x="136" y="81" width="152" height="18" rx="9" fill="#F7E8B1"/>
      <text x="148" y="93" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#8A6112">Sprint QA · In Review</text>
      <rect x="234" y="106" width="150" height="18" rx="9" fill="#DDF4EB"/>
      <text x="246" y="118" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#167960">Launch · Done</text>
      <line x1="252" y1="50" x2="252" y2="126" stroke="#8176D9" stroke-width="1.5" stroke-dasharray="3 2"/>

      <!-- Kanban Mini Columns -->
      <rect x="18" y="144" width="120" height="98" rx="12" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.2"/>
      <rect x="28" y="156" width="46" height="14" rx="7" fill="#BBD9FA"/>
      <text x="51" y="166" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="700" fill="#1F5696">To Do</text>
      <rect x="28" y="178" width="100" height="24" rx="7" fill="#F5F7F8"/>
      <rect x="36" y="187" width="66" height="5.5" rx="2.7" fill="#77788A" opacity="0.6"/>
      <rect x="28" y="208" width="100" height="24" rx="7" fill="#F5F7F8"/>
      <rect x="36" y="217" width="54" height="5.5" rx="2.7" fill="#77788A" opacity="0.45"/>

      <rect x="150" y="144" width="120" height="98" rx="12" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.2"/>
      <rect x="160" y="156" width="62" height="14" rx="7" fill="#F7E8B1"/>
      <text x="191" y="166" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="700" fill="#8A6112">In Progress</text>
      <rect x="160" y="178" width="100" height="54" rx="8" fill="#E7DDFB" opacity="0.65"/>
      <rect x="170" y="190" width="70" height="6" rx="3" fill="#5D4EC8" opacity="0.75"/>
      <rect x="170" y="204" width="52" height="5" rx="2.5" fill="#8176D9" opacity="0.45"/>

      <rect x="282" y="144" width="120" height="98" rx="12" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.2"/>
      <rect x="292" y="156" width="58" height="14" rx="7" fill="#DDF4EB"/>
      <text x="321" y="166" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="700" fill="#167960">Completed</text>
      <circle cx="342" cy="204" r="24" stroke="#E8E7EF" stroke-width="7"/>
      <circle cx="342" cy="204" r="24" stroke="#31B995" stroke-width="7" stroke-dasharray="116 151" stroke-linecap="round" transform="rotate(-90 342 204)"/>
      <text x="342" y="208" text-anchor="middle" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#191925">77%</text>
    </svg>`,

    /* 5. COLLABORATION (NOTES + POLLS + PDF ANNOTATION) */
    collaboration: `<svg viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Collaboration illustration with PDF annotation, live team poll and meeting checklist">
      <rect width="420" height="260" rx="16" fill="#F5F7F8" stroke="#E8E7EF" stroke-width="1.4"/>
      <!-- PDF Review Sheet -->
      <rect x="18" y="18" width="184" height="224" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <rect x="32" y="32" width="54" height="16" rx="6" fill="#F2B7AA" opacity="0.6"/>
      <text x="59" y="43" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" font-weight="800" fill="#8C2F20">PDF Review</text>
      <rect x="32" y="60" width="144" height="6" rx="3" fill="#D5D6E2"/>
      <rect x="32" y="74" width="128" height="6" rx="3" fill="#D5D6E2"/>
      <rect x="30" y="90" width="152" height="16" rx="4" fill="#F7E8B1"/>
      <rect x="36" y="96" width="118" height="5" rx="2.5" fill="#8A6112" opacity="0.55"/>
      <circle cx="176" cy="98" r="10" fill="#8176D9" stroke="#FFFFFF" stroke-width="2"/>
      <text x="176" y="101" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" fill="#FFFFFF">C</text>
      <rect x="32" y="120" width="140" height="6" rx="3" fill="#D5D6E2"/>
      <rect x="32" y="134" width="112" height="6" rx="3" fill="#D5D6E2"/>
      <rect x="32" y="158" width="150" height="64" rx="10" fill="#DDF4EB"/>
      <text x="44" y="178" font-family="Manrope, sans-serif" font-size="10" font-weight="800" fill="#167960">Meeting Minutes</text>
      <rect x="44" y="188" width="96" height="5" rx="2.5" fill="#167960" opacity="0.5"/>
      <rect x="44" y="199" width="76" height="5" rx="2.5" fill="#167960" opacity="0.35"/>

      <!-- Polls & Voting Card -->
      <rect x="216" y="18" width="186" height="126" rx="14" fill="#FFFFFF" stroke="#E1DFEE" stroke-width="1.3"/>
      <text x="230" y="40" font-family="Manrope, sans-serif" font-size="11" font-weight="800" fill="#191925">Team Poll</text>
      <rect x="230" y="54" width="158" height="24" rx="8" fill="#F5F7F8"/>
      <rect x="230" y="54" width="116" height="24" rx="8" fill="#E7DDFB"/>
      <text x="240" y="69" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#5D4EC8">Friday Launch · 74%</text>
      <rect x="230" y="86" width="158" height="24" rx="8" fill="#F5F7F8"/>
      <rect x="230" y="86" width="52" height="24" rx="8" fill="#DDF4EB"/>
      <text x="240" y="101" font-family="Inter, sans-serif" font-size="9.5" font-weight="600" fill="#167960">Monday · 26%</text>
      <text x="230" y="130" font-family="Inter, sans-serif" font-size="9" fill="#77788A">Anonymous · 11 votes</text>

      <!-- Participant Avatars Card -->
      <rect x="216" y="156" width="186" height="86" rx="14" fill="#F5D5E5" opacity="0.65" stroke="#E8D2DC" stroke-width="1.2"/>
      <text x="230" y="178" font-family="Manrope, sans-serif" font-size="10.5" font-weight="800" fill="#191925">Active Reviewers</text>
      <circle cx="244" cy="208" r="14" fill="#8176D9" stroke="#FFFFFF" stroke-width="2"/>
      <text x="244" y="212" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">AR</text>
      <circle cx="268" cy="208" r="14" fill="#31B995" stroke="#FFFFFF" stroke-width="2"/>
      <text x="268" y="212" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#FFFFFF">SP</text>
      <circle cx="292" cy="208" r="14" fill="#EAC36C" stroke="#FFFFFF" stroke-width="2"/>
      <text x="292" y="212" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#191925">MK</text>
      <rect x="320" y="198" width="68" height="20" rx="10" fill="#FFFFFF"/>
      <text x="354" y="211" text-anchor="middle" font-family="Inter, sans-serif" font-size="9" font-weight="700" fill="#191925">Approved</text>
    </svg>`,

    /* 6. ONBOARDING STEPS (1, 2, 3) */
    step1: `<svg viewBox="0 0 120 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="120" height="76" rx="12" fill="#E7DDFB"/>
      <rect x="18" y="16" width="84" height="44" rx="9" fill="#FFFFFF" stroke="#8176D9" stroke-width="1.3"/>
      <rect x="28" y="27" width="46" height="6" rx="3" fill="#E7DDFB"/>
      <rect x="28" y="39" width="64" height="11" rx="5.5" fill="#8176D9"/>
    </svg>`,
    step2: `<svg viewBox="0 0 120 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="120" height="76" rx="12" fill="#BBD9FA"/>
      <rect x="16" y="20" width="54" height="36" rx="8" fill="#FFFFFF" stroke="#8176D9" stroke-width="1.2"/>
      <rect x="24" y="30" width="38" height="5" rx="2.5" fill="#BBD9FA"/>
      <rect x="24" y="40" width="26" height="5" rx="2.5" fill="#D5D6E2"/>
      <circle cx="88" cy="30" r="11" fill="#FFFFFF" stroke="#8176D9" stroke-width="1.3"/>
      <circle cx="96" cy="48" r="11" fill="#DDF4EB" stroke="#31B995" stroke-width="1.3"/>
    </svg>`,
    step3: `<svg viewBox="0 0 120 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="120" height="76" rx="12" fill="#DDF4EB"/>
      <rect x="16" y="16" width="40" height="44" rx="8" fill="#FFFFFF"/>
      <rect x="64" y="16" width="40" height="20" rx="7" fill="#F7E8B1"/>
      <rect x="64" y="40" width="40" height="20" rx="7" fill="#F5D5E5"/>
      <path d="M26 38 L33 45 L46 31" stroke="#31B995" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    /* 7. FRIENDLY EMPTY STATE ILLUSTRATION */
    empty: `<svg viewBox="0 0 160 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="16" y="14" width="128" height="68" rx="14" fill="#F0EFFB" stroke="#E1DFEE" stroke-width="1.3"/>
      <rect x="34" y="26" width="58" height="44" rx="9" fill="#FFFFFF" stroke="#D9D7E6" stroke-width="1.2"/>
      <rect x="44" y="37" width="36" height="5" rx="2.5" fill="#E7DDFB"/>
      <rect x="44" y="47" width="26" height="5" rx="2.5" fill="#E8E7EF"/>
      <rect x="44" y="57" width="32" height="5" rx="2.5" fill="#DDF4EB"/>
      <circle cx="114" cy="48" r="18" fill="#DDF4EB" stroke="#31B995" stroke-width="1.4"/>
      <path d="M114 40 V56 M106 48 H122" stroke="#167960" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`,
  };

  root.OrdinaryIllustrations = SVG;
})(typeof window !== 'undefined' ? window : globalThis);
