/*
 * Free Kanban board for getkankan.com/tools/free-kanban-board/.
 * Plain JavaScript, no dependencies, no network requests, no cookies.
 * The board is kept in this browser's localStorage only.
 *
 * Part 1 (the model) is pure and runs under Node for board.test.mjs.
 * Part 2 (the page) runs only in a browser.
 * User text is always rendered with textContent. This file never uses innerHTML.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- Part 1: model

  var STORAGE_KEY = 'kankan-free-board-v1';
  var BACKUP_KEY = 'kankan-free-board-v1-unreadable';
  var APP_ID = 'kankan-free-board';
  var VERSION = 1;
  var DEFAULT_COLUMNS = ['To Do', 'Doing', 'Done'];
  var LIMITS = {
    title: 300,          // card title, characters
    column: 80,          // column name, characters
    notes: 10000,        // card notes, characters
    item: 300,           // checklist item, characters
    items: 500,          // checklist items in one card
    columns: 50,         // columns on one board
    depth: 100,          // boards inside cards inside boards ...
    fileBytes: 2 * 1024 * 1024,   // backup file to restore
    storageChars: 12 * 1024 * 1024 // stored document (guard only)
  };
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function InvalidData(message) { this.message = message; }

  function fail(message) { throw new InvalidData(message); }

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  var idCounter = 0;
  function newId() {
    var c = global.crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    idCounter += 1;
    return 'id-' + Date.now().toString(36) + '-' + idCounter.toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function clip(value, max) {
    return String(value == null ? '' : value).slice(0, max);
  }

  function isValidDate(s) {
    var m = DATE_RE.exec(s);
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function addDays(iso, n) {
    var m = DATE_RE.exec(iso);
    var dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    return dt.toISOString().slice(0, 10);
  }

  function makeColumn(title) {
    return { id: newId(), title: clip(title, LIMITS.column), cards: [] };
  }

  function makeBoard(titles) {
    return { columns: (titles || DEFAULT_COLUMNS).map(makeColumn) };
  }

  function makeCard(title, extra) {
    var card = { id: newId(), title: clip(title, LIMITS.title), notes: '', due: '', checklist: [], board: null };
    if (extra) {
      if (extra.notes) card.notes = clip(extra.notes, LIMITS.notes);
      if (extra.due && isValidDate(extra.due)) card.due = extra.due;
      if (extra.checklist) card.checklist = extra.checklist.map(function (it) {
        return { id: newId(), text: clip(it[0], LIMITS.item), done: !!it[1] };
      });
      if (extra.board) card.board = extra.board;
    }
    return card;
  }

  function makeDoc(root) {
    return { app: APP_ID, version: VERSION, root: root };
  }

  function emptyDoc() { return makeDoc(makeBoard()); }

  // The board a first-time visitor sees. today = 'YYYY-MM-DD'.
  function exampleDoc(today) {
    var trip = makeBoard();
    trip.columns[0].cards.push(
      makeCard('Book the campsite', { due: addDays(today, 10) }),
      makeCard('Buy a new tent')
    );
    trip.columns[1].cards.push(
      makeCard('Choose the route', { checklist: [['Pick three towns to stop in', true], ['Check the train times', false]] })
    );
    trip.columns[2].cards.push(makeCard('Ask for two weeks off work'));

    var root = makeBoard();
    root.columns[0].cards.push(
      makeCard('Renew passport', { notes: 'The passport website is down: try again on Monday.', due: addDays(today, 21) }),
      makeCard('Book the dentist')
    );
    root.columns[1].cards.push(
      makeCard('Plan the summer trip', { notes: 'Two weeks in July, by train.', board: trip }),
      makeCard('Fix the bike light', { checklist: [['Buy new batteries', true], ['Check the wire', false], ['Test it at night', false]] })
    );
    root.columns[2].cards.push(makeCard('Return the library books'));
    return makeDoc(root);
  }

  // ---- reading and validating (storage and backup files share this path)

  function sanitizeId(v, ids) {
    var id = (typeof v === 'string' && ID_RE.test(v) && !ids.has(v)) ? v : newId();
    while (ids.has(id)) id = newId();
    ids.add(id);
    return id;
  }

  function readString(obj, key, max, what, required) {
    if (!has(obj, key)) {
      if (required) fail('The file is missing ' + what + '.');
      return '';
    }
    var v = obj[key];
    if (typeof v !== 'string') fail('The file has ' + what + ' that is not text.');
    if (v.length > max) fail('The file has ' + what + ' that is longer than ' + max + ' characters.');
    return v;
  }

  function sanitizeItem(raw, ids) {
    if (!isPlainObject(raw)) fail('The file has a checklist item in the wrong format.');
    var done = has(raw, 'done') ? raw.done : false;
    if (typeof done !== 'boolean') fail('The file has a checklist item in the wrong format.');
    return {
      id: sanitizeId(has(raw, 'id') ? raw.id : null, ids),
      text: readString(raw, 'text', LIMITS.item, 'a checklist item', true),
      done: done
    };
  }

  function sanitizeCard(raw, depth, ids) {
    if (!isPlainObject(raw)) fail('The file has a card in the wrong format.');
    var card = {
      id: sanitizeId(has(raw, 'id') ? raw.id : null, ids),
      title: readString(raw, 'title', LIMITS.title, 'a card title', true),
      notes: readString(raw, 'notes', LIMITS.notes, 'card notes', false),
      due: readString(raw, 'due', 10, 'a due date', false),
      checklist: [],
      board: null
    };
    if (card.due !== '' && !isValidDate(card.due)) fail('The file has a due date that is not a real date.');
    if (has(raw, 'checklist')) {
      var list = raw.checklist;
      if (!Array.isArray(list)) fail('The file has a checklist in the wrong format.');
      if (list.length > LIMITS.items) fail('The file has a checklist with more than ' + LIMITS.items + ' items.');
      for (var i = 0; i < list.length; i++) card.checklist.push(sanitizeItem(list[i], ids));
    }
    if (has(raw, 'board') && raw.board !== null) card.board = sanitizeBoard(raw.board, depth + 1, ids);
    return card;
  }

  function sanitizeColumn(raw, depth, ids) {
    if (!isPlainObject(raw)) fail('The file has a column in the wrong format.');
    var col = {
      id: sanitizeId(has(raw, 'id') ? raw.id : null, ids),
      title: readString(raw, 'title', LIMITS.column, 'a column name', true),
      cards: []
    };
    if (!has(raw, 'cards') || !Array.isArray(raw.cards)) fail('The file has a column without a list of cards.');
    for (var i = 0; i < raw.cards.length; i++) col.cards.push(sanitizeCard(raw.cards[i], depth, ids));
    return col;
  }

  function sanitizeBoard(raw, depth, ids) {
    if (depth > LIMITS.depth) fail('The file has boards inside cards more than ' + LIMITS.depth + ' levels deep.');
    if (!isPlainObject(raw)) fail('The file has a board in the wrong format.');
    if (!has(raw, 'columns') || !Array.isArray(raw.columns)) fail('The file has a board without columns.');
    var cols = raw.columns;
    if (cols.length < 1) fail('The file has a board without columns.');
    if (cols.length > LIMITS.columns) fail('The file has a board with more than ' + LIMITS.columns + ' columns.');
    var board = { columns: [] };
    for (var i = 0; i < cols.length; i++) board.columns.push(sanitizeColumn(cols[i], depth, ids));
    return board;
  }

  // Returns { ok: true, doc } or { ok: false, error, newer }.
  function sanitizeDoc(input) {
    try {
      if (!isPlainObject(input) || !has(input, 'app') || input.app !== APP_ID) {
        fail('This file is not a backup of this Kanban board.');
      }
      if (!has(input, 'version') || typeof input.version !== 'number' || !Number.isInteger(input.version)) {
        fail('This file is not a backup of this Kanban board.');
      }
      if (input.version > VERSION) {
        return { ok: false, newer: true, error: 'This board was saved by a newer version of this page. Reload the page and try again.' };
      }
      if (input.version !== VERSION) fail('This file is not a backup of this Kanban board.');
      if (!has(input, 'root')) fail('The file has no board in it.');
      var ids = new Set();
      return { ok: true, doc: makeDoc(sanitizeBoard(input.root, 0, ids)) };
    } catch (e) {
      if (e instanceof InvalidData) return { ok: false, error: e.message };
      if (e instanceof RangeError) return { ok: false, error: 'The file has boards inside cards too many levels deep.' };
      throw e;
    }
  }

  // Parse a JSON string (a stored document or a backup file).
  function readDoc(text, maxChars) {
    if (typeof text !== 'string') return { ok: false, error: 'This file is not a backup of this Kanban board.' };
    if (text.length > (maxChars || LIMITS.fileBytes)) return { ok: false, error: 'The file is too big. A backup can be up to 2 MB.' };
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: 'This file is not a backup of this Kanban board. It is not valid JSON.' };
    }
    return sanitizeDoc(data);
  }

  function serialize(doc, pretty) {
    return pretty ? JSON.stringify(doc, null, 2) : JSON.stringify(doc);
  }

  // ---- storage (works with window.localStorage or a test double)

  function isQuotaError(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  }

  // Returns { status: 'empty' | 'ok' | 'unreadable' | 'newer' | 'unavailable', doc?, raw?, error? }
  function loadFromStorage(storage) {
    var raw;
    try {
      if (!storage) return { status: 'unavailable' };
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      return { status: 'unavailable' };
    }
    if (raw === null || raw === undefined) return { status: 'empty' };
    var r = readDoc(raw, LIMITS.storageChars);
    if (r.ok) return { status: 'ok', doc: r.doc };
    // Keep the data we cannot read, so nothing is lost when a new board is saved.
    try { storage.setItem(BACKUP_KEY, raw); } catch (e) { /* the original stays under STORAGE_KEY until the user chooses */ }
    return { status: r.newer ? 'newer' : 'unreadable', raw: String(raw), error: r.error };
  }

  // Returns { ok: true } or { ok: false, reason: 'quota' | 'unavailable' }
  function saveToStorage(storage, doc) {
    try {
      if (!storage) return { ok: false, reason: 'unavailable' };
      storage.setItem(STORAGE_KEY, serialize(doc));
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: isQuotaError(e) ? 'quota' : 'unavailable' };
    }
  }

  // ---- lookups

  function findColumn(board, columnId) {
    for (var i = 0; i < board.columns.length; i++) {
      if (board.columns[i].id === columnId) return { column: board.columns[i], index: i };
    }
    return null;
  }

  function findCard(board, cardId) {
    for (var c = 0; c < board.columns.length; c++) {
      var cards = board.columns[c].cards;
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].id === cardId) return { card: cards[i], column: board.columns[c], columnIndex: c, index: i };
      }
    }
    return null;
  }

  // path = list of card ids, from the root board down. Returns the deepest valid board.
  function resolvePath(root, path) {
    var board = root;
    var trail = [];
    for (var i = 0; i < (path || []).length; i++) {
      var hit = findCard(board, path[i]);
      if (!hit || !hit.card.board) break;
      trail.push({ card: hit.card, parent: board });
      board = hit.card.board;
    }
    return { board: board, trail: trail, path: trail.map(function (t) { return t.card.id; }) };
  }

  // ---- counts

  // The last column of a board counts as done.
  function boardProgress(board) {
    var total = 0;
    for (var i = 0; i < board.columns.length; i++) total += board.columns[i].cards.length;
    var last = board.columns[board.columns.length - 1];
    return { done: last ? last.cards.length : 0, total: total };
  }

  function checklistProgress(card) {
    var done = 0;
    for (var i = 0; i < card.checklist.length; i++) if (card.checklist[i].done) done++;
    return { done: done, total: card.checklist.length };
  }

  // All cards on a board and on every board inside its cards.
  function countAllCards(board) {
    var n = 0;
    var stack = [board];
    while (stack.length) {
      var b = stack.pop();
      for (var c = 0; c < b.columns.length; c++) {
        var cards = b.columns[c].cards;
        n += cards.length;
        for (var i = 0; i < cards.length; i++) if (cards[i].board) stack.push(cards[i].board);
      }
    }
    return n;
  }

  function maxDepth(board) {
    var deepest = 0;
    var stack = [[board, 0]];
    while (stack.length) {
      var top = stack.pop();
      if (top[1] > deepest) deepest = top[1];
      var b = top[0];
      for (var c = 0; c < b.columns.length; c++) {
        var cards = b.columns[c].cards;
        for (var i = 0; i < cards.length; i++) if (cards[i].board) stack.push([cards[i].board, top[1] + 1]);
      }
    }
    return deepest;
  }

  // ---- changes. All functions change the board in place.

  function addCard(board, columnId, title) {
    var t = clip(String(title || '').trim(), LIMITS.title);
    var col = findColumn(board, columnId);
    if (!col || !t) return null;
    var card = makeCard(t);
    col.column.cards.push(card);
    return card;
  }

  function updateCard(card, fields) {
    if (has(fields, 'title')) card.title = clip(fields.title, LIMITS.title);
    if (has(fields, 'notes')) card.notes = clip(fields.notes, LIMITS.notes);
    if (has(fields, 'due')) card.due = (fields.due && isValidDate(fields.due)) ? fields.due : '';
    return card;
  }

  function deleteCard(board, cardId) {
    var hit = findCard(board, cardId);
    if (!hit) return null;
    hit.column.cards.splice(hit.index, 1);
    return hit.card;
  }

  // toIndex is the position in the target column after the card has left its old place.
  function moveCard(board, cardId, toColumnId, toIndex) {
    var hit = findCard(board, cardId);
    var to = findColumn(board, toColumnId);
    if (!hit || !to) return null;
    hit.column.cards.splice(hit.index, 1);
    var list = to.column.cards;
    var i = typeof toIndex === 'number' && isFinite(toIndex) ? Math.floor(toIndex) : list.length;
    if (i < 0) i = 0;
    if (i > list.length) i = list.length;
    list.splice(i, 0, hit.card);
    return { card: hit.card, from: hit.column, to: to.column, index: i, count: list.length };
  }

  // Keyboard moves: dx = -1/+1 changes column (card goes to the end), dy = -1/+1 changes position.
  function moveCardBy(board, cardId, dx, dy) {
    var hit = findCard(board, cardId);
    if (!hit) return null;
    if (dx) {
      var ci = hit.columnIndex + dx;
      if (ci < 0 || ci >= board.columns.length) return null;
      return moveCard(board, cardId, board.columns[ci].id, board.columns[ci].cards.length);
    }
    if (dy) {
      var ni = hit.index + dy;
      if (ni < 0 || ni >= hit.column.cards.length) return null;
      return moveCard(board, cardId, hit.column.id, ni);
    }
    return null;
  }

  function addColumn(board, title) {
    if (board.columns.length >= LIMITS.columns) return null;
    var col = makeColumn(String(title || '').trim() || 'New column');
    board.columns.push(col);
    return col;
  }

  function renameColumn(board, columnId, title) {
    var hit = findColumn(board, columnId);
    if (!hit) return null;
    hit.column.title = clip(title, LIMITS.column);
    return hit.column;
  }

  function moveColumn(board, columnId, toIndex) {
    var hit = findColumn(board, columnId);
    if (!hit) return false;
    var i = Math.max(0, Math.min(board.columns.length - 1, toIndex));
    board.columns.splice(hit.index, 1);
    board.columns.splice(i, 0, hit.column);
    return true;
  }

  // A board keeps at least one column.
  function deleteColumn(board, columnId) {
    var hit = findColumn(board, columnId);
    if (!hit || board.columns.length <= 1) return null;
    board.columns.splice(hit.index, 1);
    return hit.column;
  }

  function addChecklistItem(card, text) {
    var t = clip(String(text || '').trim(), LIMITS.item);
    if (!t || card.checklist.length >= LIMITS.items) return null;
    var item = { id: newId(), text: t, done: false };
    card.checklist.push(item);
    return item;
  }

  function findItem(card, itemId) {
    for (var i = 0; i < card.checklist.length; i++) if (card.checklist[i].id === itemId) return i;
    return -1;
  }

  function updateChecklistItem(card, itemId, fields) {
    var i = findItem(card, itemId);
    if (i < 0) return null;
    var item = card.checklist[i];
    if (has(fields, 'text')) item.text = clip(fields.text, LIMITS.item);
    if (has(fields, 'done')) item.done = !!fields.done;
    return item;
  }

  function deleteChecklistItem(card, itemId) {
    var i = findItem(card, itemId);
    if (i < 0) return null;
    return card.checklist.splice(i, 1)[0];
  }

  function addInnerBoard(card) {
    if (!card.board) card.board = makeBoard();
    return card.board;
  }

  function removeInnerBoard(card) {
    var b = card.board;
    card.board = null;
    return b;
  }

  var Model = {
    STORAGE_KEY: STORAGE_KEY, BACKUP_KEY: BACKUP_KEY, APP_ID: APP_ID, VERSION: VERSION,
    LIMITS: LIMITS, DEFAULT_COLUMNS: DEFAULT_COLUMNS,
    newId: newId, isValidDate: isValidDate, addDays: addDays,
    makeBoard: makeBoard, makeCard: makeCard, makeDoc: makeDoc, emptyDoc: emptyDoc, exampleDoc: exampleDoc,
    sanitizeDoc: sanitizeDoc, readDoc: readDoc, serialize: serialize,
    isQuotaError: isQuotaError, loadFromStorage: loadFromStorage, saveToStorage: saveToStorage,
    findColumn: findColumn, findCard: findCard, resolvePath: resolvePath,
    boardProgress: boardProgress, checklistProgress: checklistProgress, countAllCards: countAllCards, maxDepth: maxDepth,
    addCard: addCard, updateCard: updateCard, deleteCard: deleteCard, moveCard: moveCard, moveCardBy: moveCardBy,
    addColumn: addColumn, renameColumn: renameColumn, moveColumn: moveColumn, deleteColumn: deleteColumn,
    addChecklistItem: addChecklistItem, updateChecklistItem: updateChecklistItem, deleteChecklistItem: deleteChecklistItem,
    addInnerBoard: addInnerBoard, removeInnerBoard: removeInnerBoard
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = Model;
  }
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // ---------------------------------------------------------------- Part 2: the page

  var M = Model;
  var ROOT_NAME = 'My board';

  var $ = function (id) { return document.getElementById(id); };

  // Build an element. Text goes in with textContent only.
  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'className') node.className = v;
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
        else node.setAttribute(k, v === true ? '' : String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatDate(iso) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    try {
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return iso;
    }
  }

  function storageOrNull() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  var state = {
    doc: null,
    path: [],
    canSave: true,        // false while an unreadable board waits for the user's choice
    addingIn: null,       // column id with an open "Add a card" field
    focusAdd: false,      // move focus to that field after the next render
    unreadableRaw: null
  };

  var els = {};

  function current() { return M.resolvePath(state.doc.root, state.path); }

  function announce(text) {
    var live = els.live;
    live.textContent = '';
    window.setTimeout(function () { live.textContent = text; }, 30);
  }

  function showAlert(message, actions) {
    var box = els.alert;
    box.replaceChildren(h('p', { text: message }));
    if (actions && actions.length) {
      var row = h('p', { className: 'kb-row' });
      actions.forEach(function (a) {
        var b = h('button', { type: 'button', className: 'kb-btn' + (a.primary ? ' kb-primary' : ''), text: a.label });
        b.addEventListener('click', a.run);
        row.appendChild(b);
      });
      box.appendChild(row);
    }
    box.hidden = false;
  }

  function hideAlert() { els.alert.hidden = true; els.alert.replaceChildren(); }

  function save() {
    if (!state.canSave) return;
    var r = M.saveToStorage(storageOrNull(), state.doc);
    if (r.ok) {
      if (els.alert.dataset.kind === 'save') { hideAlert(); delete els.alert.dataset.kind; }
      return;
    }
    els.alert.dataset.kind = 'save';
    if (r.reason === 'quota') {
      showAlert('Your browser has no more room for this board, so the last change was not saved. Download a backup now, then delete some cards or notes.', [
        { label: 'Download a backup', run: exportBackup }
      ]);
    } else {
      showAlert('This browser does not let the page save your board. Your changes are lost when you close the page. Download a backup to keep them.', [
        { label: 'Download a backup', run: exportBackup }
      ]);
    }
  }

  function commit() { save(); render(); }

  // ---------------------------------------------------------------- rendering

  function boardTitle(res) {
    return res.trail.length ? (res.trail[res.trail.length - 1].card.title || 'Untitled card') : ROOT_NAME;
  }

  function renderPath(res) {
    var nav = els.path;
    nav.replaceChildren();
    if (!res.trail.length) { nav.hidden = true; return; }
    nav.hidden = false;
    var ol = h('ol');
    var names = [ROOT_NAME].concat(res.trail.map(function (t) { return t.card.title || 'Untitled card'; }));
    names.forEach(function (name, i) {
      var li = h('li');
      if (i < names.length - 1) {
        var b = h('button', { type: 'button', className: 'kb-link', text: name });
        b.addEventListener('click', function () { openPath(state.path.slice(0, i)); });
        li.appendChild(b);
      } else {
        li.appendChild(h('span', { 'aria-current': 'page', text: name }));
      }
      ol.appendChild(li);
    });
    nav.appendChild(ol);
  }

  function dueInfo(card, inLastColumn) {
    if (!card.due) return null;
    var today = localToday();
    var label = formatDate(card.due);
    var cls = 'kb-due';
    var prefix = 'Due ';
    if (!inLastColumn) {
      if (card.due < today) { cls += ' kb-overdue'; prefix = 'Overdue: '; }
      else if (card.due <= M.addDays(today, 1)) { cls += ' kb-soon'; prefix = card.due === today ? 'Due today: ' : 'Due tomorrow: '; }
    }
    return { cls: cls, text: prefix + label };
  }

  function renderCard(card, inLastColumn) {
    var meta = h('span', { className: 'kb-meta' });
    var due = dueInfo(card, inLastColumn);
    if (due) meta.appendChild(h('span', { className: due.cls, text: due.text }));
    if (card.checklist.length) {
      var cp = M.checklistProgress(card);
      meta.appendChild(h('span', { className: 'kb-pill' }, [
        h('span', { 'aria-hidden': 'true', text: '☑ ' + cp.done + '/' + cp.total }),
        h('span', { className: 'vh', text: 'Checklist: ' + cp.done + ' of ' + cp.total + ' done' })
      ]));
    }
    if (card.board) {
      var bp = M.boardProgress(card.board);
      meta.appendChild(h('span', { className: 'kb-pill kb-pill-board', text: 'Board: ' + bp.done + ' of ' + bp.total + ' done' }));
    }
    if (card.notes) {
      meta.appendChild(h('span', { className: 'kb-pill kb-pill-notes', title: 'Has notes' }, [
        h('span', { 'aria-hidden': 'true', text: '≡' }),
        h('span', { className: 'vh', text: 'Has notes' })
      ]));
    }
    var btn = h('button', {
      type: 'button', className: 'kb-card-btn', 'aria-describedby': 'kb-move-help',
      dataset: { cardId: card.id }
    }, [
      h('span', { className: 'kb-card-title', text: card.title || 'Untitled card' }),
      meta.childNodes.length ? meta : null
    ]);

    // Shown in print only: notes and checklist boxes to tick.
    var printBits = h('div', { className: 'kb-print-only' });
    if (card.notes) printBits.appendChild(h('p', { className: 'kb-print-notes', text: card.notes }));
    if (card.checklist.length) {
      var ul = h('ul', { className: 'kb-print-list' });
      card.checklist.forEach(function (it) {
        ul.appendChild(h('li', { className: it.done ? 'kb-ticked' : null }, [
          h('span', { className: 'kb-box', 'aria-hidden': 'true', text: it.done ? '✓' : '' }),
          h('span', { text: it.text })
        ]));
      });
      printBits.appendChild(ul);
    }

    return h('li', { className: 'kb-card', dataset: { cardId: card.id } }, [
      btn,
      h('span', { className: 'kb-grip', 'aria-hidden': 'true', title: 'Drag to move' }),
      printBits.childNodes.length ? printBits : null
    ]);
  }

  function renderColumn(col, index, count) {
    var headId = 'kbh-' + col.id;
    var last = index === count - 1;
    var list = h('ol', { className: 'kb-cards', dataset: { colId: col.id }, 'aria-labelledby': headId });
    col.cards.forEach(function (card) { list.appendChild(renderCard(card, last)); });

    var optBtn = h('button', {
      type: 'button', className: 'kb-icon-btn', 'aria-label': 'Column options: ' + (col.title || 'Untitled column'),
      dataset: { colMenu: col.id }
    }, [h('span', { 'aria-hidden': 'true', text: '⋯' })]);

    var add;
    if (state.addingIn === col.id) {
      var inputId = 'kbn-' + col.id;
      var input = h('input', { type: 'text', id: inputId, className: 'kb-input', maxlength: M.LIMITS.title, autocomplete: 'off', placeholder: 'Card title' });
      var addBtn = h('button', { type: 'button', className: 'kb-btn kb-primary', text: 'Add' });
      var cancelBtn = h('button', { type: 'button', className: 'kb-btn', text: 'Cancel' });
      var submit = function () {
        var res = current();
        var card = M.addCard(res.board, col.id, input.value);
        if (!card) { input.focus(); return; }
        save();
        state.focusAdd = true;
        render();
        announce('Added ' + card.title + ' to the ' + col.title + ' column.');
      };
      addBtn.addEventListener('click', submit);
      cancelBtn.addEventListener('click', function () { state.addingIn = null; render(); focusAddButton(col.id); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); }
        else if (e.key === 'Escape') { e.preventDefault(); state.addingIn = null; render(); focusAddButton(col.id); }
      });
      add = h('div', { className: 'kb-add-form' }, [
        h('label', { className: 'vh', for: inputId, text: 'New card in the ' + col.title + ' column' }),
        input,
        h('div', { className: 'kb-row' }, [addBtn, cancelBtn])
      ]);
    } else {
      add = h('button', { type: 'button', className: 'kb-add-btn', dataset: { addIn: col.id } }, [
        h('span', { 'aria-hidden': 'true', text: '+ ' }), 'Add a card',
        h('span', { className: 'vh', text: ' to the ' + col.title + ' column' })
      ]);
    }

    return h('section', { className: 'kb-col' + (last ? ' kb-col-last' : ''), dataset: { colId: col.id }, 'aria-labelledby': headId }, [
      h('div', { className: 'kb-col-head' }, [
        h('h3', { id: headId, className: 'kb-col-title', text: col.title || 'Untitled column' }),
        h('span', { className: 'kb-count' }, [
          h('span', { 'aria-hidden': 'true', text: String(col.cards.length) }),
          h('span', { className: 'vh', text: col.cards.length === 1 ? '1 card' : col.cards.length + ' cards' })
        ]),
        optBtn
      ]),
      list,
      add
    ]);
  }

  function render() {
    var res = current();
    state.path = res.path;
    renderPath(res);
    els.title.textContent = boardTitle(res);
    if (res.trail.length) {
      var p = M.boardProgress(res.board);
      var parentName = res.trail.length > 1 ? (res.trail[res.trail.length - 2].card.title || 'Untitled card') : ROOT_NAME;
      els.sub.textContent = 'This board is inside the card ' + boardTitle(res) + ' on ' + parentName + '. ' + p.done + ' of ' + p.total + ' done.';
      els.sub.hidden = false;
      els.up.hidden = false;
      els.up.textContent = 'Back to ' + parentName;
    } else {
      els.sub.hidden = true;
      els.up.hidden = true;
    }
    var frag = document.createDocumentFragment();
    res.board.columns.forEach(function (col, i) { frag.appendChild(renderColumn(col, i, res.board.columns.length)); });
    els.cols.replaceChildren(frag);
    els.addCol.disabled = res.board.columns.length >= M.LIMITS.columns;
    if (state.addingIn) {
      var input = document.getElementById('kbn-' + state.addingIn);
      if (!input) state.addingIn = null;
      else if (state.focusAdd) input.focus();
    }
    state.focusAdd = false;
  }

  function focusCard(cardId) {
    var btn = els.cols.querySelector('.kb-card-btn[data-card-id="' + cssEscape(cardId) + '"]');
    if (btn) btn.focus();
  }

  function focusAddButton(colId) {
    var b = els.cols.querySelector('[data-add-in="' + cssEscape(colId) + '"]');
    if (b) b.focus();
  }

  function cssEscape(s) {
    return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/[^A-Za-z0-9_-]/g, '');
  }

  function openPath(path) {
    state.path = path;
    state.addingIn = null;
    render();
    els.title.focus();
  }

  // ---------------------------------------------------------------- dialogs

  var lastFocus = null;

  function openDialog(dlg) {
    lastFocus = document.activeElement;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function closeDialog(dlg) {
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }

  function restoreFocus(fallbackCardId) {
    if (fallbackCardId && els.cols.querySelector('.kb-card-btn[data-card-id="' + cssEscape(fallbackCardId) + '"]')) {
      focusCard(fallbackCardId);
    } else if (lastFocus && document.body.contains(lastFocus)) {
      lastFocus.focus();
    } else {
      els.title.focus();
    }
  }

  // Confirm in the page. Resolves true or false.
  function confirmAction(opts) {
    return new Promise(function (resolve) {
      var dlg = els.confirm;
      $('kb-confirm-title').textContent = opts.title;
      $('kb-confirm-body').textContent = opts.body || '';
      var ok = $('kb-confirm-ok');
      var cancel = $('kb-confirm-cancel');
      ok.textContent = opts.confirm || 'Delete';
      var prev = document.activeElement;
      var done = function (value) {
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        dlg.removeEventListener('close', onClose);
        if (dlg.open) closeDialog(dlg);
        if (prev && document.body.contains(prev)) prev.focus();
        resolve(value);
      };
      var onOk = function () { done(true); };
      var onCancel = function () { done(false); };
      var onClose = function () { done(false); };
      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      dlg.addEventListener('close', onClose);
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
      cancel.focus();
    });
  }

  // ---- card dialog

  var cardDlg = { id: null };

  function editingCard() {
    var res = current();
    var hit = cardDlg.id ? M.findCard(res.board, cardDlg.id) : null;
    return hit ? { res: res, hit: hit } : null;
  }

  function openCard(cardId) {
    if (state.addingIn) { state.addingIn = null; render(); }
    cardDlg.id = cardId;
    var e = editingCard();
    if (!e) return;
    var card = e.hit.card;
    $('kb-cd-title').value = card.title;
    $('kb-cd-due').value = card.due;
    $('kb-cd-notes').value = card.notes;
    $('kb-cd-new').value = '';
    fillCardDialog();
    openDialog(els.cardDlg);
    $('kb-cd-title').focus();
  }

  function fillCardDialog() {
    var e = editingCard();
    if (!e) return;
    var card = e.hit.card;
    var board = e.res.board;
    $('kb-cd-heading').textContent = 'Card in the ' + (e.hit.column.title || 'Untitled') + ' column';
    $('kb-cd-due-clear').hidden = !card.due;

    // checklist
    var list = $('kb-cd-items');
    list.replaceChildren();
    card.checklist.forEach(function (it, i) {
      var cbId = 'kb-it-' + it.id;
      var cb = h('input', { type: 'checkbox', id: cbId, 'aria-label': 'Done: ' + (it.text || 'item ' + (i + 1)) });
      cb.checked = it.done;
      cb.addEventListener('change', function () {
        var c = editingCard(); if (!c) return;
        M.updateChecklistItem(c.hit.card, it.id, { done: cb.checked });
        cb.parentNode.classList.toggle('kb-ticked', cb.checked);
        var p2 = M.checklistProgress(c.hit.card);
        $('kb-cd-items-count').textContent = p2.done + ' of ' + p2.total + ' done';
        commit();
      });
      var txt = h('input', { type: 'text', className: 'kb-input', maxlength: M.LIMITS.item, 'aria-label': 'Checklist item ' + (i + 1) });
      txt.value = it.text;
      txt.addEventListener('input', function () {
        var c = editingCard(); if (!c) return;
        M.updateChecklistItem(c.hit.card, it.id, { text: txt.value });
        save(); render();
      });
      var del = h('button', { type: 'button', className: 'kb-icon-btn', 'aria-label': 'Remove the item ' + (it.text || (i + 1)) }, [
        h('span', { 'aria-hidden': 'true', text: '×' })
      ]);
      del.addEventListener('click', function () {
        var c = editingCard(); if (!c) return;
        M.deleteChecklistItem(c.hit.card, it.id);
        commit();
        fillCardDialog();
        $('kb-cd-new').focus();
      });
      list.appendChild(h('li', { className: it.done ? 'kb-ticked' : null }, [cb, txt, del]));
    });
    var cp = M.checklistProgress(card);
    $('kb-cd-items-count').textContent = cp.total ? cp.done + ' of ' + cp.total + ' done' : 'No items yet';

    // board inside the card
    var subStatus = $('kb-cd-sub-status');
    var subOpen = $('kb-cd-sub');
    var subRemove = $('kb-cd-sub-remove');
    if (card.board) {
      var bp = M.boardProgress(card.board);
      subStatus.textContent = 'This card has its own board: ' + bp.done + ' of ' + bp.total + ' done.';
      subOpen.textContent = 'Open the board inside this card';
      subRemove.hidden = false;
    } else {
      subStatus.textContent = 'Use a board inside a card when the card is a big project with its own steps.';
      subOpen.textContent = 'Add a board inside this card';
      subRemove.hidden = true;
    }

    // move buttons
    var move = $('kb-cd-move');
    move.replaceChildren();
    board.columns.forEach(function (col) {
      if (col.id === e.hit.column.id) return;
      var b = h('button', { type: 'button', className: 'kb-btn', text: 'Move to the ' + (col.title || 'untitled') + ' column' });
      b.addEventListener('click', function () {
        var c = editingCard(); if (!c) return;
        var r = M.moveCard(c.res.board, card.id, col.id, col.cards.length);
        commit();
        fillCardDialog();
        announce('Moved ' + card.title + ' to the ' + r.to.title + ' column.');
      });
      move.appendChild(b);
    });
    var up = h('button', { type: 'button', className: 'kb-btn', text: 'Move up' });
    var down = h('button', { type: 'button', className: 'kb-btn', text: 'Move down' });
    up.disabled = e.hit.index === 0;
    down.disabled = e.hit.index === e.hit.column.cards.length - 1;
    up.addEventListener('click', function () { keyboardMove(card.id, 0, -1, true); fillCardDialog(); });
    down.addEventListener('click', function () { keyboardMove(card.id, 0, 1, true); fillCardDialog(); });
    move.appendChild(up);
    move.appendChild(down);
  }

  function closeCardDialog() {
    var e = editingCard();
    if (e && !e.hit.card.title.trim()) {
      M.updateCard(e.hit.card, { title: 'Untitled card' });
      commit();
    }
    var id = cardDlg.id;
    if (els.cardDlg.open) closeDialog(els.cardDlg);
    cardDlg.id = null;
    restoreFocus(id);
  }

  function wireCardDialog() {
    $('kb-cd-title').addEventListener('input', function () {
      var e = editingCard(); if (!e) return;
      M.updateCard(e.hit.card, { title: this.value });
      save(); render();
    });
    $('kb-cd-title').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); closeCardDialog(); }
    });
    $('kb-cd-notes').addEventListener('input', function () {
      var e = editingCard(); if (!e) return;
      M.updateCard(e.hit.card, { notes: this.value });
      save(); render();
    });
    $('kb-cd-due').addEventListener('change', function () {
      var e = editingCard(); if (!e) return;
      M.updateCard(e.hit.card, { due: this.value });
      commit();
      $('kb-cd-due-clear').hidden = !e.hit.card.due;
    });
    $('kb-cd-due-clear').addEventListener('click', function () {
      var e = editingCard(); if (!e) return;
      M.updateCard(e.hit.card, { due: '' });
      $('kb-cd-due').value = '';
      commit();
      this.hidden = true;
      $('kb-cd-due').focus();
    });
    var addItem = function () {
      var e = editingCard(); if (!e) return;
      var input = $('kb-cd-new');
      if (M.addChecklistItem(e.hit.card, input.value)) {
        input.value = '';
        commit();
        fillCardDialog();
      }
      input.focus();
    };
    $('kb-cd-add-item').addEventListener('click', addItem);
    $('kb-cd-new').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); addItem(); }
    });
    $('kb-cd-sub').addEventListener('click', function () {
      var e = editingCard(); if (!e) return;
      var card = e.hit.card;
      var created = !card.board;
      M.addInnerBoard(card);
      if (created) save();
      if (els.cardDlg.open) closeDialog(els.cardDlg);
      cardDlg.id = null;
      openPath(state.path.concat([card.id]));
      announce(created ? 'Added a board inside ' + card.title + '. It has the To Do, Doing and Done columns.' : 'Opened the board inside ' + card.title + '.');
    });
    $('kb-cd-sub-remove').addEventListener('click', function () {
      var e = editingCard(); if (!e) return;
      var card = e.hit.card;
      var n = M.countAllCards(card.board);
      var go = function () {
        var c = editingCard(); if (!c) return;
        M.removeInnerBoard(c.hit.card);
        commit();
        fillCardDialog();
        announce('Removed the board inside ' + card.title + '.');
      };
      if (n === 0) { go(); return; }
      confirmAction({
        title: 'Remove the board inside this card?',
        body: 'The board has ' + (n === 1 ? '1 card' : n + ' cards') + '. They will be deleted too. You cannot undo this.',
        confirm: 'Remove the board'
      }).then(function (yes) { if (yes) go(); });
    });
    $('kb-cd-delete').addEventListener('click', function () {
      var e = editingCard(); if (!e) return;
      var card = e.hit.card;
      var inner = card.board ? M.countAllCards(card.board) : 0;
      confirmAction({
        title: 'Delete the card ' + (card.title || 'Untitled card') + '?',
        body: inner ? 'This card holds a board with ' + (inner === 1 ? '1 card' : inner + ' cards') + '. They will be deleted too. You cannot undo this.' : 'You cannot undo this.',
        confirm: 'Delete the card'
      }).then(function (yes) {
        if (!yes) return;
        var c = editingCard(); if (!c) return;
        var colId = c.hit.column.id;
        M.deleteCard(c.res.board, card.id);
        if (els.cardDlg.open) closeDialog(els.cardDlg);
        cardDlg.id = null;
        commit();
        announce('Deleted ' + (card.title || 'the card') + '.');
        focusAddButton(colId);
      });
    });
    $('kb-cd-done').addEventListener('click', closeCardDialog);
    $('kb-cd-close').addEventListener('click', closeCardDialog);
    els.cardDlg.addEventListener('cancel', function (ev) { ev.preventDefault(); closeCardDialog(); });
  }

  // ---- column dialog

  var colDlg = { id: null };

  function editingColumn() {
    var res = current();
    var hit = colDlg.id ? M.findColumn(res.board, colDlg.id) : null;
    return hit ? { res: res, hit: hit } : null;
  }

  function openColumn(colId) {
    if (state.addingIn) { state.addingIn = null; render(); }
    colDlg.id = colId;
    var e = editingColumn(); if (!e) return;
    $('kb-col-name').value = e.hit.column.title;
    fillColumnDialog();
    openDialog(els.colDlg);
    $('kb-col-name').focus();
    $('kb-col-name').select();
  }

  function fillColumnDialog() {
    var e = editingColumn(); if (!e) return;
    var n = e.res.board.columns.length;
    $('kb-col-left').disabled = e.hit.index === 0;
    $('kb-col-right').disabled = e.hit.index === n - 1;
    $('kb-col-delete').disabled = n <= 1;
    $('kb-col-note').textContent = n <= 1
      ? 'A board needs at least one column, so you cannot delete this one.'
      : (e.hit.index === n - 1 ? 'This is the last column. Cards in the last column count as done.' : '');
  }

  function closeColumnDialog() {
    var e = editingColumn();
    if (e && !e.hit.column.title.trim()) { M.renameColumn(e.res.board, e.hit.column.id, 'Untitled column'); commit(); }
    if (els.colDlg.open) closeDialog(els.colDlg);
    colDlg.id = null;
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
    else if (e) { var b = els.cols.querySelector('[data-col-menu="' + cssEscape(e.hit.column.id) + '"]'); if (b) b.focus(); else els.title.focus(); }
  }

  function wireColumnDialog() {
    $('kb-col-name').addEventListener('input', function () {
      var e = editingColumn(); if (!e) return;
      M.renameColumn(e.res.board, e.hit.column.id, this.value);
      save(); render();
    });
    $('kb-col-name').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); closeColumnDialog(); }
    });
    var shift = function (d) {
      var e = editingColumn(); if (!e) return;
      M.moveColumn(e.res.board, e.hit.column.id, e.hit.index + d);
      commit();
      fillColumnDialog();
      var again = editingColumn();
      announce('Moved the ' + e.hit.column.title + ' column to position ' + (again.hit.index + 1) + ' of ' + again.res.board.columns.length + '.');
    };
    $('kb-col-left').addEventListener('click', function () { shift(-1); });
    $('kb-col-right').addEventListener('click', function () { shift(1); });
    $('kb-col-delete').addEventListener('click', function () {
      var e = editingColumn(); if (!e) return;
      var col = e.hit.column;
      var n = 0;
      col.cards.forEach(function (c) { n += 1 + (c.board ? M.countAllCards(c.board) : 0); });
      var go = function () {
        var c = editingColumn(); if (!c) return;
        M.deleteColumn(c.res.board, col.id);
        if (els.colDlg.open) closeDialog(els.colDlg);
        colDlg.id = null;
        commit();
        announce('Deleted the ' + (col.title || 'untitled') + ' column.');
        els.title.focus();
      };
      confirmAction({
        title: 'Delete the ' + (col.title || 'untitled') + ' column?',
        body: n ? 'The column holds ' + (n === 1 ? '1 card' : n + ' cards') + ', counting the cards on boards inside them. They will be deleted too. You cannot undo this.' : 'The column is empty.',
        confirm: 'Delete the column'
      }).then(function (yes) { if (yes) go(); });
    });
    $('kb-col-done').addEventListener('click', closeColumnDialog);
    $('kb-col-close').addEventListener('click', closeColumnDialog);
    els.colDlg.addEventListener('cancel', function (ev) { ev.preventDefault(); closeColumnDialog(); });
  }

  // ---------------------------------------------------------------- keyboard moves

  function keyboardMove(cardId, dx, dy, keepFocus) {
    var res = current();
    var r = M.moveCardBy(res.board, cardId, dx, dy);
    if (!r) {
      announce(dx < 0 ? 'The card is already in the first column.' : dx > 0 ? 'The card is already in the last column.' : dy < 0 ? 'The card is already at the top.' : 'The card is already at the bottom.');
      return;
    }
    commit();
    if (!keepFocus) focusCard(cardId);
    announce('Moved ' + r.card.title + ' to the ' + r.to.title + ' column, position ' + (r.index + 1) + ' of ' + r.count + '.');
  }

  // ---------------------------------------------------------------- drag and drop (pointer events)

  var drag = null;
  var suppressClick = false;

  function onPointerDown(e) {
    if (e.button !== 0 || drag) return;
    var li = e.target.closest('.kb-card');
    if (!li || !els.cols.contains(li)) return;
    var onGrip = !!e.target.closest('.kb-grip');
    // With touch, only the handle drags, so the page can still scroll.
    if (e.pointerType !== 'mouse' && !onGrip) return;
    drag = {
      li: li, id: li.dataset.cardId, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      active: false, ghost: null, dx: 0, dy: 0, raf: 0
    };
    if (onGrip) e.preventDefault();
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('keydown', onDragKey, true);
  }

  function startDrag() {
    var li = drag.li;
    var rect = li.getBoundingClientRect();
    drag.dx = drag.startX - rect.left;
    drag.dy = drag.startY - rect.top;
    var ghost = li.cloneNode(true);
    ghost.classList.add('kb-ghost');
    ghost.removeAttribute('data-card-id');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.width = rect.width + 'px';
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    drag.active = true;
    li.classList.add('kb-placeholder');
    document.documentElement.classList.add('kb-dragging');
    moveGhost();
    drag.raf = window.requestAnimationFrame(autoScroll);
  }

  function moveGhost() {
    drag.ghost.style.transform = 'translate(' + (drag.x - drag.dx) + 'px,' + (drag.y - drag.dy) + 'px) rotate(1.5deg)';
  }

  function placeAt(x, y) {
    var target = document.elementFromPoint(x, y);
    if (!target) return;
    var col = target.closest('.kb-col');
    if (!col || !els.cols.contains(col)) return;
    var list = col.querySelector('.kb-cards');
    var cards = Array.prototype.filter.call(list.children, function (c) { return c !== drag.li && c.classList.contains('kb-card'); });
    var before = null;
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) { before = cards[i]; break; }
    }
    if (before) {
      if (drag.li.nextSibling !== before || drag.li.parentNode !== list) list.insertBefore(drag.li, before);
    } else if (list.lastElementChild !== drag.li) {
      list.appendChild(drag.li);
    }
  }

  function autoScroll() {
    if (!drag || !drag.active) return;
    var edge = 48;
    var sc = els.cols;
    var r = sc.getBoundingClientRect();
    var moved = false;
    if (drag.x < r.left + edge && sc.scrollLeft > 0) { sc.scrollLeft -= 12; moved = true; }
    else if (drag.x > r.right - edge && sc.scrollLeft < sc.scrollWidth - sc.clientWidth) { sc.scrollLeft += 12; moved = true; }
    if (drag.y < edge) { window.scrollBy(0, -12); moved = true; }
    else if (drag.y > window.innerHeight - edge) { window.scrollBy(0, 12); moved = true; }
    if (moved) placeAt(drag.x, drag.y);
    drag.raf = window.requestAnimationFrame(autoScroll);
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.active) {
      if (Math.abs(drag.x - drag.startX) + Math.abs(drag.y - drag.startY) < 6) return;
      startDrag();
    }
    e.preventDefault();
    moveGhost();
    placeAt(drag.x, drag.y);
  }

  function endDrag() {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    document.removeEventListener('keydown', onDragKey, true);
    if (drag) {
      if (drag.raf) window.cancelAnimationFrame(drag.raf);
      if (drag.ghost) drag.ghost.remove();
    }
    document.documentElement.classList.remove('kb-dragging');
    var d = drag;
    drag = null;
    return d;
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var d = endDrag();
    if (!d.active) return;
    suppressClick = true;
    window.setTimeout(function () { suppressClick = false; }, 0);
    var list = d.li.parentNode;
    var colId = list && list.dataset ? list.dataset.colId : null;
    var index = 0;
    for (var n = d.li.previousElementSibling; n; n = n.previousElementSibling) if (n.classList.contains('kb-card')) index++;
    var res = current();
    var r = colId ? M.moveCard(res.board, d.id, colId, index) : null;
    commit();
    focusCard(d.id);
    if (r) announce('Moved ' + r.card.title + ' to the ' + r.to.title + ' column, position ' + (r.index + 1) + ' of ' + r.count + '.');
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var d = endDrag();
    if (d.active) render();
  }

  function onDragKey(e) {
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      e.stopPropagation();
      var d = endDrag();
      if (d.active) { render(); announce('Move cancelled.'); }
    }
  }

  // ---------------------------------------------------------------- backup, restore, clear, print

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename, className: 'vh' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  function exportBackup() {
    download('getkankan-kanban-board-' + localToday() + '.json', M.serialize(state.doc, true));
    announce('Downloaded a backup of the whole board, with the boards inside cards.');
  }

  function restoreFile(file) {
    if (!file) return;
    if (file.size > M.LIMITS.fileBytes) {
      showAlert('This file is too big. A backup can be up to 2 MB.', [{ label: 'Close', run: hideAlert }]);
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var r = M.readDoc(String(reader.result), M.LIMITS.fileBytes);
      if (!r.ok) {
        showAlert('The board was not restored. ' + r.error, [{ label: 'Close', run: hideAlert }]);
        return;
      }
      var n = M.countAllCards(r.doc.root);
      confirmAction({
        title: 'Replace your board with the backup?',
        body: 'The backup has ' + (n === 1 ? '1 card' : n + ' cards') + '. Your board now will be replaced. Download a backup of it first if you want to keep it.',
        confirm: 'Replace my board'
      }).then(function (yes) {
        if (!yes) return;
        state.doc = r.doc;
        state.path = [];
        state.canSave = true;
        hideAlert();
        commit();
        announce('Restored the board from the backup.');
        els.title.focus();
      });
    };
    reader.onerror = function () {
      showAlert('The file could not be read. Try again, or choose another file.', [{ label: 'Close', run: hideAlert }]);
    };
    reader.readAsText(file);
  }

  function clearBoard() {
    confirmAction({
      title: 'Clear the board?',
      body: 'This deletes every card and column, and the boards inside cards. You get an empty board with the To Do, Doing and Done columns. You cannot undo this. Download a backup first if you want to keep your cards.',
      confirm: 'Clear the board'
    }).then(function (yes) {
      if (!yes) return;
      state.doc = M.emptyDoc();
      state.path = [];
      state.addingIn = null;
      commit();
      announce('The board is now empty.');
      els.title.focus();
    });
  }

  // Printing the page prints the board. "Print an empty board" adds a class for one print only.
  function printBoard(empty) {
    var root = document.documentElement;
    if (!empty) { window.print(); return; }
    root.classList.add('kb-print-empty');
    var cleanup = function () {
      root.classList.remove('kb-print-empty');
      window.removeEventListener('afterprint', cleanup);
      document.removeEventListener('pointerdown', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback if a browser never sends afterprint: the next click on the page ends it.
    window.setTimeout(function () { document.addEventListener('pointerdown', cleanup); }, 0);
  }

  // ---------------------------------------------------------------- start

  function start() {
    els = {
      app: $('kb-app'), cols: $('kb-columns'), title: $('kb-board-title'), path: $('kb-path'),
      sub: $('kb-sub'), up: $('kb-up'), live: $('kb-live'), alert: $('kb-alert'),
      addCol: $('kb-add-col'), cardDlg: $('kb-card-dialog'), colDlg: $('kb-col-dialog'), confirm: $('kb-confirm')
    };
    if (!els.app || !els.cols) return;

    var loaded = M.loadFromStorage(storageOrNull());
    if (loaded.status === 'ok') {
      state.doc = loaded.doc;
    } else if (loaded.status === 'empty') {
      state.doc = M.exampleDoc(localToday());
      save();
    } else if (loaded.status === 'unavailable') {
      state.doc = M.exampleDoc(localToday());
      showAlert('This browser does not let the page save your board, for example because site data is blocked. You can use the board, but your changes are lost when you close the page. Download a backup to keep them.');
    } else {
      // unreadable or newer: do not overwrite the stored data until the user chooses.
      state.canSave = false;
      state.unreadableRaw = loaded.raw;
      state.doc = M.emptyDoc();
      var msg = loaded.status === 'newer'
        ? loaded.error + ' Until you choose, changes on this page are not saved.'
        : 'Your saved board could not be read, so nothing was changed. A copy of the data is kept in this browser. You can download it, or start a new board. Until you choose, changes on this page are not saved.';
      showAlert(msg, [
        { label: 'Download the saved data', run: function () { download('getkankan-kanban-board-unreadable-' + localToday() + '.json', state.unreadableRaw || ''); } },
        { label: 'Start a new board', primary: true, run: function () {
          state.canSave = true;
          state.doc = M.emptyDoc();
          state.path = [];
          hideAlert();
          commit();
          announce('Started a new board.');
          els.title.focus();
        } }
      ]);
    }

    els.app.classList.add('kb-ready');
    els.title.setAttribute('tabindex', '-1');

    // Clicks on the board (one listener for all cards and columns).
    els.cols.addEventListener('click', function (e) {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
      var cardBtn = e.target.closest('.kb-card-btn');
      if (cardBtn) { openCard(cardBtn.dataset.cardId); return; }
      var colBtn = e.target.closest('[data-col-menu]');
      if (colBtn) { openColumn(colBtn.dataset.colMenu); return; }
      var addBtn = e.target.closest('[data-add-in]');
      if (addBtn) { state.addingIn = addBtn.dataset.addIn; state.focusAdd = true; render(); }
    }, true);
    els.cols.addEventListener('keydown', function (e) {
      var cardBtn = e.target.closest && e.target.closest('.kb-card-btn');
      if (!cardBtn || !e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
      var map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      var d = map[e.key];
      if (!d) return;
      e.preventDefault();
      keyboardMove(cardBtn.dataset.cardId, d[0], d[1], false);
    });
    els.cols.addEventListener('pointerdown', onPointerDown);

    els.addCol.addEventListener('click', function () {
      var col = M.addColumn(current().board, 'New column');
      if (!col) return;
      commit();
      announce('Added a column.');
      openColumn(col.id);
    });
    els.up.addEventListener('click', function () { openPath(state.path.slice(0, -1)); });
    $('kb-print').addEventListener('click', function () { printBoard(false); });
    $('kb-print-empty').addEventListener('click', function () { printBoard(true); });
    $('kb-export').addEventListener('click', exportBackup);
    $('kb-import').addEventListener('click', function () { $('kb-file').click(); });
    $('kb-file').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      restoreFile(f);
    });
    $('kb-clear').addEventListener('click', clearBoard);

    wireCardDialog();
    wireColumnDialog();
    render();

    // Another tab changed the board: load it, unless this tab is waiting on an unreadable board.
    window.addEventListener('storage', function (e) {
      if (e.key !== M.STORAGE_KEY || !state.canSave || e.newValue === null) return;
      var r = M.readDoc(e.newValue, M.LIMITS.storageChars);
      if (!r.ok) return;
      state.doc = r.doc;
      if (els.cardDlg.open) { closeDialog(els.cardDlg); cardDlg.id = null; }
      if (els.colDlg.open) { closeDialog(els.colDlg); colDlg.id = null; }
      render();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
