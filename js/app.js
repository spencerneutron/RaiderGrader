// Full original Bucketed Grading logic (externalized module)
// No exports needed; importing this module runs it and wires UI behavior.

const SCHEMA_VERSION = 1;
const STORAGE_KEY = 'bucketed-grading.v1';

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const el = (tag, props={}, ...children) => {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const c of children) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return node;
};

function safeParse(jsonText) {
  try { return JSON.parse(jsonText); }
  catch { return null; }
}

function nowIso() { return new Date().toISOString(); }
function uuid() { return crypto.randomUUID(); }

// --- Storage Layer (guarded) ---
const Storage = {
  load() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeParse(raw);
    if (!parsed || typeof parsed !== 'object') {
      // Backup the corrupt payload and reset
      localStorage.setItem(`${STORAGE_KEY}.bak.${Date.now()}`, raw);
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    // Migrate if needed
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return migrate(parsed);
    }
    return parsed;
  },
  save(state) {
    const payload = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, payload);
  },
  exportAll() {
    return new Blob([localStorage.getItem(STORAGE_KEY) ?? '{}'], { type: 'application/json' });
  },
  importAll(text) {
    // Guarded: verify JSON and schema field. If missing, still accept with default.
    const parsed = safeParse(text) ?? {};
    if (!parsed.schemaVersion) parsed.schemaVersion = SCHEMA_VERSION;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  },
  wipe() {
    localStorage.removeItem(STORAGE_KEY);
  }
};

function migrate(old) {
  // No migrations yet; keep hook for future versions
  old.schemaVersion = SCHEMA_VERSION;
  Storage.save(old);
  return old;
}

// --- Domain Models ---
// Card: { id, name, points (int), group, notes }
// Player: { id, name }
// Session: { id, name, status: 'open'|'closed', startedAt, closedAt?, assignments: Assignment[] }
// Assignment: { id, playerId, cardId, pointsSnapshot, note?, at }

function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    cards: [],
    roster: [],
    sessions: [],
    activeSessionId: null,
    meta: { createdAt: nowIso() }
  };
}

let state = Storage.load() ?? emptyState();

// --- State helpers ---
function getActiveSession() { return state.sessions.find(s => s.id === state.activeSessionId) ?? null; }
function setActiveSession(id) { state.activeSessionId = id; persistAndRender(); }
function addCard(card) { state.cards.push(card); persistAndRender(); }
function updateCard(id, patch) {
  const c = state.cards.find(x => x.id === id);
  if (!c) return;
  Object.assign(c, patch);
  persistAndRender();
}
function removeCard(id) {
  state.cards = state.cards.filter(c => c.id !== id);
  // Also remove orphaned assignments?
  for (const s of state.sessions) {
    s.assignments = s.assignments.filter(a => a.cardId !== id);
  }
  persistAndRender();
}
function addPlayer(name) { state.roster.push({ id: uuid(), name }); persistAndRender(); }
function removePlayer(id) {
  state.roster = state.roster.filter(p => p.id !== id);
  for (const s of state.sessions) {
    s.assignments = s.assignments.filter(a => a.playerId !== id);
  }
  persistAndRender();
}
function startSession(name) {
  const s = {
    id: uuid(),
    name: name || `Session ${state.sessions.length + 1}`,
    status: 'open',
    startedAt: nowIso(),
    assignments: []
  };
  state.sessions.push(s);
  state.activeSessionId = s.id;
  persistAndRender();
  return s;
}
function closeSession(id) {
  const s = state.sessions.find(x => x.id === id);
  if (!s) return;
  s.status = 'closed';
  s.closedAt = nowIso();
  if (state.activeSessionId === s.id) state.activeSessionId = null;
  persistAndRender();
}
function assignCard(playerId, cardId, note='') {
  const s = getActiveSession();
  if (!s) return;
  const card = state.cards.find(c => c.id === cardId);
  if (!card) return;
  s.assignments.push({
    id: uuid(),
    playerId,
    cardId,
    pointsSnapshot: Number(card.points) || 0, // snapshot in case card changes later
    note: note?.trim() || undefined,
    at: nowIso()
  });
  persistAndRender();
}
function undoLastAssignment() {
  const s = getActiveSession();
  if (!s || s.assignments.length === 0) return;
  s.assignments.pop();
  persistAndRender();
}

function persistAndRender() {
  Storage.save(state);
  renderAll();
}

// --- Derived views ---
function tallyForSession(session) {
  const byPlayer = new Map();
  for (const p of state.roster) byPlayer.set(p.id, 0);
  for (const a of session.assignments) {
    byPlayer.set(a.playerId, (byPlayer.get(a.playerId) ?? 0) + (a.pointsSnapshot || 0));
  }
  return byPlayer; // Map<playerId, totalPoints>
}

function leaderboardRows(session) {
  const totals = tallyForSession(session);
  const rows = state.roster.map(p => ({
    player: p,
    total: totals.get(p.id) ?? 0
  }));
  rows.sort((a,b) => b.total - a.total);
  return rows;
}

// --- UI Renders ---
const ui = {
  storageKey: $('#storage-key'),
  schemaVersion: $('#schema-version'),

  // Cards
  cardName: $('#card-name'), cardPoints: $('#card-points'), cardGroup: $('#card-group'), cardNotes: $('#card-notes'),
  addCardBtn: $('#add-card'), exportCards: $('#export-cards'), importCardsInput: $('#import-cards-input'),
  cardList: $('#card-list'),

  // Roster
  playerName: $('#player-name'), addPlayerBtn: $('#add-player'),
  playerList: $('#player-list'),
  exportRoster: $('#export-roster'), importRosterInput: $('#import-roster-input'),

  // Sessions
  sessionName: $('#session-name'), startSessionBtn: $('#start-session'),
  activeSessionSelect: $('#active-session'), closeSessionBtn: $('#close-session'),
  sessionMeta: $('#session-meta'),

  // Assign
  assignPlayer: $('#assign-player'), assignCard: $('#assign-card'),
  assignNotes: $('#assign-notes'), assignBtn: $('#assign-btn'), undoLastBtn: $('#undo-last'),
  recentAssignments: $('#recent-assignments'),

  // Leaderboard & audit
  leaderboard: $('#leaderboard'), auditLog: $('#audit-log'),

  // Storage all
  wipeStorage: $('#wipe-storage'), exportAll: $('#export-everything'), importAllInput: $('#import-everything-input')
};

function renderStorageMeta() {
  ui.storageKey.textContent = STORAGE_KEY;
  ui.schemaVersion.textContent = String(SCHEMA_VERSION);
}

function renderCards() {
  ui.cardList.innerHTML = '';
  if (state.cards.length === 0) {
    ui.cardList.append(el('div', { className: 'muted small' }, 'No cards added yet.'));
    return;
  }

  for (const c of state.cards) {
    const row = el('div', { className: 'row card mt8' });
    const info = el('div', { className: 'grow' },
      el('div', {}, el('strong', {}, c.name), ' ',
        el('span', { className:'pill' }, `${c.points > 0 ? '+' : ''}${c.points}`)),
      el('div', { className:'small muted mt8' }, c.group || '—'),
      c.notes ? el('div', { className:'small mt8' }, c.notes) : el('span', {})
    );
    const editBtn = el('button', { className:'btn' }, 'Edit');
    const delBtn = el('button', { className:'btn warn mt8' }, 'Delete');

    editBtn.onclick = () => {
      const name = prompt('Card name:', c.name);
      if (name == null) return;
      const points = Number(prompt('Points (int):', String(c.points)));
      if (Number.isNaN(points)) return alert('Points must be a number.');
      const group = prompt('Group:', c.group ?? '') ?? '';
      const notes = prompt('Notes:', c.notes ?? '') ?? '';
      updateCard(c.id, { name: name.trim(), points, group: group.trim(), notes: notes.trim() });
    };
    delBtn.onclick = () => {
      if (confirm(`Delete card "${c.name}"? This removes it from future use and clears it from session assignments.`)) {
        removeCard(c.id);
      }
    };
    const right = el('div', {}, editBtn, delBtn);
    row.append(info, right);
    ui.cardList.append(row);
  }
}

function renderRoster() {
  ui.playerList.innerHTML = '';
  if (state.roster.length === 0) {
    ui.playerList.append(el('div', { className:'muted small' }, 'No players yet.'));
    return;
  }
  for (const p of state.roster) {
    const row = el('div', { className:'row card mt8' });
    const info = el('div', { className:'grow' }, el('strong', {}, p.name));
    const delBtn = el('button', { className:'btn warn' }, 'Remove');
    delBtn.onclick = () => {
      if (confirm(`Remove "${p.name}" from roster?`)) removePlayer(p.id);
    };
    row.append(info, delBtn);
    ui.playerList.append(row);
  }
}

function renderSessionControls() {
  // Active session selector
  ui.activeSessionSelect.innerHTML = '';
  const placeholder = el('option', { value:'' }, state.activeSessionId ? 'Switch active session…' : 'No active session');
  ui.activeSessionSelect.append(placeholder);

  for (const s of state.sessions.slice().reverse()) { // newest first
    const opt = el('option', { value: s.id },
      `${s.status === 'open' ? '🟢' : '⚪️'} ${s.name} — ${new Date(s.startedAt).toLocaleString()}`
    );
    ui.activeSessionSelect.append(opt);
  }

  ui.sessionMeta.innerHTML = '';
  const active = getActiveSession();
  if (active) {
    const total = active.assignments.length;
    ui.sessionMeta.append(
      el('div', {}, `Active: `, el('strong', {}, active.name)),
      el('div', { className:'small muted' }, `Started ${new Date(active.startedAt).toLocaleString()} — ${total} assignments`)
    );
  } else {
    ui.sessionMeta.append(el('div', { className:'muted' }, 'No active session.'));
  }
}

function renderAssignSelectors() {
  // players
  ui.assignPlayer.innerHTML = '';
  for (const p of state.roster) {
    ui.assignPlayer.append(el('option', { value: p.id }, p.name));
  }
  // cards
  ui.assignCard.innerHTML = '';
  for (const c of state.cards) {
    ui.assignCard.append(el('option', { value: c.id }, `${c.name} (${c.points > 0 ? '+' : ''}${c.points})`));
  }

  const active = getActiveSession();
  const disabled = !active || state.roster.length === 0 || state.cards.length === 0;
  ui.assignBtn.disabled = disabled;
  ui.undoLastBtn.disabled = !active || active.assignments.length === 0;
}

function renderRecentAssignments() {
  ui.recentAssignments.innerHTML = '';
  const s = getActiveSession();
  if (!s || s.assignments.length === 0) {
    ui.recentAssignments.append(el('div', { className:'muted small' }, 'No assignments yet.'));
    return;
    }
  const last = s.assignments.slice(-8).reverse();
  for (const a of last) {
    const p = state.roster.find(p => p.id === a.playerId);
    const c = state.cards.find(c => c.id === a.cardId);
    ui.recentAssignments.append(
      el('span', { className:'tag' },
        `${p?.name ?? 'Unknown'} · ${c?.name ?? 'Card'} · ${a.pointsSnapshot > 0 ? '+' : ''}${a.pointsSnapshot}`)
    );
  }
}

function renderLeaderboard() {
  ui.leaderboard.innerHTML = '';
  const s = getActiveSession();
  if (!s) {
    ui.leaderboard.append(el('tr', {}, el('td', {colSpan:2, className:'muted'}, 'No active session.')));
    return;
  }
  const rows = leaderboardRows(s);
  for (const r of rows) {
    ui.leaderboard.append(
      el('tr', {},
        el('td', {}, r.player.name),
        el('td', { className:'right mono' }, (r.total > 0 ? '+' : '') + r.total)
      )
    );
  }
}

function renderAuditLog() {
  ui.auditLog.innerHTML = '';
  const s = getActiveSession();
  if (!s || s.assignments.length === 0) {
    ui.auditLog.append(el('div', { className:'muted small' }, 'No activity.'));
    return;
  }
  for (const a of s.assignments.slice().reverse()) {
    const p = state.roster.find(p => p.id === a.playerId);
    const c = state.cards.find(c => c.id === a.cardId);
    ui.auditLog.append(
      el('div', { className:'row card mt8' },
        el('div', { className:'grow' },
          el('div', {}, el('strong', {}, p?.name ?? 'Unknown'), ' · ', (c?.name ?? 'Card'),
            ' · ', el('span', { className: a.pointsSnapshot >= 0 ? 'success mono' : 'danger mono' },
            (a.pointsSnapshot > 0 ? '+' : '') + a.pointsSnapshot)),
          el('div', { className:'small muted mt8' }, new Date(a.at).toLocaleString()),
          a.note ? el('div', { className:'small mt8' }, 'Note: ', a.note) : el('span', {})
        )
      )
    );
  }
}

function renderAll() {
  renderStorageMeta();
  renderCards();
  renderRoster();
  renderSessionControls();
  renderAssignSelectors();
  renderRecentAssignments();
  renderLeaderboard();
  renderAuditLog();
}

// --- Events ---
// Cards
ui.addCardBtn.onclick = () => {
  const name = ui.cardName.value.trim();
  const points = Number(ui.cardPoints.value.trim());
  const group = ui.cardGroup.value.trim();
  const notes = ui.cardNotes.value.trim();
  if (!name) return alert('Card name is required.');
  if (Number.isNaN(points)) return alert('Points must be a number.');
  addCard({ id: uuid(), name, points, group, notes });
  ui.cardName.value = ''; ui.cardPoints.value=''; ui.cardGroup.value=''; ui.cardNotes.value='';
};
ui.exportCards.onclick = () => {
  const blob = new Blob([JSON.stringify(state.cards, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'cards.json' });
  a.click();
  URL.revokeObjectURL(a.href);
};
ui.importCardsInput.onchange = async (e) => {
  const file = e.target.files?.[0]; if (!file) return;
  const text = await file.text();
  const arr = safeParse(text);
  if (!Array.isArray(arr)) return alert('Invalid cards JSON.');
  // naive merge by id; new ids get appended
  const byId = new Map(state.cards.map(c => [c.id, c]));
  for (const c of arr) {
    if (!c?.id) c.id = uuid();
    byId.set(c.id, { id: c.id, name: c.name ?? 'Card', points: Number(c.points)||0, group: c.group ?? '', notes: c.notes ?? '' });
  }
  state.cards = Array.from(byId.values());
  persistAndRender();
  ui.importCardsInput.value = '';
};

// Roster
ui.addPlayerBtn.onclick = () => {
  const name = ui.playerName.value.trim();
  if (!name) return;
  addPlayer(name);
  ui.playerName.value = '';
};
ui.exportRoster.onclick = () => {
  const blob = new Blob([JSON.stringify(state.roster, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'roster.json' });
  a.click();
  URL.revokeObjectURL(a.href);
};
ui.importRosterInput.onchange = async (e) => {
  const file = e.target.files?.[0]; if (!file) return;
  const text = await file.text();
  const arr = safeParse(text);
  if (!Array.isArray(arr)) return alert('Invalid roster JSON.');
  const seen = new Set(state.roster.map(p => p.name.toLowerCase()));
  for (const p of arr) {
    const name = (p?.name ?? '').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    state.roster.push({ id: uuid(), name });
    seen.add(name.toLowerCase());
  }
  persistAndRender();
  ui.importRosterInput.value = '';
};

// Sessions
ui.startSessionBtn.onclick = () => {
  const name = ui.sessionName.value.trim();
  startSession(name);
  ui.sessionName.value = '';
};
ui.activeSessionSelect.onchange = (e) => {
  const id = e.target.value || null;
  if (!id) return;
  setActiveSession(id);
  ui.activeSessionSelect.value = '';
};
ui.closeSessionBtn.onclick = () => {
  const s = getActiveSession();
  if (!s) return alert('No active session.');
  if (!confirm(`Close session "${s.name}"?`)) return;
  closeSession(s.id);
};

// Assign
ui.assignBtn.onclick = () => {
  const s = getActiveSession();
  if (!s) return alert('Start a session first.');
  const playerId = ui.assignPlayer.value;
  const cardId = ui.assignCard.value;
  if (!playerId || !cardId) return;
  const note = ui.assignNotes.value.trim();
  assignCard(playerId, cardId, note);
  ui.assignNotes.value = '';
};
ui.undoLastBtn.onclick = () => { undoLastAssignment(); };

// Storage all
ui.wipeStorage.onclick = () => {
  if (!confirm('This will delete all local data for this app. Proceed?')) return;
  Storage.wipe(); state = emptyState(); renderAll();
};
ui.exportAll.onclick = () => {
  const blob = Storage.exportAll();
  const a = el('a', { href: URL.createObjectURL(blob), download: 'bucketed-grading-export.json' });
  a.click();
  URL.revokeObjectURL(a.href);
};
ui.importAllInput.onchange = async (e) => {
  const file = e.target.files?.[0]; if (!file) return;
  const text = await file.text();
  // backup current first
  localStorage.setItem(`${STORAGE_KEY}.bak.${Date.now()}`, localStorage.getItem(STORAGE_KEY) ?? '{}');
  const parsed = Storage.importAll(text);
  state = parsed;
  renderAll();
  ui.importAllInput.value = '';
};

// --- Seed a few example cards on first run for convenience ---
if (!state.cards.length) {
  state.cards.push(
    { id: uuid(), name:'Critical mistake', points:-25, group:'Critical', notes:'E.g., safety violation' },
    { id: uuid(), name:'Late submission', points:-5, group:'Minor', notes:'' },
    { id: uuid(), name:'Exceptional insight', points:+15, group:'Reward', notes:'Clear originality/leadership' }
  );
}
persistAndRender();
