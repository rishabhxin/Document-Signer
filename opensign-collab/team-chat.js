(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '🙌', '🔥', '🚀', '✅', '💡', '👏', '🤔'];
  const ALLOWED_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'xlsx', 'csv', 'txt', 'zip']);
  const MAX_ATTACH_BYTES = 5 * 1024 * 1024; // 5 MB
  const CHUNK_SIZE = 44 * 1024; // 44 KB safe WebRTC DataChannel chunk

  const SAVED_KEY = 'osc_chat_saved_v1';
  const MUTED_KEY = 'osc_chat_muted_v1';
  const READ_KEY = 'osc_chat_lastread_v1';
  const DRAFTS_KEY = 'osc_chat_drafts_v1';

  const state = {
    activeConvId: 'ch_general',
    rightMode: null, // null | 'details' | 'thread' | 'search' | 'saved' | 'pinned'
    activeThreadMsgId: null,
    editingMsgId: null,
    stagedAttachments: [],
    threadAttachments: [],
    visibleLimit: 80,
    emojiTarget: null, // 'composer' | messageId
    mentionQuery: null,
    mentionStartIdx: -1,
    searchDebounce: null,
    awayTimer: null,
    myPresence: 'online',
    presenceMap: new Map(), // participantId -> 'online' | 'away' | 'offline' | 'reconnecting'
    incomingChunks: new Map(), // transferId -> { meta, parts[], received }
    pendingTimers: new Map(),
    enterToSend: true,
    desktopNotifEnabled: false,
    showArchived: false,
    navCollapsed: false,
  };

  function core() {
    return window.__osCollabCore;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  function uid(prefix = 'm') {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    return `${prefix}_${Date.now().toString(36)}_${Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }

  function loadJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; }
    catch { return fallback; }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function initialsOf(name) {
    const parts = String(name || 'G').trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : (parts[0]?.slice(0, 2) || 'GU').toUpperCase();
  }

  function fmtTime(ts) {
    return new Date(ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function fmtDay(ts) {
    const d = new Date(ts);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yest = new Date(Date.now() - 86400000);
    if (d.toDateString() === yest.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function fmtBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  /* =========================================================================
     1. DATA MODEL & PERMISSIONS
     ========================================================================= */
  function ensureChatData(ws) {
    if (!ws) return null;
    if (!ws.chat || typeof ws.chat !== 'object') {
      ws.chat = { conversations: [], messages: [] };
    }
    if (!Array.isArray(ws.chat.conversations)) ws.chat.conversations = [];
    if (!Array.isArray(ws.chat.messages)) ws.chat.messages = [];

    const defaults = [
      {
        conversationId: 'ch_general',
        workspaceId: ws.id,
        type: 'public',
        name: 'general',
        description: 'General workspace conversations and quick updates.',
        participantIds: [],
        createdAt: ws.createdAt || Date.now(),
        createdBy: 'system',
        permissions: { postRole: 'editor' },
        pinned: true,
        archivedAt: null,
      },
      {
        conversationId: 'ch_announcements',
        workspaceId: ws.id,
        type: 'announcement',
        name: 'announcements',
        description: 'Important workspace updates and pinned milestones.',
        participantIds: [],
        createdAt: ws.createdAt || Date.now(),
        createdBy: 'system',
        permissions: { postRole: 'host' },
        pinned: false,
        archivedAt: null,
      },
      {
        conversationId: 'ch_random',
        workspaceId: ws.id,
        type: 'public',
        name: 'random',
        description: 'Informal conversations, ideas, and team check-ins.',
        participantIds: [],
        createdAt: ws.createdAt || Date.now(),
        createdBy: 'system',
        permissions: { postRole: 'editor' },
        pinned: false,
        archivedAt: null,
      },
    ];

    for (const def of defaults) {
      if (!ws.chat.conversations.some((c) => c.conversationId === def.conversationId)) {
        ws.chat.conversations.push(def);
      }
    }
    return ws.chat;
  }

  function canAccessConversation(conv, userId, role) {
    if (!conv) return false;
    if (conv.type === 'public' || conv.type === 'announcement') return true;
    if (conv.type === 'dm') return Array.isArray(conv.participantIds) && conv.participantIds.includes(userId);
    if (conv.type === 'private') {
      if (role === 'host') return true;
      return Array.isArray(conv.participantIds) && conv.participantIds.includes(userId);
    }
    return false;
  }

  function canPostInConversation(conv, role) {
    if (!conv || conv.archivedAt) return false;
    if (role === 'viewer') return false;
    if (conv.type === 'announcement' && conv.permissions?.postRole === 'host') {
      return role === 'host';
    }
    return role === 'host' || role === 'editor';
  }

  function canManageChannels(role) {
    return role === 'host' || role === 'editor';
  }

  function canPinMessages(role) {
    return role === 'host' || role === 'editor';
  }

  function getAccessibleConversations() {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me) return [];
    const chat = ensureChatData(ws);
    return chat.conversations.filter((conv) => canAccessConversation(conv, me.id, me.role));
  }

  function getActiveConversation() {
    const list = getAccessibleConversations();
    let active = list.find((x) => x.conversationId === state.activeConvId);
    if (!active && list.length) {
      active = list.find((x) => !x.archivedAt) || list[0];
      state.activeConvId = active.conversationId;
    }
    return active || null;
  }

  function getDmPeer(conv) {
    const c = core();
    const me = c?.getMe?.();
    const others = (conv.participantIds || []).filter((id) => id !== me?.id);
    const peerId = others[0] || me?.id;
    const activeParts = c?.getParticipants?.() || [];
    const live = activeParts.find((p) => p.id === peerId);
    if (live) return live;
    const meta = conv.participantMeta?.[peerId];
    return meta || { id: peerId, name: conv.name || 'Participant', color: '#77788A', role: 'editor' };
  }

  function getConversationDisplayName(conv) {
    if (!conv) return '';
    if (conv.type === 'dm') return getDmPeer(conv).name;
    return conv.name;
  }

  function getOrCreateDm(targetParticipant) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me || !targetParticipant || targetParticipant.id === me.id) return null;

    const chat = ensureChatData(ws);
    const ids = [me.id, targetParticipant.id].sort();
    const dmId = `dm_${ids[0]}_${ids[1]}`;
    let conv = chat.conversations.find((x) => x.conversationId === dmId);
    if (!conv) {
      conv = {
        conversationId: dmId,
        workspaceId: ws.id,
        type: 'dm',
        name: targetParticipant.name,
        description: `Direct conversation between ${me.name} and ${targetParticipant.name}`,
        participantIds: ids,
        participantMeta: {
          [me.id]: { id: me.id, name: me.name, color: me.color },
          [targetParticipant.id]: { id: targetParticipant.id, name: targetParticipant.name, color: targetParticipant.color },
        },
        createdAt: Date.now(),
        createdBy: me.id,
        permissions: { postRole: 'editor' },
        pinned: false,
        archivedAt: null,
      };
      chat.conversations.push(conv);
      c.Sync.send({ type: 'chat:conv:upsert', conversation: conv, targetIds: ids });
      c.scheduleAutosave();
    }
    return conv;
  }

  /* =========================================================================
     2. SAFE MARKDOWN FORMATTING & MENTION PARSING
     ========================================================================= */
  function extractMentions(text) {
    const found = new Set();
    const re = /@([A-Za-z0-9_.-]{2,32})/g;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      found.add(m[1].toLowerCase());
    }
    return Array.from(found);
  }

  function formatMessageHtml(rawText) {
    const meName = (core()?.getMe?.()?.name || '').toLowerCase().replace(/\s+/g, '');
    const text = String(rawText || '');

    // Extract fenced code blocks first so inner text is preserved literally
    const codeBlocks = [];
    let safe = esc(text).replace(/```([\s\S]*?)```/g, (_, inner) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code>${inner.replace(/^\n+|\n+$/g, '')}</code></pre>`);
      return `@@CODEBLOCK_${idx}@@`;
    });

    // Inline code
    const inlineCodes = [];
    safe = safe.replace(/`([^`\n]+)`/g, (_, inner) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code>${inner}</code>`);
      return `@@INLINECODE_${idx}@@`;
    });

    // Safe URLs (http/https only)
    safe = safe.replace(/\b(https?:\/\/[^\s<]+)/gi, (url) => {
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });

    // Bold, italic, strikethrough
    safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    safe = safe.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

    // Mentions
    safe = safe.replace(/(^|\s)(@[A-Za-z0-9_.-]{2,32})/g, (_, lead, tag) => {
      const handle = tag.slice(1).toLowerCase();
      const isMe = handle === 'everyone' || handle === 'here' || (meName && meName.startsWith(handle));
      return `${lead}<span class="tc-mention${isMe ? ' is-me' : ''}">${tag}</span>`;
    });

    // Simple bulleted & numbered list rendering
    const lines = safe.split('\n');
    const out = [];
    let listType = null;
    for (const line of lines) {
      const ul = line.match(/^\s*[-*]\s+(.+)$/);
      const ol = line.match(/^\s*\d+\.\s+(.+)$/);
      if (ul) {
        if (listType !== 'ul') { if (listType) out.push(`</${listType}>`); out.push('<ul>'); listType = 'ul'; }
        out.push(`<li>${ul[1]}</li>`);
      } else if (ol) {
        if (listType !== 'ol') { if (listType) out.push(`</${listType}>`); out.push('<ol>'); listType = 'ol'; }
        out.push(`<li>${ol[1]}</li>`);
      } else {
        if (listType) { out.push(`</${listType}>`); listType = null; }
        out.push(line);
      }
    }
    if (listType) out.push(`</${listType}>`);

    safe = out.join('\n').replace(/\n/g, '<br>');
    safe = safe.replace(/@@INLINECODE_(\d+)@@/g, (_, i) => inlineCodes[Number(i)] || '');
    safe = safe.replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || '');
    return safe;
  }

  /* =========================================================================
     3. UNREAD COUNTS, MUTES, DRAFTS & NOTIFICATIONS
     ========================================================================= */
  function getMutedSet() {
    return new Set(loadJson(MUTED_KEY, []));
  }

  function toggleMute(convId) {
    const set = getMutedSet();
    if (set.has(convId)) set.delete(convId);
    else set.add(convId);
    saveJson(MUTED_KEY, Array.from(set));
    renderAllChat();
  }

  function getLastReadMap() {
    return loadJson(READ_KEY, {});
  }

  function markConversationRead(convId) {
    const ws = core()?.getWorkspace?.();
    if (!ws || !convId) return;
    const map = getLastReadMap();
    map[`${ws.id}:${convId}`] = Date.now();
    saveJson(READ_KEY, map);
    updateGlobalUnreadBadges();
  }

  function getUnreadCountFor(convId) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me) return 0;
    const chat = ensureChatData(ws);
    const lastRead = getLastReadMap()[`${ws.id}:${convId}`] || 0;
    return chat.messages.filter(
      (m) => m.conversationId === convId && !m.deletedAt && m.senderId !== me.id && m.createdAt > lastRead
    ).length;
  }

  function getTotalUnreadCount() {
    const muted = getMutedSet();
    let total = 0;
    for (const conv of getAccessibleConversations()) {
      if (conv.archivedAt || muted.has(conv.conversationId)) continue;
      total += getUnreadCountFor(conv.conversationId);
    }
    return total;
  }

  function updateGlobalUnreadBadges() {
    const total = getTotalUnreadCount();
    const text = total > 99 ? '99+' : String(total);
    ['side-badge-chat', 'mob-badge-chat', 'top-badge-chat'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = text;
      el.classList.toggle('hidden', total === 0);
    });
  }

  function notifyIncomingMessage(msg, conv) {
    const c = core();
    const me = c?.getMe?.();
    if (!me || msg.senderId === me.id) return;
    if (getMutedSet().has(conv.conversationId)) return;

    const myHandle = (me.name || '').toLowerCase().replace(/\s+/g, '');
    const isMention = (msg.mentions || []).some((m) => m === 'everyone' || m === 'here' || (myHandle && myHandle.startsWith(m)));
    const isDm = conv.type === 'dm';
    const isChatOpen = $('tab-chat')?.classList.contains('active') && state.activeConvId === conv.conversationId;

    const prefix = isDm ? `DM from ${msg.senderDisplayName}` : isMention ? `${msg.senderDisplayName} mentioned you in #${conv.name}` : `#${conv.name} · ${msg.senderDisplayName}`;
    const snippet = (msg.content || (msg.attachments?.length ? `Shared ${msg.attachments.length} file(s)` : '')).slice(0, 72);

    if (!isChatOpen) {
      window.__osCollabUI?.pushNotification?.(`${prefix}: ${snippet}`);
      if (isMention || isDm || conv.type === 'announcement') {
        c.showToast(`${prefix}: ${snippet}`);
      }
    }

    if (state.desktopNotifEnabled && 'Notification' in window && Notification.permission === 'granted' && (document.hidden || !isChatOpen)) {
      try {
        new Notification(prefix, { body: snippet, icon: '/assets/fav.png' });
      } catch {}
    }
  }

  /* =========================================================================
     4. REAL-TIME SYNC & CHUNKED P2P ATTACHMENT DELIVERY
     ========================================================================= */
  function sendChatPayload(payload) {
    const c = core();
    if (!c) return;
    c.Sync.send(payload);
  }

  function sendChunkedMessage(msg, targetIds = null) {
    const raw = JSON.stringify({ type: 'chat:msg', message: msg, targetIds });
    if (raw.length <= CHUNK_SIZE) {
      sendChatPayload({ type: 'chat:msg', message: msg, targetIds });
      return;
    }
    const transferId = uid('xfer');
    const totalChunks = Math.ceil(raw.length / CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i++) {
      const chunk = raw.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      sendChatPayload({
        type: 'chat:chunk',
        transferId,
        index: i,
        total: totalChunks,
        data: chunk,
        targetIds,
      });
    }
  }

  function handleIncomingSync(msg) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me || !msg) return false;
    const chat = ensureChatData(ws);

    // Handle reassembled chunked messages
    if (msg.type === 'chat:chunk') {
      if (Array.isArray(msg.targetIds) && !msg.targetIds.includes(me.id)) return true;
      let rec = state.incomingChunks.get(msg.transferId);
      if (!rec) {
        rec = { parts: new Array(msg.total), received: 0 };
        state.incomingChunks.set(msg.transferId, rec);
      }
      if (!rec.parts[msg.index]) {
        rec.parts[msg.index] = msg.data;
        rec.received++;
      }
      if (rec.received >= msg.total) {
        state.incomingChunks.delete(msg.transferId);
        try {
          const assembled = JSON.parse(rec.parts.join(''));
          handleIncomingSync(assembled);
        } catch {}
      }
      return true;
    }

    if (msg.type === 'chat:presence') {
      state.presenceMap.set(msg.senderId, msg.presence || 'online');
      renderNavPanel();
      renderConversationHeader();
      return true;
    }

    if (msg.type === 'chat:conv:upsert') {
      const conv = msg.conversation;
      if (!conv || !conv.conversationId) return true;
      if (Array.isArray(msg.targetIds) && !msg.targetIds.includes(me.id) && me.role !== 'host') return true;
      const idx = chat.conversations.findIndex((x) => x.conversationId === conv.conversationId);
      if (idx >= 0) chat.conversations[idx] = conv;
      else chat.conversations.push(conv);
      c.scheduleAutosave();
      renderAllChat();
      return true;
    }

    if (msg.type === 'chat:conv:delete') {
      const sender = c.getParticipants().find((p) => p.id === msg.senderId);
      if (sender && sender.role !== 'host' && sender.role !== 'editor') return true;
      chat.conversations = chat.conversations.filter((x) => x.conversationId !== msg.conversationId);
      chat.messages = chat.messages.filter((m) => m.conversationId !== msg.conversationId);
      if (state.activeConvId === msg.conversationId) state.activeConvId = 'ch_general';
      c.scheduleAutosave();
      renderAllChat();
      return true;
    }

    if (msg.type === 'chat:msg') {
      const incoming = msg.message;
      if (!incoming || !incoming.messageId) return true;
      const conv = chat.conversations.find((x) => x.conversationId === incoming.conversationId);
      if (!conv || !canAccessConversation(conv, me.id, me.role)) return true;

      // Enforce sender role permission on received message
      const senderPart = c.getParticipants().find((p) => p.id === incoming.senderId);
      if (senderPart && !canPostInConversation(conv, senderPart.role)) return true;

      // Deduplicate by messageId
      if (!chat.messages.some((m) => m.messageId === incoming.messageId)) {
        chat.messages.push({ ...incoming, deliveryStatus: 'delivered' });
        c.scheduleAutosave();
        // Send delivery ACK back
        sendChatPayload({ type: 'chat:ack', messageId: incoming.messageId, conversationId: incoming.conversationId });
        notifyIncomingMessage(incoming, conv);
        if ($('tab-chat')?.classList.contains('active') && state.activeConvId === incoming.conversationId) {
          markConversationRead(incoming.conversationId);
        }
        renderAllChat();
      }
      return true;
    }

    if (msg.type === 'chat:ack') {
      const target = chat.messages.find((m) => m.messageId === msg.messageId);
      if (target && target.senderId === me.id) {
        target.deliveryStatus = 'delivered';
        clearTimeout(state.pendingTimers.get(msg.messageId));
        state.pendingTimers.delete(msg.messageId);
        c.scheduleAutosave();
        renderMessages();
        if (state.rightMode === 'thread') renderRightPanel();
      }
      return true;
    }

    if (msg.type === 'chat:msg:update') {
      const target = chat.messages.find((m) => m.messageId === msg.messageId);
      if (!target) return true;
      // Only original author may edit/delete content; host/editor may pin
      if (msg.patch?.content !== undefined && target.senderId !== msg.senderId) return true;
      if (msg.patch?.deletedAt && target.senderId !== msg.senderId) {
        const senderPart = c.getParticipants().find((p) => p.id === msg.senderId);
        if (senderPart?.role !== 'host') return true;
      }
      Object.assign(target, msg.patch);
      c.scheduleAutosave();
      renderAllChat();
      return true;
    }

    if (msg.type === 'chat:react') {
      const target = chat.messages.find((m) => m.messageId === msg.messageId);
      if (!target) return true;
      applyReactionLocally(target, msg.emoji, msg.userId, msg.userName);
      c.scheduleAutosave();
      renderMessages();
      if (state.rightMode === 'thread') renderRightPanel();
      return true;
    }

    return false;
  }

  /* =========================================================================
     5. MESSAGE CREATION, EDITING, DELETION, REACTIONS, PIN & SAVE
     ========================================================================= */
  function sendMessage({ text, replyToMessageId = null, attachments = [] }) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    const conv = getActiveConversation();
    if (!ws || !me || !conv) return;

    if (!canPostInConversation(conv, me.role)) {
      c.showToast(conv.type === 'announcement' ? 'Only the Host can post in #announcements.' : 'Viewer mode cannot send messages.');
      return;
    }

    const clean = String(text || '').trim();
    if (!clean && !attachments.length) return;

    // Editing an existing own message
    if (state.editingMsgId && !replyToMessageId) {
      const chat = ensureChatData(ws);
      const target = chat.messages.find((m) => m.messageId === state.editingMsgId);
      if (target && target.senderId === me.id && !target.deletedAt) {
        const patch = { content: clean, editedAt: Date.now(), mentions: extractMentions(clean) };
        Object.assign(target, patch);
        sendChatPayload({ type: 'chat:msg:update', messageId: target.messageId, patch });
        c.scheduleAutosave();
        c.showToast('Message updated.');
      }
      cancelComposerMode();
      renderAllChat();
      return;
    }

    const offline = !navigator.onLine;
    const peersCount = (c.getParticipants?.() || []).length;
    const initialStatus = offline ? 'failed' : peersCount > 1 ? 'pending' : 'sent';

    const msgObj = {
      messageId: uid('msg'),
      workspaceId: ws.id,
      conversationId: conv.conversationId,
      senderId: me.id,
      senderDisplayName: me.name,
      senderColor: me.color,
      content: clean,
      contentType: 'markdown',
      createdAt: Date.now(),
      editedAt: null,
      replyToMessageId: replyToMessageId || null,
      attachments: attachments.map((a) => ({ ...a })),
      reactions: {},
      mentions: extractMentions(clean),
      pinned: false,
      deletedAt: null,
      deliveryStatus: initialStatus,
    };

    const chat = ensureChatData(ws);
    chat.messages.push(msgObj);
    c.scheduleAutosave();

    if (!offline) {
      const targetIds = conv.type === 'dm' || conv.type === 'private' ? conv.participantIds : null;
      sendChunkedMessage(msgObj, targetIds);
      if (peersCount > 1) {
        const timer = setTimeout(() => {
          if (msgObj.deliveryStatus === 'pending') {
            msgObj.deliveryStatus = 'sent';
            renderMessages();
          }
        }, 1800);
        state.pendingTimers.set(msgObj.messageId, timer);
      }
    } else {
      c.showToast('Offline: message saved locally as failed. Click Retry when online.');
    }

    markConversationRead(conv.conversationId);
    renderAllChat();
    scrollMessagesToBottom();
  }

  function retryMessage(messageId) {
    const c = core();
    const ws = c?.getWorkspace?.();
    if (!ws) return;
    if (!navigator.onLine) return c.showToast('Still offline. Reconnect to retry.');
    const chat = ensureChatData(ws);
    const msg = chat.messages.find((m) => m.messageId === messageId);
    const conv = chat.conversations.find((x) => x.conversationId === msg?.conversationId);
    if (!msg || !conv) return;
    msg.deliveryStatus = 'sent';
    const targetIds = conv.type === 'dm' || conv.type === 'private' ? conv.participantIds : null;
    sendChunkedMessage(msg, targetIds);
    c.scheduleAutosave();
    renderMessages();
    c.showToast('Message resent.');
  }

  function applyReactionLocally(msg, emoji, userId, userName) {
    if (!msg.reactions) msg.reactions = {};
    if (!Array.isArray(msg.reactions[emoji])) msg.reactions[emoji] = [];
    const idx = msg.reactions[emoji].findIndex((r) => r.userId === userId);
    if (idx >= 0) {
      msg.reactions[emoji].splice(idx, 1);
      if (!msg.reactions[emoji].length) delete msg.reactions[emoji];
    } else {
      msg.reactions[emoji].push({ userId, userName });
    }
  }

  function toggleReaction(messageId, emoji) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me || me.role === 'viewer') return;
    const chat = ensureChatData(ws);
    const msg = chat.messages.find((m) => m.messageId === messageId);
    if (!msg || msg.deletedAt) return;
    applyReactionLocally(msg, emoji, me.id, me.name);
    sendChatPayload({ type: 'chat:react', messageId, emoji, userId: me.id, userName: me.name });
    c.scheduleAutosave();
    renderMessages();
    if (state.rightMode === 'thread') renderRightPanel();
  }

  function togglePinMessage(messageId) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me || !canPinMessages(me.role)) return c.showToast('Only Host or Editor can pin messages.');
    const chat = ensureChatData(ws);
    const msg = chat.messages.find((m) => m.messageId === messageId);
    if (!msg || msg.deletedAt) return;
    msg.pinned = !msg.pinned;
    sendChatPayload({ type: 'chat:msg:update', messageId, patch: { pinned: msg.pinned } });
    c.scheduleAutosave();
    renderAllChat();
    c.showToast(msg.pinned ? 'Message pinned to channel.' : 'Message unpinned.');
  }

  function toggleSaveMessage(msg) {
    const list = loadJson(SAVED_KEY, []);
    const idx = list.findIndex((s) => s.messageId === msg.messageId);
    if (idx >= 0) {
      list.splice(idx, 1);
      core()?.showToast('Removed from Saved Messages.');
    } else {
      const conv = getAccessibleConversations().find((x) => x.conversationId === msg.conversationId);
      list.unshift({
        messageId: msg.messageId,
        conversationId: msg.conversationId,
        convName: conv ? getConversationDisplayName(conv) : 'chat',
        senderDisplayName: msg.senderDisplayName,
        content: msg.content,
        createdAt: msg.createdAt,
        savedAt: Date.now(),
      });
      core()?.showToast('Saved locally for personal reference.');
    }
    saveJson(SAVED_KEY, list.slice(0, 100));
    if (state.rightMode === 'saved') renderRightPanel();
  }

  function deleteMessage(messageId) {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me) return;
    const chat = ensureChatData(ws);
    const msg = chat.messages.find((m) => m.messageId === messageId);
    if (!msg) return;
    if (msg.senderId !== me.id && me.role !== 'host') return c.showToast('You can only delete your own messages.');
    if (!confirm('Delete this message for everyone in the conversation?')) return;

    const patch = { deletedAt: Date.now(), content: '', attachments: [], pinned: false };
    Object.assign(msg, patch);
    sendChatPayload({ type: 'chat:msg:update', messageId, patch });
    c.scheduleAutosave();
    renderAllChat();
    c.showToast('Message deleted.');
  }

  function forwardMessage(msg) {
    const convs = getAccessibleConversations().filter((x) => !x.archivedAt && x.conversationId !== msg.conversationId && canPostInConversation(x, core()?.getMe?.()?.role));
    if (!convs.length) return core()?.showToast('No other writable channel available.');
    const names = convs.map((x, i) => `${i + 1}. ${x.type === 'dm' ? '@' : '#'}${getConversationDisplayName(x)}`).join('\n');
    const pick = prompt(`Forward message to which conversation? Enter number:\n${names}`, '1');
    const idx = parseInt(pick, 10) - 1;
    if (Number.isNaN(idx) || !convs[idx]) return;
    const prevConv = state.activeConvId;
    state.activeConvId = convs[idx].conversationId;
    sendMessage({ text: `> Forwarded from ${msg.senderDisplayName}:\n${msg.content}`, attachments: msg.attachments || [] });
    state.activeConvId = prevConv;
    renderAllChat();
    core()?.showToast(`Forwarded to ${getConversationDisplayName(convs[idx])}.`);
  }

  /* =========================================================================
     6. ATTACHMENTS (VALIDATION, SAFE SVG & LOCAL/P2P METADATA)
     ========================================================================= */
  async function readValidatedAttachment(file) {
    if (!file) return null;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      core()?.showToast(`Unsupported file type (.${ext}). Allowed: PDF, PNG, JPG, WebP, DOCX, XLSX, CSV, TXT, ZIP.`);
      return null;
    }
    if (file.size > MAX_ATTACH_BYTES) {
      core()?.showToast(`"${file.name}" exceeds the 5 MB browser transfer limit.`);
      return null;
    }
    const cleanName = file.name.replace(/[/\\:*?"<>|]/g, '_').slice(0, 120);
    const dataUrl = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('Read error'));
      r.readAsDataURL(file);
    });
    return {
      id: uid('att'),
      name: cleanName,
      ext,
      mime: file.type || 'application/octet-stream',
      size: file.size,
      dataUrl,
      transport: (core()?.getParticipants?.() || []).length > 1 ? 'P2P Shared' : 'Stored Locally',
    };
  }

  /* =========================================================================
     7. RENDERING — PANEL A, PANEL B, PANEL C & MOBILE SCREENS
     ========================================================================= */
  function setMobileScreen(scr) {
    const shell = $('tc-shell');
    if (shell) shell.dataset.tcScreen = scr; // 'list' | 'chat' | 'right'
  }

  function renderAllChat() {
    if (!core()?.getWorkspace?.()) return;
    updateGlobalUnreadBadges();
    updateChatConnChip();
    renderNavPanel();
    renderConversationHeader();
    renderMessages();
    renderRightPanel();
    renderStagedAttachments();
  }

  function updateChatConnChip() {
    const chip = $('tc-conn-chip');
    if (!chip) return;
    const c = core();
    const parts = c?.getParticipants?.() || [];
    chip.classList.remove('is-warn', 'is-off');
    if (!navigator.onLine) {
      chip.textContent = 'Offline';
      chip.classList.add('is-off');
    } else if (c?.Sync?.dc?.readyState === 'open') {
      chip.textContent = 'P2P Connected';
    } else if (parts.length > 1) {
      chip.textContent = `Connected (${parts.length})`;
    } else {
      chip.textContent = 'Connected (Local)';
    }
  }

  function renderNavPanel() {
    const chList = $('tc-channels-list');
    const dmList = $('tc-dms-list');
    const archList = $('tc-archived-list');
    const archWrap = $('tc-archived-wrap');
    if (!chList || !dmList) return;

    const c = core();
    const me = c?.getMe?.();
    const q = ($('tc-nav-search')?.value || '').trim().toLowerCase();
    const muted = getMutedSet();
    const allConvs = getAccessibleConversations();

    const channels = allConvs
      .filter((x) => x.type !== 'dm' && !x.archivedAt)
      .filter((x) => !q || x.name.toLowerCase().includes(q) || (x.description || '').toLowerCase().includes(q))
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

    const archived = allConvs.filter((x) => x.type !== 'dm' && !!x.archivedAt);

    chList.innerHTML = channels.map((ch) => {
      const unread = getUnreadCountFor(ch.conversationId);
      const isMuted = muted.has(ch.conversationId);
      const icon = ch.type === 'private' ? '🔒' : ch.type === 'announcement' ? '📢' : '#';
      return `
        <button type="button" class="tc-conv-item${ch.conversationId === state.activeConvId ? ' is-active' : ''}${unread && !isMuted ? ' is-unread' : ''}${isMuted ? ' is-muted' : ''}" data-open-conv="${esc(ch.conversationId)}">
          <span class="tc-conv-icon" aria-hidden="true">${icon}</span>
          <span class="tc-conv-name">${esc(ch.name)}</span>
          ${ch.pinned ? '<span style="font-size:10px;opacity:0.65" title="Pinned">📌</span>' : ''}
          ${isMuted ? '<span style="font-size:10px" title="Muted">🔇</span>' : ''}
          ${unread && !isMuted ? `<span class="tc-unread-pill">${unread}</span>` : ''}
        </button>`;
    }).join('') || '<div class="hint" style="padding:6px 8px">No matching channels.</div>';

    // Archived channels
    if (archWrap && archList) {
      archWrap.classList.toggle('hidden', archived.length === 0);
      archList.innerHTML = archived.map((ch) => `
        <button type="button" class="tc-conv-item${ch.conversationId === state.activeConvId ? ' is-active' : ''}" data-open-conv="${esc(ch.conversationId)}" style="opacity:0.7">
          <span class="tc-conv-icon">#</span>
          <span class="tc-conv-name">${esc(ch.name)} (archived)</span>
        </button>`).join('');
    }

    // Direct Messages: active room peers + existing DM threads
    const existingDms = allConvs.filter((x) => x.type === 'dm');
    const dmPeerIds = new Set();
    const dmRows = [];

    for (const dm of existingDms) {
      const peer = getDmPeer(dm);
      if (q && !peer.name.toLowerCase().includes(q)) continue;
      dmPeerIds.add(peer.id);
      const livePeer = (c?.getParticipants?.() || []).find((p) => p.id === peer.id);
      const pres = !livePeer ? 'offline' : (state.presenceMap.get(peer.id) || 'online');
      const unread = getUnreadCountFor(dm.conversationId);
      const isMuted = muted.has(dm.conversationId);
      dmRows.push(`
        <button type="button" class="tc-conv-item${dm.conversationId === state.activeConvId ? ' is-active' : ''}${unread && !isMuted ? ' is-unread' : ''}${isMuted ? ' is-muted' : ''}" data-open-conv="${esc(dm.conversationId)}">
          <span class="tc-dm-avatar" style="background:${esc(peer.color || '#8176D9')}">${esc(initialsOf(peer.name))}<span class="tc-presence-dot ${pres}"></span></span>
          <span class="tc-conv-name">${esc(peer.name)}</span>
          ${unread && !isMuted ? `<span class="tc-unread-pill">${unread}</span>` : ''}
        </button>`);
    }

    for (const p of (c?.getParticipants?.() || [])) {
      if (p.id === me?.id || dmPeerIds.has(p.id)) continue;
      if (q && !p.name.toLowerCase().includes(q)) continue;
      const pres = state.presenceMap.get(p.id) || 'online';
      dmRows.push(`
        <button type="button" class="tc-conv-item" data-start-dm="${esc(p.id)}">
          <span class="tc-dm-avatar" style="background:${esc(p.color || '#31B995')}">${esc(initialsOf(p.name))}<span class="tc-presence-dot ${pres}"></span></span>
          <span class="tc-conv-name">${esc(p.name)}</span>
          <span class="hint" style="font-size:10.5px">DM</span>
        </button>`);
    }

    dmList.innerHTML = dmRows.join('') || '<div class="hint" style="padding:6px 8px">Invite teammates via Share to start a direct message.</div>';

    chList.querySelectorAll('[data-open-conv]').forEach((b) => b.addEventListener('click', () => openConversation(b.dataset.openConv)));
    archList?.querySelectorAll('[data-open-conv]').forEach((b) => b.addEventListener('click', () => openConversation(b.dataset.openConv)));
    dmList.querySelectorAll('[data-open-conv]').forEach((b) => b.addEventListener('click', () => openConversation(b.dataset.openConv)));
    dmList.querySelectorAll('[data-start-dm]').forEach((b) => {
      b.addEventListener('click', () => {
        const peer = (c?.getParticipants?.() || []).find((p) => p.id === b.dataset.startDm);
        if (!peer) return;
        const dm = getOrCreateDm(peer);
        if (dm) openConversation(dm.conversationId);
      });
    });
  }

  function openConversation(convId) {
    // Save current composer draft before switching
    saveCurrentDraft();
    state.activeConvId = convId;
    state.visibleLimit = 80;
    cancelComposerMode();
    if (state.rightMode === 'thread') state.rightMode = null;

    // Close tablet slide-over nav if open
    $('tc-nav-panel')?.classList.remove('is-tablet-open');
    setMobileScreen('chat');
    markConversationRead(convId);
    restoreDraftFor(convId);
    renderAllChat();
    scrollMessagesToBottom();
  }

  function renderConversationHeader() {
    const conv = getActiveConversation();
    if (!conv) return;
    const c = core();
    const me = c?.getMe?.();
    const chat = ensureChatData(c.getWorkspace());
    const participants = c.getParticipants?.() || [];

    const prefix = conv.type === 'dm' ? '@' : conv.type === 'private' ? '🔒 ' : conv.type === 'announcement' ? '📢 ' : '#';
    if ($('tc-conv-title')) $('tc-conv-title').textContent = `${prefix}${getConversationDisplayName(conv)}`;
    if ($('tc-conv-desc')) {
      if (conv.type === 'dm') {
        const peer = getDmPeer(conv);
        const isOnline = participants.some((p) => p.id === peer.id);
        $('tc-conv-desc').textContent = isOnline ? `Online · Direct Message` : `Offline · Direct Message`;
      } else {
        const memberCnt = conv.type === 'private' ? (conv.participantIds || []).length : participants.length;
        $('tc-conv-desc').textContent = `${conv.description || 'Workspace channel'} · ${memberCnt} ${memberCnt === 1 ? 'member' : 'members'}`;
      }
    }

    // Pinned messages banner
    const pinned = chat.messages.filter((m) => m.conversationId === conv.conversationId && m.pinned && !m.deletedAt);
    const pinStrip = $('tc-pinned-strip');
    if (pinStrip) {
      if (pinned.length) {
        pinStrip.classList.remove('hidden');
        $('tc-pinned-strip-txt').textContent = `${pinned.length} pinned ${pinned.length === 1 ? 'message' : 'messages'} · Latest: "${(pinned[pinned.length - 1].content || 'Attachment').slice(0, 64)}"`;
      } else {
        pinStrip.classList.add('hidden');
      }
    }

    // Composer permission state
    const writable = canPostInConversation(conv, me?.role);
    const inp = $('tc-composer-input');
    const sendBtn = $('tc-send-btn');
    if (inp) {
      inp.disabled = !writable;
      inp.placeholder = conv.archivedAt
        ? 'This channel is archived.'
        : !writable
          ? (conv.type === 'announcement' ? 'Only the Host can post in #announcements.' : 'View-only mode: messaging disabled.')
          : `Message ${prefix}${getConversationDisplayName(conv)}… (Enter to send, @ to mention)`;
    }
    if (sendBtn) sendBtn.disabled = !writable;
  }

  function renderMessages() {
    const listEl = $('tc-messages');
    const conv = getActiveConversation();
    if (!listEl || !conv) return;

    const c = core();
    const ws = c.getWorkspace();
    const me = c.getMe();
    const chat = ensureChatData(ws);

    const topLevel = chat.messages.filter((m) => m.conversationId === conv.conversationId && !m.replyToMessageId);
    const repliesByParent = new Map();
    for (const m of chat.messages) {
      if (m.conversationId === conv.conversationId && m.replyToMessageId && !m.deletedAt) {
        if (!repliesByParent.has(m.replyToMessageId)) repliesByParent.set(m.replyToMessageId, []);
        repliesByParent.get(m.replyToMessageId).push(m);
      }
    }

    if (!topLevel.length) {
      listEl.innerHTML = `
        <div class="empty-state" style="margin:auto;max-width:420px">
          <div style="font-weight:700;color:var(--text-primary);margin-bottom:4px">Welcome to ${conv.type === 'dm' ? '@' : '#'}${esc(getConversationDisplayName(conv))}</div>
          <div>${esc(conv.description || 'Start the conversation below. Messages stay in browser IndexedDB and sync across connected peers.')}</div>
        </div>`;
      return;
    }

    const total = topLevel.length;
    const startIdx = Math.max(0, total - state.visibleLimit);
    const slice = topLevel.slice(startIdx);
    const savedSet = new Set(loadJson(SAVED_KEY, []).map((s) => s.messageId));

    const htmlParts = [];
    if (startIdx > 0) {
      htmlParts.push(`<button type="button" class="btn btn-secondary btn-xs tc-load-older" id="tc-load-older-btn">Load earlier messages (${startIdx} more)</button>`);
    }

    let lastDay = '';
    let prevSender = null;
    let prevTime = 0;

    for (const m of slice) {
      const day = fmtDay(m.createdAt);
      if (day !== lastDay) {
        htmlParts.push(`<div class="tc-day-divider"><span>${esc(day)}</span></div>`);
        lastDay = day;
        prevSender = null;
      }

      const isGrouped = prevSender === m.senderId && m.createdAt - prevTime < 5 * 60 * 1000 && !m.pinned;
      prevSender = m.senderId;
      prevTime = m.createdAt;

      const replies = repliesByParent.get(m.messageId) || [];
      const isMine = m.senderId === me?.id;
      const isSaved = savedSet.has(m.messageId);

      htmlParts.push(renderMessageCardHtml(m, { isGrouped, isMine, isSaved, repliesCount: replies.length, inThread: false }));
    }

    listEl.innerHTML = htmlParts.join('');

    $('tc-load-older-btn')?.addEventListener('click', () => {
      state.visibleLimit += 80;
      renderMessages();
    });

    bindMessageInteractions(listEl);
  }

  function renderMessageCardHtml(m, { isGrouped, isMine, isSaved, repliesCount, inThread }) {
    const me = core()?.getMe?.();
    const isDeleted = !!m.deletedAt;

    const statusBadge =
      isMine && !isDeleted
        ? m.deliveryStatus === 'failed'
          ? `<span class="tc-msg-status failed">Failed · <button type="button" class="btn-ghost" style="border:0;color:inherit;text-decoration:underline;cursor:pointer;font-size:10.5px" data-retry-msg="${esc(m.messageId)}">Retry</button></span>`
          : m.deliveryStatus === 'delivered'
            ? '<span class="tc-msg-status delivered">✓✓ Delivered</span>'
            : m.deliveryStatus === 'pending'
              ? '<span class="tc-msg-status">Pending…</span>'
              : '<span class="tc-msg-status">✓ Sent</span>'
        : '';

    const attsHtml = !isDeleted && m.attachments?.length
      ? `<div class="tc-att-list">${m.attachments.map((a) => {
          const isImg = /^image\/(png|jpeg|webp)/.test(a.mime || '');
          if (isImg) {
            return `<div class="tc-att-img-card"><img src="${esc(a.dataUrl)}" alt="${esc(a.name)}" loading="lazy" data-preview-img="${esc(a.dataUrl)}" /><div style="padding:5px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px"><span class="tc-att-meta">${esc(a.name)} · ${fmtBytes(a.size)}</span><a class="btn btn-ghost btn-xs" href="${esc(a.dataUrl)}" download="${esc(a.name)}">↓</a></div></div>`;
          }
          return `<div class="tc-att-file-card"><span class="tc-att-badge">${esc((a.ext || 'FILE').toUpperCase())}</span><div class="tc-att-info"><div class="tc-att-name">${esc(a.name)}</div><div class="tc-att-meta">${fmtBytes(a.size)} · ${esc(a.transport || 'Local')}</div></div><a class="btn btn-secondary btn-xs" href="${esc(a.dataUrl)}" download="${esc(a.name)}">Download</a></div>`;
        }).join('')}</div>`
      : '';

    const reactionsEntries = Object.entries(m.reactions || {}).filter(([, arr]) => Array.isArray(arr) && arr.length);
    const reactHtml = !isDeleted && reactionsEntries.length
      ? `<div class="tc-reactions-row">${reactionsEntries.map(([emoji, arr]) => {
          const mine = arr.some((r) => r.userId === me?.id);
          const who = arr.map((r) => r.userName).join(', ');
          return `<button type="button" class="tc-react-pill${mine ? ' is-mine' : ''}" data-react-msg="${esc(m.messageId)}" data-react-emoji="${esc(emoji)}" title="${esc(who)}">${emoji} <span>${arr.length}</span></button>`;
        }).join('')}</div>`
      : '';

    const threadHtml = !inThread && repliesCount > 0
      ? `<button type="button" class="tc-thread-btn" data-open-thread="${esc(m.messageId)}">💬 ${repliesCount} ${repliesCount === 1 ? 'reply' : 'replies'} · View thread</button>`
      : '';

    const actionsHtml = !isDeleted
      ? `<div class="tc-msg-actions" role="toolbar" aria-label="Message actions">
          <button type="button" class="tc-act-btn" data-quick-react="${esc(m.messageId)}" title="Add reaction">😊</button>
          ${!inThread ? `<button type="button" class="tc-act-btn" data-open-thread="${esc(m.messageId)}" title="Reply in thread">↩</button>` : ''}
          <button type="button" class="tc-act-btn" data-copy-msg="${esc(m.messageId)}" title="Copy text">⧉</button>
          <button type="button" class="tc-act-btn" data-save-msg="${esc(m.messageId)}" title="${isSaved ? 'Remove from Saved' : 'Save message'}">${isSaved ? '★' : '☆'}</button>
          ${canPinMessages(me?.role) ? `<button type="button" class="tc-act-btn" data-pin-msg="${esc(m.messageId)}" title="${m.pinned ? 'Unpin' : 'Pin message'}">📌</button>` : ''}
          <button type="button" class="tc-act-btn" data-fwd-msg="${esc(m.messageId)}" title="Forward to channel">↗</button>
          ${isMine ? `<button type="button" class="tc-act-btn" data-edit-msg="${esc(m.messageId)}" title="Edit message">✎</button>` : ''}
          ${(isMine || me?.role === 'host') ? `<button type="button" class="tc-act-btn danger" data-del-msg="${esc(m.messageId)}" title="Delete message">🗑</button>` : ''}
        </div>`
      : '';

    return `
      <div class="tc-msg-row${isGrouped ? ' is-grouped' : ''}${m.pinned ? ' is-pinned' : ''}" data-msg-id="${esc(m.messageId)}" tabindex="0">
        <div class="tc-msg-avatar-col">
          ${isGrouped ? `<span class="tc-msg-mini-time">${fmtTime(m.createdAt)}</span>` : `<div class="tc-msg-avatar" style="background:${esc(m.senderColor || '#8176D9')}">${esc(initialsOf(m.senderDisplayName))}</div>`}
        </div>
        <div class="tc-msg-body">
          ${!isGrouped ? `<div class="tc-msg-meta"><span class="tc-msg-author">${esc(m.senderDisplayName)}</span><span class="tc-msg-time">${fmtTime(m.createdAt)}</span>${m.editedAt ? '<span class="tc-msg-edited">(edited)</span>' : ''}${m.pinned ? '<span class="pill pill-warn" style="font-size:10px;padding:1px 6px">Pinned</span>' : ''}${statusBadge}</div>` : (m.editedAt || statusBadge ? `<div class="tc-msg-meta">${m.editedAt ? '<span class="tc-msg-edited">(edited)</span>' : ''}${statusBadge}</div>` : '')}
          <div class="tc-msg-content${isDeleted ? ' is-deleted' : ''}">${isDeleted ? 'This message was deleted.' : formatMessageHtml(m.content)}</div>
          ${attsHtml}
          ${reactHtml}
          ${threadHtml}
        </div>
        ${actionsHtml}
      </div>`;
  }

  function bindMessageInteractions(container) {
    const c = core();
    const ws = c?.getWorkspace?.();
    if (!ws) return;
    const chat = ensureChatData(ws);

    container.querySelectorAll('[data-react-msg]').forEach((b) => {
      b.addEventListener('click', () => toggleReaction(b.dataset.reactMsg, b.dataset.reactEmoji));
    });
    container.querySelectorAll('[data-quick-react]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        openEmojiPicker(b.dataset.quickReact);
      });
    });
    container.querySelectorAll('[data-open-thread]').forEach((b) => {
      b.addEventListener('click', () => openThreadPanel(b.dataset.openThread));
    });
    container.querySelectorAll('[data-copy-msg]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = chat.messages.find((x) => x.messageId === b.dataset.copyMsg);
        if (m) { navigator.clipboard?.writeText(m.content || ''); c.showToast('Message text copied.'); }
      });
    });
    container.querySelectorAll('[data-save-msg]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = chat.messages.find((x) => x.messageId === b.dataset.saveMsg);
        if (m) toggleSaveMessage(m);
      });
    });
    container.querySelectorAll('[data-pin-msg]').forEach((b) => {
      b.addEventListener('click', () => togglePinMessage(b.dataset.pinMsg));
    });
    container.querySelectorAll('[data-fwd-msg]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = chat.messages.find((x) => x.messageId === b.dataset.fwdMsg);
        if (m) forwardMessage(m);
      });
    });
    container.querySelectorAll('[data-edit-msg]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = chat.messages.find((x) => x.messageId === b.dataset.editMsg);
        if (!m) return;
        state.editingMsgId = m.messageId;
        $('tc-composer-ctx')?.classList.remove('hidden');
        $('tc-composer-ctx-txt').textContent = 'Editing your message (Esc to cancel)';
        const inp = $('tc-composer-input');
        inp.value = m.content || '';
        autoResizeTextarea(inp);
        inp.focus();
      });
    });
    container.querySelectorAll('[data-del-msg]').forEach((b) => {
      b.addEventListener('click', () => deleteMessage(b.dataset.delMsg));
    });
    container.querySelectorAll('[data-retry-msg]').forEach((b) => {
      b.addEventListener('click', () => retryMessage(b.dataset.retryMsg));
    });
    container.querySelectorAll('[data-preview-img]').forEach((img) => {
      img.addEventListener('click', () => window.open(img.dataset.previewImg, '_blank', 'noopener'));
    });
  }

  /* =========================================================================
     8. PANEL C — THREAD, CHANNEL DETAILS, SEARCH, SAVED & PINNED
     ========================================================================= */
  function openRightPanel(mode) {
    state.rightMode = mode;
    $('tc-right-panel')?.classList.remove('hidden');
    if (window.innerWidth <= 767) setMobileScreen('right');
    renderRightPanel();
  }

  function closeRightPanel() {
    state.rightMode = null;
    state.activeThreadMsgId = null;
    $('tc-right-panel')?.classList.add('hidden');
    if (window.innerWidth <= 767) setMobileScreen('chat');
  }

  function openThreadPanel(parentMsgId) {
    state.activeThreadMsgId = parentMsgId;
    openRightPanel('thread');
  }

  function renderRightPanel() {
    const panel = $('tc-right-panel');
    const titleEl = $('tc-right-title');
    const body = $('tc-right-body');
    if (!panel || !body) return;

    if (!state.rightMode) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');

    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    const conv = getActiveConversation();
    if (!ws || !me || !conv) return;
    const chat = ensureChatData(ws);

    if (state.rightMode === 'thread') {
      titleEl.textContent = 'Thread';
      const parent = chat.messages.find((m) => m.messageId === state.activeThreadMsgId);
      if (!parent) { body.innerHTML = '<div class="empty-state">Original message not found.</div>'; return; }
      const replies = chat.messages.filter((m) => m.replyToMessageId === parent.messageId);
      const writable = canPostInConversation(conv, me.role);

      body.innerHTML = `
        <div id="tc-thread-messages" style="display:flex;flex-direction:column;gap:6px">
          ${renderMessageCardHtml(parent, { isGrouped: false, isMine: parent.senderId === me.id, isSaved: false, repliesCount: 0, inThread: true })}
          <div class="tc-day-divider"><span>${replies.length} ${replies.length === 1 ? 'Reply' : 'Replies'}</span></div>
          ${replies.map((r) => renderMessageCardHtml(r, { isGrouped: false, isMine: r.senderId === me.id, isSaved: false, repliesCount: 0, inThread: true })).join('') || '<div class="hint">No replies yet. Start the thread below.</div>'}
        </div>
        ${writable ? `
        <div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px">
          <div id="tc-thread-staged" class="tc-staged-files"></div>
          <textarea id="tc-thread-input" class="textarea" rows="2" placeholder="Reply in thread…"></textarea>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <label class="btn btn-secondary btn-xs file-btn">+ Attach<input id="tc-thread-file" type="file" class="hidden" /></label>
            <button type="button" id="tc-thread-send" class="btn btn-primary btn-xs">Reply</button>
          </div>
        </div>` : ''}`;

      bindMessageInteractions($('tc-thread-messages'));

      $('tc-thread-file')?.addEventListener('change', async (e) => {
        const att = await readValidatedAttachment(e.target.files?.[0]);
        e.target.value = '';
        if (att) { state.threadAttachments.push(att); renderRightPanel(); }
      });

      const stagedEl = $('tc-thread-staged');
      if (stagedEl && state.threadAttachments.length) {
        stagedEl.innerHTML = state.threadAttachments.map((a, idx) => `<span class="tc-staged-chip">${esc(a.name)} <button type="button" style="border:0;background:transparent;cursor:pointer" data-rm-tatt="${idx}">&times;</button></span>`).join('');
        stagedEl.querySelectorAll('[data-rm-tatt]').forEach((b) => b.addEventListener('click', () => { state.threadAttachments.splice(Number(b.dataset.rmTatt), 1); renderRightPanel(); }));
      }

      const sendThread = () => {
        const val = $('tc-thread-input')?.value || '';
        const atts = state.threadAttachments.splice(0);
        if (!val.trim() && !atts.length) return;
        sendMessage({ text: val, replyToMessageId: parent.messageId, attachments: atts });
        renderRightPanel();
      };
      $('tc-thread-send')?.addEventListener('click', sendThread);
      $('tc-thread-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendThread(); }
      });
      return;
    }

    if (state.rightMode === 'details' || state.rightMode === 'pinned') {
      titleEl.textContent = state.rightMode === 'pinned' ? 'Pinned Messages' : 'Conversation Details';
      const convMsgs = chat.messages.filter((m) => m.conversationId === conv.conversationId && !m.deletedAt);
      const pinnedMsgs = convMsgs.filter((m) => m.pinned);
      const sharedFiles = convMsgs.flatMap((m) => (m.attachments || []).map((a) => ({ ...a, sender: m.senderDisplayName })));
      const sharedLinks = [];
      for (const m of convMsgs) {
        for (const u of (m.content || '').match(/https?:\/\/[^\s]+/gi) || []) {
          sharedLinks.push({ url: u, sender: m.senderDisplayName });
        }
      }
      const isMuted = getMutedSet().has(conv.conversationId);
      const isCustom = !['ch_general', 'ch_announcements', 'ch_random'].includes(conv.conversationId) && conv.type !== 'dm';
      const participants = c.getParticipants?.() || [];

      body.innerHTML = `
        <div class="tc-detail-sec">
          <h4>${conv.type === 'dm' ? 'Direct Message' : 'About Channel'}</h4>
          <div style="font-weight:700;font-size:14px">${conv.type === 'dm' ? '@' : '#'}${esc(getConversationDisplayName(conv))}</div>
          <p class="hint">${esc(conv.description || 'No description set.')}</p>
          <div class="btn-row" style="margin-top:4px">
            <button type="button" class="btn btn-secondary btn-xs" id="tc-det-mute">${isMuted ? 'Unmute' : 'Mute'}</button>
            ${conv.type !== 'dm' ? `<button type="button" class="btn btn-secondary btn-xs" id="tc-det-pinch">${conv.pinned ? 'Unpin Channel' : 'Pin Channel'}</button>` : ''}
            ${conv.type !== 'dm' && canManageChannels(me.role) ? `<button type="button" class="btn btn-secondary btn-xs" id="tc-det-edit">Edit</button>` : ''}
            ${conv.type === 'dm' ? `<button type="button" class="btn btn-ghost btn-xs text-danger" id="tc-det-clear-dm">Clear Local</button>` : ''}
            ${isCustom && canManageChannels(me.role) ? `<button type="button" class="btn btn-secondary btn-xs" id="tc-det-archive">${conv.archivedAt ? 'Unarchive' : 'Archive'}</button>` : ''}
            ${isCustom && me.role === 'host' ? `<button type="button" class="btn btn-ghost btn-xs text-danger" id="tc-det-delete">Delete</button>` : ''}
          </div>
        </div>

        <div class="tc-detail-sec">
          <h4>Pinned Messages (${pinnedMsgs.length})</h4>
          ${pinnedMsgs.length ? pinnedMsgs.map((pm) => `<button type="button" class="tc-search-hit" data-jump-msg="${esc(pm.messageId)}"><strong>${esc(pm.senderDisplayName)} · ${fmtTime(pm.createdAt)}</strong><span class="hint">${esc((pm.content || 'Attachment').slice(0, 100))}</span></button>`).join('') : '<div class="hint">No pinned messages yet.</div>'}
        </div>

        <div class="tc-detail-sec">
          <h4>Participants (${participants.length})</h4>
          ${participants.map((p) => {
            const pres = state.presenceMap.get(p.id) || 'online';
            const inPriv = conv.type === 'private' && (conv.participantIds || []).includes(p.id);
            return `<div class="participant-row" style="padding:6px 8px">
              <div class="participant-info">
                <span class="tc-dm-avatar" style="background:${esc(p.color)}">${esc(initialsOf(p.name))}<span class="tc-presence-dot ${pres}"></span></span>
                <span style="font-size:12.5px;font-weight:600">${esc(p.name)}</span>
              </div>
              ${conv.type === 'private' && me.role === 'host' && p.id !== me.id ? `<button type="button" class="btn btn-secondary btn-xs" data-priv-toggle="${esc(p.id)}">${inPriv ? 'Remove' : 'Add'}</button>` : `<span class="pill pill-neutral" style="font-size:10px">${esc(p.role)}</span>`}
            </div>`;
          }).join('')}
        </div>

        <div class="tc-detail-sec">
          <h4>Shared Files (${sharedFiles.length})</h4>
          ${sharedFiles.length ? sharedFiles.slice(0, 10).map((f) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</span><a class="btn btn-secondary btn-xs" href="${esc(f.dataUrl)}" download="${esc(f.name)}">↓</a></div>`).join('') : '<div class="hint">No files shared in this conversation.</div>'}
        </div>

        <div class="tc-detail-sec">
          <h4>Shared Links (${sharedLinks.length})</h4>
          ${sharedLinks.length ? sharedLinks.slice(0, 10).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--accent-primary-hover);word-break:break-all">${esc(l.url)}</a>`).join('') : '<div class="hint">No links shared yet.</div>'}
        </div>`;

      $('tc-det-mute')?.addEventListener('click', () => toggleMute(conv.conversationId));
      $('tc-det-pinch')?.addEventListener('click', () => {
        conv.pinned = !conv.pinned;
        sendChatPayload({ type: 'chat:conv:upsert', conversation: conv });
        c.scheduleAutosave();
        renderAllChat();
      });
      $('tc-det-edit')?.addEventListener('click', () => openChannelModal(conv));
      $('tc-det-archive')?.addEventListener('click', () => {
        if (!conv.archivedAt && !confirm(`Archive #${conv.name}? Members will no longer be able to post.`)) return;
        conv.archivedAt = conv.archivedAt ? null : Date.now();
        sendChatPayload({ type: 'chat:conv:upsert', conversation: conv });
        c.scheduleAutosave();
        renderAllChat();
      });
      $('tc-det-delete')?.addEventListener('click', () => {
        if (!confirm(`Permanently delete #${conv.name} and all its messages?`)) return;
        chat.conversations = chat.conversations.filter((x) => x.conversationId !== conv.conversationId);
        chat.messages = chat.messages.filter((m) => m.conversationId !== conv.conversationId);
        sendChatPayload({ type: 'chat:conv:delete', conversationId: conv.conversationId });
        state.activeConvId = 'ch_general';
        c.scheduleAutosave();
        closeRightPanel();
        renderAllChat();
        c.showToast('Channel deleted.');
      });
      $('tc-det-clear-dm')?.addEventListener('click', () => {
        if (!confirm('Clear local message history for this DM in your browser?')) return;
        chat.messages = chat.messages.filter((m) => m.conversationId !== conv.conversationId);
        c.scheduleAutosave();
        renderAllChat();
      });
      body.querySelectorAll('[data-jump-msg]').forEach((b) => b.addEventListener('click', () => jumpToMessage(conv.conversationId, b.dataset.jumpMsg)));
      body.querySelectorAll('[data-priv-toggle]').forEach((b) => {
        b.addEventListener('click', () => {
          const pid = b.dataset.privToggle;
          if (!Array.isArray(conv.participantIds)) conv.participantIds = [me.id];
          if (conv.participantIds.includes(pid)) conv.participantIds = conv.participantIds.filter((id) => id !== pid);
          else conv.participantIds.push(pid);
          sendChatPayload({ type: 'chat:conv:upsert', conversation: conv });
          c.scheduleAutosave();
          renderRightPanel();
        });
      });
      return;
    }

    if (state.rightMode === 'saved') {
      titleEl.textContent = 'Saved Messages (Local)';
      const saved = loadJson(SAVED_KEY, []);
      body.innerHTML = `
        <p class="hint">Personal saved items stored privately in this browser — separate from workspace-wide pinned messages.</p>
        ${saved.length ? saved.map((s) => `
          <div class="tc-search-hit" data-jump-saved-conv="${esc(s.conversationId)}" data-jump-saved-msg="${esc(s.messageId)}">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted)">
              <span>#${esc(s.convName)} · ${esc(s.senderDisplayName)}</span>
              <span>${fmtTime(s.createdAt)}</span>
            </div>
            <div style="font-size:12.5px;color:var(--text-primary)">${esc((s.content || '').slice(0, 140))}</div>
          </div>`).join('') : '<div class="empty-state">No saved messages yet. Click ☆ on any message to save it here.</div>'}`;

      body.querySelectorAll('[data-jump-saved-msg]').forEach((el) => {
        el.addEventListener('click', () => jumpToMessage(el.dataset.jumpSavedConv, el.dataset.jumpSavedMsg));
      });
      return;
    }

    if (state.rightMode === 'search') {
      titleEl.textContent = 'Search Team Chat';
      const convs = getAccessibleConversations();
      const parts = c.getParticipants?.() || [];
      body.innerHTML = `
        <input id="tc-search-q" class="input input-sm" type="search" placeholder="Search messages, files, links…" />
        <div class="tc-search-filters">
          <select id="tc-sf-conv" class="input input-sm">
            <option value="">All conversations</option>
            ${convs.map((x) => `<option value="${esc(x.conversationId)}">${x.type === 'dm' ? '@' : '#'}${esc(getConversationDisplayName(x))}</option>`).join('')}
          </select>
          <select id="tc-sf-from" class="input input-sm">
            <option value="">From anyone</option>
            ${parts.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}
          </select>
          <label class="checkbox-row" style="font-size:12px"><input type="checkbox" id="tc-sf-att" /><span>Has files</span></label>
          <label class="checkbox-row" style="font-size:12px"><input type="checkbox" id="tc-sf-link" /><span>Has links</span></label>
        </div>
        <div id="tc-search-results" style="display:flex;flex-direction:column;gap:8px"></div>`;

      const runSearch = () => {
        const q = ($('tc-search-q')?.value || '').trim().toLowerCase();
        const fConv = $('tc-sf-conv')?.value || '';
        const fFrom = $('tc-sf-from')?.value || '';
        const fAtt = $('tc-sf-att')?.checked;
        const fLink = $('tc-sf-link')?.checked;
        const allowedIds = new Set(convs.map((x) => x.conversationId));

        const hits = chat.messages.filter((m) => {
          if (m.deletedAt || !allowedIds.has(m.conversationId)) return false;
          if (fConv && m.conversationId !== fConv) return false;
          if (fFrom && m.senderId !== fFrom) return false;
          if (fAtt && !(m.attachments && m.attachments.length)) return false;
          if (fLink && !/https?:\/\//i.test(m.content || '')) return false;
          if (q) {
            const hay = `${m.content || ''} ${m.senderDisplayName || ''} ${(m.attachments || []).map((a) => a.name).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }).slice(-40).reverse();

        const resEl = $('tc-search-results');
        if (!resEl) return;
        if (!hits.length) {
          resEl.innerHTML = '<div class="hint">No matching messages found.</div>';
          return;
        }
        resEl.innerHTML = hits.map((h) => {
          const cv = convs.find((x) => x.conversationId === h.conversationId);
          let snippet = esc((h.content || (h.attachments?.[0]?.name || '')).slice(0, 110));
          if (q) snippet = snippet.replace(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
          return `<button type="button" class="tc-search-hit" data-hit-conv="${esc(h.conversationId)}" data-hit-msg="${esc(h.messageId)}">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted)">
              <span>${cv?.type === 'dm' ? '@' : '#'}${esc(getConversationDisplayName(cv))} · ${esc(h.senderDisplayName)}</span>
              <span>${fmtTime(h.createdAt)}</span>
            </div>
            <div style="font-size:12.5px;color:var(--text-primary)">${snippet}</div>
          </button>`;
        }).join('');

        resEl.querySelectorAll('[data-hit-msg]').forEach((b) => {
          b.addEventListener('click', () => jumpToMessage(b.dataset.hitConv, b.dataset.hitMsg));
        });
      };

      const debounced = () => { clearTimeout(state.searchDebounce); state.searchDebounce = setTimeout(runSearch, 150); };
      $('tc-search-q')?.addEventListener('input', debounced);
      ['tc-sf-conv', 'tc-sf-from', 'tc-sf-att', 'tc-sf-link'].forEach((id) => $(id)?.addEventListener('change', runSearch));
      runSearch();
      $('tc-search-q')?.focus();
    }
  }

  function jumpToMessage(convId, messageId) {
    if (convId && convId !== state.activeConvId) {
      openConversation(convId);
    } else if (window.innerWidth <= 767) {
      setMobileScreen('chat');
    }
    setTimeout(() => {
      const row = document.querySelector(`.tc-msg-row[data-msg-id="${CSS.escape(messageId)}"]`);
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row.classList.add('is-flash');
        setTimeout(() => row.classList.remove('is-flash'), 1600);
      }
    }, 80);
  }

  /* =========================================================================
     9. COMPOSER HELPERS (DRAFTS, EMOJI, MENTIONS, FORMAT, MODALS)
     ========================================================================= */
  function autoResizeTextarea(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(150, Math.max(44, el.scrollHeight)) + 'px';
  }

  function saveCurrentDraft() {
    const ws = core()?.getWorkspace?.();
    const inp = $('tc-composer-input');
    if (!ws || !inp || !state.activeConvId) return;
    const drafts = loadJson(DRAFTS_KEY, {});
    drafts[`${ws.id}:${state.activeConvId}`] = inp.value;
    saveJson(DRAFTS_KEY, drafts);
  }

  function restoreDraftFor(convId) {
    const ws = core()?.getWorkspace?.();
    const inp = $('tc-composer-input');
    if (!ws || !inp) return;
    const drafts = loadJson(DRAFTS_KEY, {});
    inp.value = drafts[`${ws.id}:${convId}`] || '';
    autoResizeTextarea(inp);
  }

  function cancelComposerMode() {
    state.editingMsgId = null;
    $('tc-composer-ctx')?.classList.add('hidden');
  }

  function renderStagedAttachments() {
    const wrap = $('tc-staged-files');
    if (!wrap) return;
    if (!state.stagedAttachments.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = state.stagedAttachments.map((a, idx) => `
      <span class="tc-staged-chip">
        <span>${esc(a.name)} (${fmtBytes(a.size)})</span>
        <button type="button" style="border:0;background:transparent;cursor:pointer;font-weight:700" data-rm-att="${idx}" aria-label="Remove attachment">&times;</button>
      </span>`).join('');
    wrap.querySelectorAll('[data-rm-att]').forEach((b) => {
      b.addEventListener('click', () => {
        state.stagedAttachments.splice(Number(b.dataset.rmAtt), 1);
        renderStagedAttachments();
      });
    });
  }

  function scrollMessagesToBottom() {
    const el = $('tc-messages');
    if (el) requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
  }

  function openEmojiPicker(target) {
    state.emojiTarget = target;
    const pop = $('tc-emoji-pop');
    if (!pop) return;
    pop.classList.remove('hidden');
  }

  function updateMentionSuggestions() {
    const inp = $('tc-composer-input');
    const pop = $('tc-mention-pop');
    if (!inp || !pop) return;
    const val = inp.value.slice(0, inp.selectionStart);
    const m = val.match(/(?:^|\s)@([A-Za-z0-9_.-]*)$/);
    if (!m) { pop.classList.add('hidden'); return; }

    const query = m[1].toLowerCase();
    state.mentionStartIdx = val.length - m[1].length - 1;

    const c = core();
    const me = c?.getMe?.();
    const items = (c?.getParticipants?.() || []).map((p) => ({ handle: p.name.replace(/\s+/g, ''), label: p.name, sub: p.role }));
    if (me?.role === 'host' || me?.role === 'editor') {
      items.push({ handle: 'here', label: '@here', sub: 'Notify online participants' });
      items.push({ handle: 'everyone', label: '@everyone', sub: 'Notify entire workspace' });
    }

    const filtered = items.filter((it) => it.handle.toLowerCase().includes(query) || it.label.toLowerCase().includes(query));
    if (!filtered.length) { pop.classList.add('hidden'); return; }

    pop.classList.remove('hidden');
    pop.innerHTML = filtered.slice(0, 8).map((it) => `
      <button type="button" class="ws-pop-item" data-pick-mention="${esc(it.handle)}">
        <strong>${esc(it.label)}</strong>
        <span class="hint" style="font-size:10.5px">${esc(it.sub)}</span>
      </button>`).join('');

    pop.querySelectorAll('[data-pick-mention]').forEach((b) => {
      b.addEventListener('click', () => {
        const before = inp.value.slice(0, state.mentionStartIdx);
        const after = inp.value.slice(inp.selectionStart);
        inp.value = `${before}@${b.dataset.pickMention} ${after}`;
        pop.classList.add('hidden');
        inp.focus();
      });
    });
  }

  function applyFormatWrap(before, after = before) {
    const inp = $('tc-composer-input');
    if (!inp || inp.disabled) return;
    const s = inp.selectionStart, e = inp.selectionEnd;
    const sel = inp.value.slice(s, e) || 'text';
    inp.value = inp.value.slice(0, s) + before + sel + after + inp.value.slice(e);
    inp.focus();
    inp.setSelectionRange(s + before.length, s + before.length + sel.length);
    autoResizeTextarea(inp);
  }

  /* ---------- Channel Create / Edit Modal ---------- */
  let editingChannelId = null;

  function openChannelModal(conv = null) {
    const c = core();
    const me = c?.getMe?.();
    if (!canManageChannels(me?.role)) return c?.showToast('Only Host or Editor can manage channels.');
    editingChannelId = conv ? conv.conversationId : null;
    $('tc-ch-modal-title').textContent = conv ? `Edit #${conv.name}` : 'Create Channel';
    $('tc-ch-name').value = conv ? conv.name : '';
    $('tc-ch-desc').value = conv ? (conv.description || '') : '';
    $('tc-ch-type').value = conv ? conv.type : 'public';
    $('tc-ch-type').disabled = !!conv;
    $('tc-ch-save-btn').textContent = conv ? 'Save Changes' : 'Create Channel';
    $('modal-chat-channel').classList.remove('hidden');
    $('tc-ch-name').focus();
  }

  function saveChannelFromModal() {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    if (!ws || !me) return;
    const chat = ensureChatData(ws);

    const rawName = ($('tc-ch-name').value || '').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
    if (!rawName) return c.showToast('Enter a valid channel name.');
    const desc = ($('tc-ch-desc').value || '').trim().slice(0, 140);
    const type = $('tc-ch-type').value || 'public';

    if (editingChannelId) {
      const conv = chat.conversations.find((x) => x.conversationId === editingChannelId);
      if (conv) {
        conv.name = rawName;
        conv.description = desc;
        sendChatPayload({ type: 'chat:conv:upsert', conversation: conv });
        c.scheduleAutosave();
      }
    } else {
      if (chat.conversations.some((x) => x.name === rawName && x.type !== 'dm')) {
        return c.showToast(`Channel #${rawName} already exists.`);
      }
      const newConv = {
        conversationId: uid('ch'),
        workspaceId: ws.id,
        type,
        name: rawName,
        description: desc,
        participantIds: type === 'private' ? [me.id] : [],
        createdAt: Date.now(),
        createdBy: me.id,
        permissions: { postRole: type === 'announcement' ? 'host' : 'editor' },
        pinned: false,
        archivedAt: null,
      };
      chat.conversations.push(newConv);
      sendChatPayload({ type: 'chat:conv:upsert', conversation: newConv });
      c.scheduleAutosave();
      state.activeConvId = newConv.conversationId;
    }

    $('modal-chat-channel').classList.add('hidden');
    renderAllChat();
    c.showToast(editingChannelId ? 'Channel updated.' : `Created #${rawName}`);
  }

  /* =========================================================================
     10. BOOT & EVENT WIRING
     ========================================================================= */
  function initTeamChat() {
    const c = core();
    if (!c) return;

    // Register Team Chat hooks with core & enhancer
    window.__osTeamChat = {
      ensureChatData,
      handleIncomingSync,
      onWorkspaceReady: () => {
        ensureChatData(c.getWorkspace());
        restoreDraftFor(state.activeConvId);
        renderAllChat();
      },
      onTabOpened: () => {
        markConversationRead(state.activeConvId);
        renderAllChat();
        scrollMessagesToBottom();
      },
      onParticipantsUpdated: () => {
        renderNavPanel();
        renderConversationHeader();
        if (state.rightMode === 'details') renderRightPanel();
      },
      getUnreadTotal: getTotalUnreadCount,
    };

    // Populate Emoji Picker
    const ep = $('tc-emoji-pop');
    if (ep) {
      ep.innerHTML = REACTION_EMOJIS.map((em) => `<button type="button" class="tc-emoji-btn" data-pick-em="${em}">${em}</button>`).join('');
      ep.querySelectorAll('[data-pick-em]').forEach((b) => {
        b.addEventListener('click', () => {
          ep.classList.add('hidden');
          if (state.emojiTarget === 'composer') {
            const inp = $('tc-composer-input');
            if (inp) { inp.value += b.dataset.pickEm; inp.focus(); }
          } else if (state.emojiTarget) {
            toggleReaction(state.emojiTarget, b.dataset.pickEm);
          }
        });
      });
    }

    // Navigation & Header Controls
    $('tc-new-channel-btn')?.addEventListener('click', () => openChannelModal(null));
    $('tc-new-dm-btn')?.addEventListener('click', () => {
      const peers = (c.getParticipants?.() || []).filter((p) => p.id !== c.getMe?.()?.id);
      if (!peers.length) return c.showToast('Invite another participant first to start a direct message.');
      const dm = getOrCreateDm(peers[0]);
      if (dm) openConversation(dm.conversationId);
    });
    $('tc-nav-search')?.addEventListener('input', () => renderNavPanel());
    $('tc-open-search-btn')?.addEventListener('click', () => openRightPanel('search'));
    $('tc-conv-search-btn')?.addEventListener('click', () => openRightPanel('search'));
    $('tc-conv-pinned-btn')?.addEventListener('click', () => openRightPanel('pinned'));
    $('tc-pinned-strip')?.addEventListener('click', () => openRightPanel('pinned'));
    $('tc-conv-details-btn')?.addEventListener('click', () => {
      if (state.rightMode === 'details') closeRightPanel();
      else openRightPanel('details');
    });
    $('tc-right-close')?.addEventListener('click', closeRightPanel);
    $('tc-mob-back-btn')?.addEventListener('click', () => setMobileScreen('list'));

    $('tc-toggle-nav-btn')?.addEventListener('click', () => {
      const nav = $('tc-nav-panel');
      if (!nav) return;
      if (window.innerWidth <= 1023) nav.classList.toggle('is-tablet-open');
      else nav.classList.toggle('is-collapsed');
    });

    // Chat More Menu Popover
    $('tc-nav-more-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('tc-nav-more-pop')?.classList.toggle('hidden');
    });
    $('tc-more-saved')?.addEventListener('click', () => { $('tc-nav-more-pop').classList.add('hidden'); openRightPanel('saved'); });
    $('tc-more-newch')?.addEventListener('click', () => { $('tc-nav-more-pop').classList.add('hidden'); openChannelModal(null); });
    $('tc-more-notif')?.addEventListener('click', async () => {
      $('tc-nav-more-pop').classList.add('hidden');
      if (!('Notification' in window)) return c.showToast('Desktop notifications are not supported in this browser.');
      const perm = await Notification.requestPermission();
      state.desktopNotifEnabled = perm === 'granted';
      c.showToast(state.desktopNotifEnabled ? 'Desktop chat notifications enabled.' : 'Notification permission declined.');
    });

    // Channel Modal Save
    $('tc-ch-save-btn')?.addEventListener('click', saveChannelFromModal);

    // Composer Events
    const inp = $('tc-composer-input');
    const doSend = () => {
      const val = inp?.value || '';
      const atts = state.stagedAttachments.splice(0);
      if (!val.trim() && !atts.length) return;
      sendMessage({ text: val, attachments: atts });
      inp.value = '';
      autoResizeTextarea(inp);
      saveCurrentDraft();
      renderStagedAttachments();
    };

    $('tc-send-btn')?.addEventListener('click', doSend);
    inp?.addEventListener('input', () => {
      autoResizeTextarea(inp);
      saveCurrentDraft();
      updateMentionSuggestions();
    });
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        cancelComposerMode();
        $('tc-mention-pop')?.classList.add('hidden');
        $('tc-emoji-pop')?.classList.add('hidden');
      } else if (e.key === 'Enter' && !e.shiftKey && state.enterToSend) {
        e.preventDefault();
        doSend();
      }
    });

    $('tc-composer-ctx-close')?.addEventListener('click', () => {
      cancelComposerMode();
      if (inp) { inp.value = ''; autoResizeTextarea(inp); }
    });
    $('tc-toggle-fmt-btn')?.addEventListener('click', () => $('tc-format-bar')?.classList.toggle('hidden'));
    $('tc-emoji-btn')?.addEventListener('click', (e) => { e.stopPropagation(); openEmojiPicker('composer'); });
    $('tc-mention-btn')?.addEventListener('click', () => {
      if (!inp) return;
      inp.value += (inp.value && !inp.value.endsWith(' ') ? ' ' : '') + '@';
      inp.focus();
      updateMentionSuggestions();
    });

    document.querySelectorAll('[data-tc-fmt]').forEach((b) => {
      b.addEventListener('click', () => {
        const f = b.dataset.tcFmt;
        if (f === 'bold') applyFormatWrap('**');
        else if (f === 'italic') applyFormatWrap('*');
        else if (f === 'strike') applyFormatWrap('~~');
        else if (f === 'code') applyFormatWrap('`');
        else if (f === 'block') applyFormatWrap('```\n', '\n```');
        else if (f === 'ul') applyFormatWrap('\n- ', '');
        else if (f === 'ol') applyFormatWrap('\n1. ', '');
        else if (f === 'link') {
          const url = prompt('Enter HTTPS link URL:', 'https://');
          if (url && /^https?:\/\//i.test(url)) applyFormatWrap(url, '');
        }
      });
    });

    // File Attachment Picker & Drag-and-Drop
    $('tc-attach-input')?.addEventListener('change', async (e) => {
      for (const f of Array.from(e.target.files || [])) {
        const att = await readValidatedAttachment(f);
        if (att) state.stagedAttachments.push(att);
      }
      e.target.value = '';
      renderStagedAttachments();
    });

    const mainPanel = $('tc-main-panel');
    mainPanel?.addEventListener('dragover', (e) => { e.preventDefault(); mainPanel.classList.add('is-drop-active'); });
    mainPanel?.addEventListener('dragleave', () => mainPanel.classList.remove('is-drop-active'));
    mainPanel?.addEventListener('drop', async (e) => {
      e.preventDefault();
      mainPanel.classList.remove('is-drop-active');
      for (const f of Array.from(e.dataTransfer?.files || [])) {
        const att = await readValidatedAttachment(f);
        if (att) state.stagedAttachments.push(att);
      }
      renderStagedAttachments();
    });

    // Away / Online Presence Tracking
    const resetAway = () => {
      if (state.myPresence !== 'online') {
        state.myPresence = 'online';
        sendChatPayload({ type: 'chat:presence', presence: 'online' });
      }
      clearTimeout(state.awayTimer);
      state.awayTimer = setTimeout(() => {
        state.myPresence = 'away';
        sendChatPayload({ type: 'chat:presence', presence: 'away' });
      }, 4 * 60 * 1000);
    };
    ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, resetAway, { passive: true }));

    // Dismiss Popovers on Outside Click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#tc-emoji-pop') && !e.target.closest('#tc-emoji-btn')) $('tc-emoji-pop')?.classList.add('hidden');
      if (!e.target.closest('#tc-mention-pop') && !e.target.closest('#tc-composer-input')) $('tc-mention-pop')?.classList.add('hidden');
      if (!e.target.closest('#tc-nav-more-pop') && !e.target.closest('#tc-nav-more-btn')) $('tc-nav-more-pop')?.classList.add('hidden');
    });

    window.addEventListener('online', updateChatConnChip);
    window.addEventListener('offline', updateChatConnChip);

    if (c.getWorkspace?.()) {
      window.__osTeamChat.onWorkspaceReady();
    }
  }

  if (window.__osCollabCore) initTeamChat();
  else window.addEventListener('opensign:collab-ready', initTeamChat, { once: true });
})();
