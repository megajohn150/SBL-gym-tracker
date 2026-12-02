/* A backup, the cloud or an old build may hand over a store whose lists hold junk: a routine with no
   `items`, a null among the injuries, a target that is not an object. Such a store used to stop the app
   at boot, on every device that pulled it. fixShapes (run by fixCues) puts it right; a friend's running
   workout with a broken exercise is left out. node tests/shapes.js */
const { slice, suite } = require('./lib');
const t = suite('shapes');

const run = (store) => new Function('store', 'byId',
  slice('  function cleanSets(v)', '  function cleanStep') + slice('  function fixShapes()', '  function saveStore()') + '; return fixCues;')(
  store, (id) => store.exercises.filter((x) => x && x.id === id)[0])();

const s = {
  exercises: [{ id: 'a', name: 'A', cue: '' }, null, { name: 'no id' }],
  routines: [{ id: 'r1', name: 'Plan' }, null, { name: 'no id', items: [] }, { id: 'r2', name: 'Ok', items: [null, { exId: 'a', sets: 3, side: null }] }],
  workouts: [{ id: 'w', exercises: [] }, null, { id: 'x' }],
  injuries: [null, { id: 'i', name: 'knee' }], targets: { Chest: null, Legs: { sets: 8 }, Back: 5 }
};
let n;
try { n = run(s); } catch (e) { n = 'threw ' + e.message; }
t.is('it does not throw and reports what it changed', n > 0, true);
t.is('a routine without items gets an empty list, one without an id or a null is dropped',
  s.routines.map((r) => [r.id, r.items.length]), [['r1', 0], ['r2', 1]]);
t.is('exercises, workouts and injuries lose what cannot be drawn',
  [s.exercises.length, s.workouts.length, s.injuries.length, s.injuries[0].muscles], [1, 1, 1, []]);
t.is('a target must be an object', Object.keys(s.targets), ['Legs']);
t.is('a clean store is left alone', run(s), 0);
const bad = { exercises: 'x', routines: 7, workouts: {}, injuries: null, targets: [] };
t.is('lists that are not lists become empty ones', (run(bad), [bad.exercises, bad.routines, bad.workouts, bad.injuries, bad.targets]), [[], [], [], [], {}]);

// a friend's workout in progress: every exercise an object with a list of sets, or the row is not shown
let shown;
const sb = { from: () => ({ select: () => Promise.resolve({ data: [
  { user_id: 'f1', updated_at: new Date().toISOString(), data: { exercises: [{ sets: [] }] } },
  { user_id: 'f2', updated_at: new Date().toISOString(), data: { exercises: [null] } },
  { user_id: 'f3', updated_at: new Date().toISOString(), data: { exercises: [{ sets: 'x' }] } },
  { user_id: 'f4', updated_at: new Date().toISOString(), data: { exercises: [] } }] }) }) };
const code = slice('  function loadLive()', '  function liveClock()');
new Function('sb', 'me', 'LIVE_TTL', 'setLive', 'drawLiveBars', 'drawLiveView', 'current',
  code.replace('liveSess = m;', 'setLive(m);') + '; loadLive();')(
  sb, { id: 'me' }, 1e9, (m) => { shown = Object.keys(m).sort(); }, () => {}, () => {}, () => '');
setTimeout(() => {
  t.is('a broken live row is left out, an empty workout is not', shown, ['f1', 'f4']);
  t.done();
}, 10);
