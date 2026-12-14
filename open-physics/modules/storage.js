(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});
  const DB_NAME = 'OpenPhysicsByOpenSignDB';
  const DB_VER = 1;
  const PREFS_KEY = 'openphysics:prefs';

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('IndexedDB unavailable.'));
      const req = root.indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('items')) {
          const st = db.createObjectStore('items', { keyPath: 'id' });
          st.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbAll() {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction('items', 'readonly').objectStore('items').getAll();
      r.onsuccess = () => res((r.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      r.onerror = () => rej(r.error);
    });
  }

  async function idbPut(val) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction('items', 'readwrite').objectStore('items').put(val);
      r.onsuccess = () => res(val);
      r.onerror = () => rej(r.error);
    });
  }

  async function idbDel(id) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction('items', 'readwrite').objectStore('items').delete(id);
      r.onsuccess = () => res(true);
      r.onerror = () => rej(r.error);
    });
  }

  function uid(pfx = 'exp') {
    return `${pfx}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  async function saveItem({ id = null, kind = 'experiment', title = 'Untitled Experiment', folder = 'My Experiments', tags = [], summary = '', notes = '', payload = {} }) {
    const now = Date.now();
    const item = {
      id: id || uid(kind.slice(0, 3)),
      kind, // experiment | simulation | note | graph | calculation
      title,
      folder,
      tags,
      summary,
      notes,
      payload,
      updatedAt: now,
    };
    return await idbPut(item);
  }

  async function exportBackup() {
    const items = await idbAll();
    return {
      product: 'OpenPhysics by Open Sign',
      exportedAt: new Date().toISOString(),
      items,
    };
  }

  async function importBackup(obj) {
    let n = 0;
    for (const it of obj?.items || []) {
      if (it && it.id && it.title) { await idbPut(it); n++; }
    }
    return n;
  }

  async function clearAll() {
    for (const it of await idbAll()) await idbDel(it.id);
    try { localStorage.removeItem(PREFS_KEY); } catch (_) {}
  }

  function triggerDownload(blob, filename) {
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
   * Generate a clean structured PDF Experiment Report via pdf-lib
   */
  async function exportExperimentPdf({ title, objective, theory, result, conclusion, rows = [], notes = '' }) {
    if (!root.PDFLib) throw new Error('pdf-lib is still loading — please retry in a moment.');
    const { PDFDocument, StandardFonts, rgb } = root.PDFLib;
    const doc = await PDFDocument.create();
    doc.setTitle(title || 'OpenPhysics Experiment Report');
    doc.setCreator('OpenPhysics by Open Sign (https://www.opensign.in/open-physics)');
    const page = doc.addPage([595, 842]);
    const fBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fReg = await doc.embedFont(StandardFonts.Helvetica);
    const safe = (s) => String(s || '').replace(/[^\x20-\xFF]/g, ' ');

    let y = 792;
    const drawWrap = (text, font, size, color) => {
      const words = safe(text).split(/\s+/);
      let line = '';
      for (const w of words) {
        const next = line ? `${line} ${w}` : w;
        if (next.length > 88) {
          if (y > 54) { page.drawText(line, { x: 46, y, size, font, color }); y -= size + 5; }
          line = w;
        } else line = next;
      }
      if (line && y > 54) { page.drawText(line, { x: 46, y, size, font, color }); y -= size + 7; }
    };

    page.drawText(safe(title || 'OpenPhysics Lab Report'), { x: 46, y, size: 17, font: fBold, color: rgb(0.13, 0.14, 0.23) });
    y -= 20;
    page.drawText('OpenPhysics by Open Sign — Simulated Virtual Laboratory Report (Not physical lab equipment)', { x: 46, y, size: 9, font: fReg, color: rgb(0.33, 0.34, 0.85) });
    y -= 22;

    if (objective) { drawWrap('Objective', fBold, 11, rgb(0.13, 0.14, 0.23)); drawWrap(objective, fReg, 10, rgb(0.25, 0.28, 0.36)); }
    if (theory) { drawWrap('Theory & Equations', fBold, 11, rgb(0.13, 0.14, 0.23)); drawWrap(theory, fReg, 10, rgb(0.25, 0.28, 0.36)); }

    if (rows.length) {
      drawWrap('Simulated Observations', fBold, 11, rgb(0.13, 0.14, 0.23));
      rows.slice(0, 12).forEach((r, idx) => {
        drawWrap(`Trial ${idx + 1}: x = ${r.x}, y = ${r.y}, Derived = ${Number(r.derived).toFixed(3)} ${r.derivedUnit || ''} (${r.extra || ''})`, fReg, 9.5, rgb(0.2, 0.22, 0.3));
      });
    }

    if (result) { drawWrap('Result', fBold, 11, rgb(0.13, 0.14, 0.23)); drawWrap(result, fBold, 10, rgb(0.3, 0.6, 0.47)); }
    if (conclusion) { drawWrap('Conclusion', fBold, 11, rgb(0.13, 0.14, 0.23)); drawWrap(conclusion, fReg, 10, rgb(0.25, 0.28, 0.36)); }
    if (notes) { drawWrap('Notes', fBold, 11, rgb(0.13, 0.14, 0.23)); drawWrap(notes, fReg, 10, rgb(0.25, 0.28, 0.36)); }

    page.drawText(`Generated locally via OpenPhysics by Open Sign on ${new Date().toLocaleDateString()}`, { x: 46, y: 26, size: 8.5, font: fReg, color: rgb(0.47, 0.5, 0.58) });
    const bytes = await doc.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }

  OP.Storage = {
    listItems: idbAll,
    saveItem,
    deleteItem: idbDel,
    exportBackup,
    importBackup,
    clearAll,
    triggerDownload,
    exportExperimentPdf,
  };
})(typeof window !== 'undefined' ? window : globalThis);
