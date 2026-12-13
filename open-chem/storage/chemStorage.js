(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});
  const DB_NAME = 'OpenChemByOpenSignDB';
  const DB_VERSION = 1;
  const PREFS_KEY = 'openchem:prefs';
  const FOLDERS_KEY = 'openchem:folders';

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('IndexedDB is unavailable in this browser.'));
      const req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('projects')) {
          const st = db.createObjectStore('projects', { keyPath: 'id' });
          st.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('customTemplates')) {
          db.createObjectStore('customTemplates', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbAll(store) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(store, 'readonly').objectStore(store).getAll();
      r.onsuccess = () => res(r.result || []);
      r.onerror = () => rej(r.error);
    });
  }

  async function idbGet(store, id) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(store, 'readonly').objectStore(store).get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  }

  async function idbPut(store, val) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(store, 'readwrite').objectStore(store).put(val);
      r.onsuccess = () => res(val);
      r.onerror = () => rej(r.error);
    });
  }

  async function idbDel(store, id) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(store, 'readwrite').objectStore(store).delete(id);
      r.onsuccess = () => res(true);
      r.onerror = () => rej(r.error);
    });
  }

  function genProjectId() {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    return 'chem_' + Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function defaultStylePreset() {
    return {
      preset: 'minimal', // minimal | acs-inspired | presentation | teaching | research | custom
      bondLength: 48,
      bondThickness: 2,
      fontSize: 14,
      fontFamily: 'Inter, system-ui, sans-serif',
      bondColor: '#171A22',
      bgColor: '#FFFFFF',
      showGrid: true,
      snapToGrid: true,
      showAtomNumbers: false,
      colorHeteroatoms: true,
    };
  }

  function getPrefs() {
    try {
      return { ...defaultStylePreset(), ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
    } catch (_) {
      return defaultStylePreset();
    }
  }

  function savePrefs(patch) {
    const merged = { ...getPrefs(), ...patch };
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(merged)); } catch (_) {}
    return merged;
  }

  function getFolders() {
    try {
      const arr = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function createFolder(name) {
    const clean = String(name || '').trim().slice(0, 48);
    if (!clean) return getFolders();
    const list = getFolders();
    if (!list.includes(clean)) {
      list.push(clean);
      try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(list)); } catch (_) {}
    }
    return list;
  }

  async function listProjects() {
    const list = await idbAll('projects');
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async function getProject(id) {
    return await idbGet('projects', id);
  }

  async function createProject({ title = 'Untitled Structure', scene = null, folder = 'My Projects', imported = false } = {}) {
    const now = Date.now();
    const s = scene ? NS.MolGraph.cloneScene(scene) : NS.MolGraph.createEmptyScene();
    const an = NS.Analysis.analyzeMolecule(s.atoms, s.bonds);
    const proj = {
      id: genProjectId(),
      title,
      folder,
      imported: Boolean(imported),
      favourite: false,
      scene: s,
      formula: an.formula.plain,
      mw: an.mw,
      notesHtml: '<p>Record reaction conditions, observations, or experimental notes here...</p>',
      nmr1H: [],
      nmr13C: [],
      exportHistory: [],
      style: getPrefs(),
      createdAt: now,
      updatedAt: now,
    };
    await idbPut('projects', proj);
    return proj;
  }

  async function saveProject(proj) {
    const an = NS.Analysis.analyzeMolecule(proj.scene?.atoms || [], proj.scene?.bonds || []);
    proj.formula = an.formula.plain;
    proj.mw = an.mw;
    proj.updatedAt = Date.now();
    await idbPut('projects', proj);
    return proj;
  }

  async function deleteProject(id) {
    return await idbDel('projects', id);
  }

  async function listCustomTemplates() {
    return await idbAll('customTemplates');
  }

  async function saveCustomTemplate({ title, category = 'Organic', scene }) {
    const an = NS.Analysis.analyzeMolecule(scene.atoms, scene.bonds);
    const tpl = {
      id: 'ctpl_' + Date.now().toString(36),
      category,
      title: title || 'Custom Template',
      formula: an.formula.plain,
      desc: 'Saved custom template',
      kind: 'custom',
      scene: NS.MolGraph.cloneScene(scene),
      createdAt: Date.now(),
    };
    await idbPut('customTemplates', tpl);
    return tpl;
  }

  async function exportAllBackup() {
    const projects = await idbAll('projects');
    const customTemplates = await idbAll('customTemplates');
    return {
      product: 'Open Chem by Open Sign',
      exportedAt: new Date().toISOString(),
      preferences: getPrefs(),
      folders: getFolders(),
      projects,
      customTemplates,
    };
  }

  async function importBackup(jsonObj) {
    let imported = 0;
    for (const p of jsonObj?.projects || []) {
      if (p && p.id && p.scene) {
        await idbPut('projects', p);
        imported++;
      }
    }
    for (const t of jsonObj?.customTemplates || []) {
      if (t && t.id && t.scene) await idbPut('customTemplates', t);
    }
    return imported;
  }

  async function clearAllLocalData() {
    for (const p of await idbAll('projects')) await idbDel('projects', p.id);
    for (const t of await idbAll('customTemplates')) await idbDel('customTemplates', t.id);
    try {
      localStorage.removeItem(PREFS_KEY);
      localStorage.removeItem(FOLDERS_KEY);
    } catch (_) {}
  }

  NS.Storage = {
    defaultStylePreset,
    getPrefs,
    savePrefs,
    getFolders,
    createFolder,
    listProjects,
    getProject,
    createProject,
    saveProject,
    deleteProject,
    listCustomTemplates,
    saveCustomTemplate,
    exportAllBackup,
    importBackup,
    clearAllLocalData,
  };
})(typeof window !== 'undefined' ? window : globalThis);
