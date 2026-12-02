/* Two devices write at once: the lock refuses the second one. Its copy and the
   other's must be joined before it goes up, not laid over it. node tests/conflict.js */
const { slice, suite, planClean } = require('./lib');
const t = suite('conflict');

const unionCode = planClean() + slice('  function mergeStores(local, remote, remoteWins)', '  function redrawAll()');
const pushCode = slice('  function cloudPush(force, tries)', '  // one write per burst');

const me = { id: 'me' };
let session = null;
let store = {
  exercises: [{ id: 'a' }], routines: [{ id: 'r', name: 'mine' }],
  workouts: [{ id: 'w1', date: '2026-01-02' }], gone: [], targets: {}, injuries: [], profile: {}
};
const cloud = { rev: 4, timer: null, dirty: true, pulled: true, dataSig: 'old', sessSig: '' };
// what the other device wrote meanwhile
const row = { rev: 5, data: { exercises: [{ id: 'a' }], routines: [], workouts: [{ id: 'w2', date: '2026-01-03' }],
  gone: [], targets: {}, injuries: [] } };
const sent = [];
let refuse = 1;
const sb = {
  from: () => {
    const q = { mode: '' };
    q.update = (r) => { q.mode = 'update'; sent.push(r); return q; };
    q.upsert = (r) => { q.mode = 'upsert'; sent.push(r); return q; };
    q.select = () => q;
    q.eq = () => q;
    q.maybeSingle = () => Promise.resolve(
      q.mode === 'update' ? (refuse-- > 0 ? { data: null } : { data: { rev: 6 } }) :   // the lock says no, then yes
      q.mode === 'upsert' ? { data: { rev: 6 } } : { data: row });
    return q;
  }
};
const sigOf = (v) => JSON.stringify(v);
const noop = () => {};
const save = noop, syncState = noop, redrawAll = noop;
let queued = 0;
const queuePush = () => { queued++; };

const run = new Function('me', 'sb', 'cloud', 'sigOf', 'save', 'syncState', 'redrawAll', 'session', 'queuePush',
  'getStore', 'setStore',
  'var store = getStore();' + unionCode + pushCode +
  '; return { push: cloudPush, store: function () { return store; } };');
const api = run(me, sb, cloud, sigOf, save, syncState, redrawAll, session, queuePush, () => store, (s) => { store = s; });

api.push().then(() => {
  const up = sent[1];
  t.is('refused once, then written once more under the lock (no blind overwrite)', sent.length, 2);
  t.is('it carries the log of both devices', up.data.workouts.map((w) => w.id).sort(), ['w1', 'w2']);
  t.is('it keeps what was only here', up.data.routines.map((r) => r.name), ['mine']);
  t.is('and goes up on top of their revision', up.rev, 6);
  t.is('nothing was left unsent', cloud.dirty, false);

  // the lock keeps refusing: three meetings, then it gives up and the flag stays
  sent.length = 0; refuse = 99; cloud.dirty = true; cloud.rev = 4; cloud.dataSig = 'old';
  return api.push();
}).then(() => {
  t.is('a lock that never opens is tried four times, not for ever', sent.length, 4);
  t.is('and the changes stay marked unsent', cloud.dirty, true);

  // a change made while a write was on its way is still unsent when the answer lands
  sent.length = 0; refuse = 0; cloud.dirty = true; cloud.rev = 4; cloud.dataSig = 'old'; queued = 0;
  const p = api.push();
  api.store().routines[0].name = 'edited meanwhile';
  return p;
}).then(() => {
  t.is('an edit made during the write keeps the flag and queues another push', [cloud.dirty, queued], [true, 1]);
  t.done();
});
