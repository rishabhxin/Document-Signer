(function (root) {
  'use strict';

  const DB_NAME = 'OpenDocsByOpenSignDB';
  const DB_VERSION = 1;
  const AUTH_SESSION_KEY = 'opendocs:authSession';
  const SETTINGS_KEY = 'opendocs:workspaceSettings';

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('IndexedDB not supported in this browser.'));
      const req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('documents')) {
          const store = db.createObjectStore('documents', { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('customTemplates')) {
          db.createObjectStore('customTemplates', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(storeName, id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(storeName, val) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(val);
      req.onsuccess = () => resolve(val);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDelete(storeName, id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  function genId(prefix = 'doc') {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }

  function stripHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '');
    return (div.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function countWords(text) {
    const t = String(text || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }

  function getAuthSession() {
    try {
      return JSON.parse(sessionStorage.getItem(AUTH_SESSION_KEY) || localStorage.getItem(AUTH_SESSION_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  function setAuthSession(sess) {
    try {
      if (sess) {
        const raw = JSON.stringify(sess);
        localStorage.setItem(AUTH_SESSION_KEY, raw);
      } else {
        localStorage.removeItem(AUTH_SESSION_KEY);
        sessionStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch (_) {}
  }

  async function apiCall(action, method = 'GET', payload = null, queryParams = {}) {
    if (typeof window === 'undefined' || window.location.protocol === 'file:') {
      return { offline: true };
    }
    const qs = new URLSearchParams({ action, ...queryParams }).toString();
    const sess = getAuthSession();
    const headers = { 'Content-Type': 'application/json' };
    if (sess?.token) headers.Authorization = `Bearer ${sess.token}`;
    try {
      const res = await fetch(`/api/open-docs?${qs}`, {
        method,
        headers,
        body: payload && method !== 'GET' ? JSON.stringify(payload) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { error: json.error || `Request failed (${res.status})`, status: res.status };
      return json;
    } catch (_) {
      return { offline: true };
    }
  }

  function defaultPageSetup() {
    return {
      size: 'a4', // a4, a3, a5, letter, legal, custom
      customWmm: 210,
      customHmm: 297,
      orientation: 'portrait', // portrait | landscape
      marginTopMm: 22,
      marginRightMm: 22,
      marginBottomMm: 22,
      marginLeftMm: 22,
      pageColor: '#ffffff',
      pageBorder: false,
      columns: 1, // 1 | 2 | 3
      showHeader: true,
      showFooter: true,
      showPageNumbers: true,
      differentFirstPage: false,
      watermark: '',
    };
  }

  async function listDocuments() {
    const localDocs = await idbGetAll('documents');
    const sess = getAuthSession();
    if (sess?.token && navigator.onLine) {
      const res = await apiCall('list', 'GET');
      if (res && Array.isArray(res.documents)) {
        const localMap = new Map(localDocs.map((d) => [d.id, d]));
        for (const remote of res.documents) {
          const cur = localMap.get(remote.id);
          if (!cur) {
            localMap.set(remote.id, {
              ...remote,
              html: '',
              remoteOnly: true,
              pageSetup: defaultPageSetup(),
              versions: [],
              comments: [],
            });
          } else if ((remote.updatedAt || 0) > (cur.updatedAt || 0)) {
            Object.assign(cur, remote);
          }
        }
        return Array.from(localMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      }
    }
    return localDocs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async function getDocument(id, shareToken = null) {
    let doc = await idbGet('documents', id);
    if (navigator.onLine) {
      const res = await apiCall('get', 'GET', null, { id, ...(shareToken ? { share: shareToken } : {}) });
      if (res?.document) {
        if (!doc || (res.document.updatedAt || 0) >= (doc.updatedAt || 0)) {
          doc = { ...res.document, role: res.role || 'owner' };
          await idbPut('documents', doc);
        } else {
          doc.role = res.role || doc.role || 'owner';
        }
      } else if (res?.status === 403) {
        return { accessDenied: true, error: res.error };
      }
    }
    return doc;
  }

  async function createDocument({ title = 'Untitled document', html = '<p></p>', folder = 'My Documents', templateId = null } = {}) {
    const sess = getAuthSession();
    const now = Date.now();
    const plain = stripHtml(html);
    const doc = {
      id: genId('doc'),
      title,
      html,
      headerHtml: '',
      footerHtml: 'OpenDocs by Open Sign',
      pageSetup: defaultPageSetup(),
      previewText: plain.slice(0, 220),
      wordCount: countWords(plain),
      starred: false,
      trashed: false,
      archived: false,
      tags: [],
      variables: {},
      wordGoal: 0,
      signing: { status: 'Draft', recipients: [], fields: ['Signature', 'Date'], updatedAt: null },
      folder,
      templateId,
      fileType: 'OpenDocs',
      ownerName: sess?.user?.name || 'You',
      ownerEmail: sess?.user?.email || null,
      role: 'owner',
      shared: false,
      collaborators: [],
      shareLink: { enabled: false, token: genId('shr'), role: 'viewer' },
      comments: [],
      versions: [
        {
          id: genId('ver'),
          name: 'Initial version',
          savedAt: now,
          author: sess?.user?.name || 'You',
          wordCount: countWords(plain),
          html,
        },
      ],
      createdAt: now,
      updatedAt: now,
      revision: 1,
      synced: false,
    };

    await idbPut('documents', doc);
    if (navigator.onLine) {
      const res = await apiCall('save', 'POST', { document: doc, createVersion: true, versionName: 'Initial version' });
      if (res?.ok) {
        doc.synced = true;
        doc.revision = res.revision || 1;
        await idbPut('documents', doc);
      }
    }
    return doc;
  }

  async function saveDocument(doc, { createVersion = false, versionName = null, shareToken = null } = {}) {
    const now = Date.now();
    const plain = stripHtml(doc.html);
    doc.previewText = plain.slice(0, 220);
    doc.wordCount = countWords(plain);
    doc.updatedAt = now;

    if (createVersion) {
      doc.versions = Array.isArray(doc.versions) ? doc.versions : [];
      doc.versions.unshift({
        id: genId('ver'),
        name: versionName || null,
        savedAt: now,
        author: getAuthSession()?.user?.name || doc.ownerName || 'You',
        wordCount: doc.wordCount,
        html: doc.html,
      });
      doc.versions = doc.versions.slice(0, 30);
    }

    // 1. Always confirm local IndexedDB persistence first
    await idbPut('documents', doc);

    // 2. Sync to /api/open-docs when online (with 1 automatic retry)
    if (!navigator.onLine) {
      doc.synced = false;
      await idbPut('documents', doc);
      return { ok: true, status: 'offline', doc };
    }

    let res = await apiCall('save', 'POST', { document: doc, createVersion, versionName, share: shareToken });
    if (res?.offline) {
      // Pure static/local file preview — local IndexedDB save succeeded cleanly
      doc.synced = true;
      await idbPut('documents', doc);
      return { ok: true, status: 'saved-local', doc };
    }
    if (res?.error && res.status !== 403) {
      await new Promise((r) => setTimeout(r, 900));
      res = await apiCall('save', 'POST', { document: doc, createVersion, versionName, share: shareToken });
    }
    if (res?.ok) {
      doc.synced = true;
      doc.revision = res.revision || (doc.revision || 0) + 1;
      await idbPut('documents', doc);
      return { ok: true, status: 'saved', doc };
    }
    return { ok: false, status: 'error', error: res?.error || 'Could not sync document.' };
  }

  async function deleteDocumentPermanently(id) {
    await idbDelete('documents', id);
    return true;
  }

  async function saveCustomTemplate({ title, category = 'Business', desc = 'Custom reusable template', html }) {
    const tpl = {
      id: genId('ctpl'),
      category,
      title: title || 'Custom Template',
      desc,
      html,
      custom: true,
      createdAt: Date.now(),
    };
    await idbPut('customTemplates', tpl);
    return tpl;
  }

  async function listCustomTemplates() {
    return await idbGetAll('customTemplates');
  }

  function getWorkspaceSettings() {
    try {
      return {
        defaultFont: 'Inter',
        defaultPageSize: 'a4',
        spellCheck: true,
        language: 'en-IN',
        autoSaveMs: 1200,
        ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'),
      };
    } catch (_) {
      return { defaultFont: 'Inter', defaultPageSize: 'a4', spellCheck: true, language: 'en-IN', autoSaveMs: 1200 };
    }
  }

  function saveWorkspaceSettings(patch) {
    const merged = { ...getWorkspaceSettings(), ...patch };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    } catch (_) {}
    return merged;
  }

  async function exportAllLocalData() {
    const docs = await idbGetAll('documents');
    const tpls = await idbGetAll('customTemplates');
    const sess = getAuthSession();
    return {
      exportedAt: new Date().toISOString(),
      product: 'OpenDocs by Open Sign',
      account: sess?.user || null,
      settings: getWorkspaceSettings(),
      documents: docs,
      customTemplates: tpls,
    };
  }

  async function clearAllLocalData() {
    const docs = await idbGetAll('documents');
    for (const d of docs) await idbDelete('documents', d.id);
    const tpls = await idbGetAll('customTemplates');
    for (const t of tpls) await idbDelete('customTemplates', t.id);
  }


  const FOLDERS_KEY = 'opendocs:folders';

  function getFolders() {
    try {
      const saved = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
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


  const BLOCKS_KEY = 'opendocs:reusableBlocks';
  const THEMES_KEY = 'opendocs:savedThemes';

  function getReusableBlocks() {
    try {
      const saved = JSON.parse(localStorage.getItem(BLOCKS_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (_) {}
    return [
      {
        id: 'blk-sig',
        name: 'Dual Signature Block',
        html: '<table><thead><tr><th>Party A</th><th>Party B</th></tr></thead><tbody><tr><td>Name: {{name}}<br/>Signature: __________________<br/>Date: {{date}}</td><td>Company: {{company}}<br/>Signature: __________________<br/>Date: {{date}}</td></tr></tbody></table>',
      },
      {
        id: 'blk-conf',
        name: 'Confidentiality Notice',
        html: '<div class="od-callout"><strong>Confidential:</strong> This document contains proprietary information intended solely for {{company}}.</div>',
      },
      {
        id: 'blk-exec',
        name: 'Executive Summary Box',
        html: '<div class="od-textbox"><h3>Executive Summary</h3><p>Key objective, timeline ({{date}}), and budget allocation ({{amount}}).</p></div>',
      },
    ];
  }

  function saveReusableBlock({ name, html }) {
    const cleanName = String(name || 'Saved Block').trim().slice(0, 60);
    const list = getReusableBlocks();
    list.unshift({ id: `blk_${Date.now().toString(36)}`, name: cleanName, html: String(html || '') });
    try { localStorage.setItem(BLOCKS_KEY, JSON.stringify(list.slice(0, 30))); } catch (_) {}
    return list;
  }

  function deleteReusableBlock(id) {
    const list = getReusableBlocks().filter((b) => b.id !== id);
    try { localStorage.setItem(BLOCKS_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }

  function getSavedThemes() {
    try {
      const t = JSON.parse(localStorage.getItem(THEMES_KEY) || '[]');
      return Array.isArray(t) ? t : [];
    } catch (_) { return []; }
  }

  function saveCustomTheme(theme) {
    const list = getSavedThemes();
    list.unshift({ id: `thm_${Date.now().toString(36)}`, ...theme });
    try { localStorage.setItem(THEMES_KEY, JSON.stringify(list.slice(0, 12))); } catch (_) {}
    return list;
  }

  root.OpenDocsStorage = {
    getReusableBlocks,
    saveReusableBlock,
    deleteReusableBlock,
    getSavedThemes,
    saveCustomTheme,
    getFolders,
    createFolder,
    genId,
    stripHtml,
    countWords,
    defaultPageSetup,
    getAuthSession,
    setAuthSession,
    apiCall,
    listDocuments,
    getDocument,
    createDocument,
    saveDocument,
    deleteDocumentPermanently,
    saveCustomTemplate,
    listCustomTemplates,
    getWorkspaceSettings,
    saveWorkspaceSettings,
    exportAllLocalData,
    clearAllLocalData,
  };
})(typeof window !== 'undefined' ? window : globalThis);
