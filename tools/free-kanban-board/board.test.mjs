// Tests for the model in board.js. Run: node --test tools/free-kanban-board/board.test.mjs
// No dependencies. This file is not linked from the site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('./board.js');

const TODAY = '2026-12-19';

function fakeStorage(initial = {}, opts = {}) {
  const data = { ...initial };
  return {
    data,
    getItem(k) {
      if (opts.throwOnGet) throw Object.assign(new Error('blocked'), { name: 'SecurityError' });
      return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
    },
    setItem(k, v) {
      if (opts.quota) throw Object.assign(new Error('full'), { name: 'QuotaExceededError', code: 22 });
      data[k] = String(v);
    }
  };
}

function doc(root) { return { app: M.APP_ID, version: 1, root }; }
function board(cols) {
  return { columns: cols.map(([title, cards]) => ({ id: M.newId(), title, cards: cards || [] })) };
}
function card(title, extra = {}) {
  return { id: M.newId(), title, notes: '', due: '', checklist: [], board: null, ...extra };
}
function titles(col) { return col.cards.map((c) => c.title); }

test('example board: three columns, one card holds a board, counts are right', () => {
  const d = M.exampleDoc(TODAY);
  assert.deepEqual(d.root.columns.map((c) => c.title), ['To Do', 'Doing', 'Done']);
  const trip = M.findCard(d.root, d.root.columns[1].cards[0].id).card;
  assert.equal(trip.title, 'Plan the summer trip');
  assert.ok(trip.board);
  assert.deepEqual(M.boardProgress(trip.board), { done: 1, total: 4 });
  assert.equal(M.countAllCards(d.root), 5 + 4);
  // The example survives its own validator.
  assert.equal(M.readDoc(M.serialize(d)).ok, true);
});

test('round trip: serialize then read gives the same board', () => {
  const d = M.exampleDoc(TODAY);
  const r = M.readDoc(M.serialize(d, true));
  assert.equal(r.ok, true);
  assert.deepEqual(r.doc, d);
});

test('corrupt storage does not crash and keeps the bad data under the backup key', () => {
  const s = fakeStorage({ [M.STORAGE_KEY]: '{"app":"kankan-free-board","version":1,"root":' });
  const r = M.loadFromStorage(s);
  assert.equal(r.status, 'unreadable');
  assert.match(r.error, /not valid JSON/);
  assert.equal(s.data[M.BACKUP_KEY], '{"app":"kankan-free-board","version":1,"root":');
  // The original is still there until the user chooses.
  assert.equal(s.data[M.STORAGE_KEY], '{"app":"kankan-free-board","version":1,"root":');
});

test('storage: empty, ok, blocked and a newer version are told apart', () => {
  assert.equal(M.loadFromStorage(fakeStorage()).status, 'empty');
  const d = M.exampleDoc(TODAY);
  assert.equal(M.loadFromStorage(fakeStorage({ [M.STORAGE_KEY]: M.serialize(d) })).status, 'ok');
  assert.equal(M.loadFromStorage(fakeStorage({}, { throwOnGet: true })).status, 'unavailable');
  assert.equal(M.loadFromStorage(null).status, 'unavailable');
  const newer = fakeStorage({ [M.STORAGE_KEY]: JSON.stringify({ app: M.APP_ID, version: 2, root: {} }) });
  const r = M.loadFromStorage(newer);
  assert.equal(r.status, 'newer');
  assert.ok(newer.data[M.BACKUP_KEY]);
});

test('storage: a full browser storage gives a quota result, not an exception', () => {
  const r = M.saveToStorage(fakeStorage({}, { quota: true }), M.emptyDoc());
  assert.deepEqual(r, { ok: false, reason: 'quota' });
  assert.equal(M.isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(M.isQuotaError({ code: 1014 }), true);
  assert.equal(M.isQuotaError(new Error('other')), false);
  const ok = fakeStorage();
  assert.deepEqual(M.saveToStorage(ok, M.emptyDoc()), { ok: true });
  assert.ok(ok.data[M.STORAGE_KEY]);
});

test('hostile file: wrong types are rejected with a plain message', () => {
  const cases = [
    null, 42, 'text', [], {},
    { app: 'other', version: 1, root: board([['A']]) },
    { app: M.APP_ID, version: '1', root: board([['A']]) },
    { app: M.APP_ID, version: 1.5, root: board([['A']]) },
    { app: M.APP_ID, version: 1, root: { columns: 'nope' } },
    { app: M.APP_ID, version: 1, root: { columns: [] } },
    doc(board([[123]])),
    doc({ columns: [{ id: 'a', title: 'A', cards: [{ title: 5 }] }] }),
    doc({ columns: [{ id: 'a', title: 'A', cards: [card('x', { checklist: 'no' })] }] }),
    doc({ columns: [{ id: 'a', title: 'A', cards: [card('x', { checklist: [{ text: 'a', done: 'yes' }] })] }] }),
    doc({ columns: [{ id: 'a', title: 'A', cards: [card('x', { due: '2026-02-30' })] }] }),
    doc({ columns: [{ id: 'a', title: 'A', cards: [card('x', { board: 'board' })] }] }),
    doc({ columns: [{ id: 'a', title: 'A' }] })
  ];
  for (const c of cases) {
    const r = M.readDoc(JSON.stringify(c));
    assert.equal(r.ok, false, JSON.stringify(c));
    assert.equal(typeof r.error, 'string');
    assert.ok(r.error.length > 10 && !/undefined|TypeError/.test(r.error), r.error);
  }
});

test('hostile file: huge strings and huge files are rejected', () => {
  const longTitle = doc(board([['A', [card('x'.repeat(M.LIMITS.title + 1))]]]));
  assert.match(M.readDoc(JSON.stringify(longTitle)).error, /longer than 300/);
  const longNotes = doc(board([['A', [card('ok', { notes: 'n'.repeat(M.LIMITS.notes + 1) })]]]));
  assert.equal(M.readDoc(JSON.stringify(longNotes)).ok, false);
  const big = ' '.repeat(M.LIMITS.fileBytes + 1);
  assert.match(M.readDoc(big).error, /too big/);
  assert.equal(M.readDoc(undefined).ok, false);
});

test('hostile file: __proto__ and constructor keys do not pollute objects', () => {
  const text = '{"app":"kankan-free-board","version":1,"__proto__":{"polluted":true},' +
    '"root":{"__proto__":{"polluted":true},"columns":[{"id":"c1","title":"A","constructor":{"prototype":{"polluted":true}},' +
    '"cards":[{"id":"x1","title":"T","__proto__":{"title":"evil","board":{"columns":[]}}}]}]}}';
  const r = M.readDoc(text);
  assert.equal(r.ok, true);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  const c = r.doc.root.columns[0].cards[0];
  assert.equal(c.title, 'T');
  assert.equal(c.board, null);
  assert.equal(Object.getPrototypeOf(c), Object.prototype);
  assert.equal(Object.prototype.hasOwnProperty.call(r.doc.root, '__proto__'), false);
  // Only known keys survive.
  assert.deepEqual(Object.keys(c).sort(), ['board', 'checklist', 'due', 'id', 'notes', 'title']);
});

test('hostile file: HTML in titles is kept as plain text, not changed or run', () => {
  const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  const d = doc(board([['<b>Col</b>', [card(evil, { checklist: [{ id: 'i1', text: '<a href="javascript:x">y</a>', done: false }] })]]]));
  const r = M.readDoc(JSON.stringify(d));
  assert.equal(r.ok, true);
  assert.equal(r.doc.root.columns[0].title, '<b>Col</b>');
  assert.equal(r.doc.root.columns[0].cards[0].title, evil);
  assert.equal(r.doc.root.columns[0].cards[0].checklist[0].text, '<a href="javascript:x">y</a>');
});

test('hostile file: bad and duplicate ids are replaced with fresh unique ids', () => {
  const d = doc(board([['A', [card('one', { id: 'same' }), card('two', { id: 'same' }), card('three', { id: '<x>' })]]]));
  const r = M.readDoc(JSON.stringify(d));
  assert.equal(r.ok, true);
  const ids = r.doc.root.columns[0].cards.map((c) => c.id);
  assert.equal(ids[0], 'same');
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)));
});

test('deep nesting: 100 levels are fine, deeper files are rejected', () => {
  function nest(levels) {
    const root = board([['To Do'], ['Done']]);
    let b = root;
    for (let i = 0; i < levels; i++) {
      const c = card('Level ' + (i + 1));
      c.board = board([['To Do'], ['Done']]);
      b.columns[0].cards.push(c);
      b = c.board;
    }
    return doc(root);
  }
  const ok = M.readDoc(JSON.stringify(nest(M.LIMITS.depth)));
  assert.equal(ok.ok, true);
  assert.equal(M.maxDepth(ok.doc.root), M.LIMITS.depth);
  assert.equal(M.countAllCards(ok.doc.root), M.LIMITS.depth);
  const tooDeep = M.readDoc(JSON.stringify(nest(M.LIMITS.depth + 1)));
  assert.equal(tooDeep.ok, false);
  assert.match(tooDeep.error, /levels deep/);
  // A pathological JSON nesting does not throw.
  const r = M.readDoc('{"app":"kankan-free-board","version":1,"root":' + '['.repeat(100000) + ']'.repeat(100000) + '}');
  assert.equal(r.ok, false);
});

test('nested boards: resolvePath follows the path and stops at a broken link', () => {
  const d = M.exampleDoc(TODAY);
  const trip = d.root.columns[1].cards[0];
  const inner = trip.board.columns[1].cards[0]; // Choose the route
  M.addInnerBoard(inner);
  let res = M.resolvePath(d.root, [trip.id, inner.id]);
  assert.equal(res.board, inner.board);
  assert.equal(res.trail.length, 2);
  res = M.resolvePath(d.root, [trip.id, 'missing', inner.id]);
  assert.equal(res.board, trip.board);
  assert.deepEqual(res.path, [trip.id]);
  res = M.resolvePath(d.root, [d.root.columns[0].cards[0].id]); // card without a board
  assert.equal(res.board, d.root);
});

test('delete a card that holds a board removes the board and its cards', () => {
  const d = M.exampleDoc(TODAY);
  const before = M.countAllCards(d.root);
  const trip = d.root.columns[1].cards[0];
  const inside = M.countAllCards(trip.board);
  const removed = M.deleteCard(d.root, trip.id);
  assert.equal(removed.title, 'Plan the summer trip');
  assert.equal(M.countAllCards(d.root), before - 1 - inside);
  assert.equal(M.findCard(d.root, trip.id), null);
  assert.equal(M.resolvePath(d.root, [trip.id]).board, d.root);
  assert.equal(M.deleteCard(d.root, 'nope'), null);
});

test('move the last card out of a column leaves an empty column', () => {
  const b = board([['To Do', [card('Only')]], ['Doing'], ['Done']]);
  const id = b.columns[0].cards[0].id;
  const r = M.moveCard(b, id, b.columns[2].id, 0);
  assert.equal(r.to.title, 'Done');
  assert.deepEqual(titles(b.columns[0]), []);
  assert.deepEqual(titles(b.columns[2]), ['Only']);
  assert.deepEqual(M.boardProgress(b), { done: 1, total: 1 });
});

test('reorder within a column and clamp out-of-range positions', () => {
  const b = board([['To Do', [card('A'), card('B'), card('C')]], ['Done']]);
  const [a, , c] = b.columns[0].cards;
  M.moveCard(b, a.id, b.columns[0].id, 2);
  assert.deepEqual(titles(b.columns[0]), ['B', 'C', 'A']);
  M.moveCard(b, c.id, b.columns[0].id, -5);
  assert.deepEqual(titles(b.columns[0]), ['C', 'B', 'A']);
  M.moveCard(b, c.id, b.columns[1].id, 99);
  assert.deepEqual(titles(b.columns[1]), ['C']);
  assert.equal(M.moveCard(b, 'missing', b.columns[1].id, 0), null);
  assert.equal(M.moveCard(b, a.id, 'missing', 0), null);
});

test('keyboard moves: across columns to the end, up and down, and at the edges', () => {
  const b = board([['To Do', [card('A'), card('B')]], ['Doing', [card('X')]], ['Done']]);
  const a = b.columns[0].cards[0];
  let r = M.moveCardBy(b, a.id, 1, 0);
  assert.deepEqual(titles(b.columns[1]), ['X', 'A']);
  assert.equal(r.index, 1);
  r = M.moveCardBy(b, a.id, 0, -1);
  assert.deepEqual(titles(b.columns[1]), ['A', 'X']);
  assert.equal(M.moveCardBy(b, a.id, 0, -1), null); // already at the top
  const bb = b.columns[0].cards[0];
  assert.equal(M.moveCardBy(b, bb.id, -1, 0), null); // already in the first column
  M.moveCardBy(b, a.id, 1, 0);
  assert.equal(M.moveCardBy(b, a.id, 1, 0), null); // already in the last column
});

test('columns: add, rename, reorder, and a board keeps at least one column', () => {
  const b = M.makeBoard();
  const w = M.addColumn(b, '  Waiting ');
  assert.equal(w.title, 'Waiting');
  M.moveColumn(b, w.id, 2);
  assert.deepEqual(b.columns.map((c) => c.title), ['To Do', 'Doing', 'Waiting', 'Done']);
  M.renameColumn(b, w.id, 'On hold');
  assert.equal(b.columns[2].title, 'On hold');
  assert.equal(M.addColumn(M.makeBoard(), '').title, 'New column');
  while (b.columns.length > 1) assert.ok(M.deleteColumn(b, b.columns[0].id));
  assert.equal(M.deleteColumn(b, b.columns[0].id), null);
  assert.equal(b.columns.length, 1);
  const full = M.makeBoard([]);
  for (let i = 0; i < M.LIMITS.columns; i++) M.addColumn(full, 'C' + i);
  assert.equal(M.addColumn(full, 'one more'), null);
});

test('cards: add trims and ignores empty titles; update clips and checks dates', () => {
  const b = M.makeBoard();
  assert.equal(M.addCard(b, b.columns[0].id, '   '), null);
  assert.equal(M.addCard(b, 'missing', 'x'), null);
  const c = M.addCard(b, b.columns[0].id, '  Call the plumber ');
  assert.equal(c.title, 'Call the plumber');
  M.updateCard(c, { title: 'y'.repeat(1000), notes: 'n', due: '2027-01-05' });
  assert.equal(c.title.length, M.LIMITS.title);
  assert.equal(c.due, '2027-01-05');
  M.updateCard(c, { due: 'tomorrow' });
  assert.equal(c.due, '');
  // Whatever the page can store, the validator accepts.
  assert.equal(M.readDoc(M.serialize(M.makeDoc(b))).ok, true);
});

test('checklist: add, tick, edit, delete, and the count', () => {
  const c = M.makeCard('Pack');
  assert.equal(M.addChecklistItem(c, ' '), null);
  const a = M.addChecklistItem(c, 'Tent');
  M.addChecklistItem(c, 'Stove');
  M.updateChecklistItem(c, a.id, { done: true, text: 'Tent and poles' });
  assert.deepEqual(M.checklistProgress(c), { done: 1, total: 2 });
  assert.equal(c.checklist[0].text, 'Tent and poles');
  M.deleteChecklistItem(c, a.id);
  assert.deepEqual(M.checklistProgress(c), { done: 0, total: 1 });
  assert.equal(M.updateChecklistItem(c, 'missing', { done: true }), null);
});

test('board inside a card: progress counts the last column as done, even after reordering columns', () => {
  const c = M.makeCard('Move house');
  const inner = M.addInnerBoard(c);
  assert.equal(M.addInnerBoard(c), inner); // adding twice keeps the same board
  M.addCard(inner, inner.columns[0].id, 'Book the van');
  M.addCard(inner, inner.columns[2].id, 'Order boxes');
  assert.deepEqual(M.boardProgress(inner), { done: 1, total: 2 });
  M.moveColumn(inner, inner.columns[0].id, 2); // To Do is now last
  assert.deepEqual(M.boardProgress(inner), { done: 1, total: 2 });
  assert.deepEqual(M.boardProgress(M.makeBoard()), { done: 0, total: 0 });
  M.removeInnerBoard(c);
  assert.equal(c.board, null);
});

test('missing optional fields get defaults; unknown keys are dropped', () => {
  const text = JSON.stringify({ app: M.APP_ID, version: 1, extra: 1, root: { columns: [{ title: 'A', cards: [{ title: 'T', colour: 'red' }] }] } });
  const r = M.readDoc(text);
  assert.equal(r.ok, true);
  const c = r.doc.root.columns[0].cards[0];
  assert.deepEqual({ notes: c.notes, due: c.due, checklist: c.checklist, board: c.board }, { notes: '', due: '', checklist: [], board: null });
  assert.equal('colour' in c, false);
  assert.equal('extra' in r.doc, false);
  assert.ok(r.doc.root.columns[0].id);
});

test('dates: real calendar dates only, and adding days crosses months and years', () => {
  assert.equal(M.isValidDate('2028-02-29'), true);
  assert.equal(M.isValidDate('2027-02-29'), false);
  assert.equal(M.isValidDate('2027-13-01'), false);
  assert.equal(M.isValidDate('27-01-01'), false);
  assert.equal(M.addDays('2026-12-25', 10), '2027-01-04');
});
