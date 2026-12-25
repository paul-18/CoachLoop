/* Synthetic DOM + IndexedDB journeys; no physical iPhone claims. */
const test = require('node:test'), assert = require('node:assert/strict');
const { environment, until, tab, wait } = require('./helpers/dom-environment.cjs');
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text);
function inputValue(dom, input, value) {
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

test('large History stays bounded while search, pagination and remembered expanded session reach older records', async () => {
  const dom = environment(), React = require('react'), { createRoot } = require('react-dom/client');
  const { HistoryView } = require('../app/views/history-view.tsx');
  const { syntheticHistory } = require('../scripts/qc-history-data.ts');
  const state = syntheticHistory(120), props = { state, onEdit() {}, onRepeat() {}, onReplan() {}, onDelete() {} };
  const root = createRoot(document.getElementById('root'));
  try {
    root.render(React.createElement(HistoryView, props)); await until(() => document.querySelector('.history-card'), 'history');
    assert.equal(document.querySelectorAll('.history-card').length, 50);
    button('Next 50').click(); await until(() => document.body.textContent.includes('Showing 51–100'), 'second page');
    button('Next 50').click(); await until(() => document.body.textContent.includes('Showing 101–120'), 'third page');
    assert.equal(document.querySelectorAll('.history-card').length, 20);
    const older = document.querySelector('.history-card > button'); older.click(); await wait(20);
    assert.equal(older.getAttribute('aria-expanded'), 'true');
    const memory = JSON.parse(sessionStorage.getItem('coach-loop-history-view')); assert.equal(memory.page, 2);
    document.querySelector('[aria-label="Search history"]').click(); await until(() => document.querySelector('[aria-label="Search workouts or exercises"]'), 'search opens');
    inputValue(dom, document.querySelector('[aria-label="Search workouts or exercises"]'), 'SYNTHETIC QC 1 —');
    await until(() => document.querySelectorAll('.history-card').length === 1, 'oldest is searchable from all history');
    assert.ok(document.querySelector('.history-card').textContent.includes('SYNTHETIC QC 1 —'));
    inputValue(dom, document.querySelector('[aria-label="Search workouts or exercises"]'), ''); await wait(20);
    assert.equal(document.querySelectorAll('.history-card').length, 50); assert.ok(document.body.textContent.includes('Showing 1–50'));
  } finally { root.unmount(); await wait(30); dom.window.close(); }
});

test('repeated set controls name exercise, set and units; evidence error is associated and note focus returns', async () => {
  const dom = environment(), React = require('react'), { createRoot } = require('react-dom/client');
  const App = require('../app/workout-app.tsx').default;
  const { defaultState, makeWorkout, makeExercise, makeSet } = require('../app/domain/training-types.ts');
  const storage = require('../app/persistence/training-storage.ts');
  const state = defaultState(), workout = makeWorkout('lb', 0, 'Accessible QC');
  workout.exercises = ['Barbell Bench Press', 'Cable Seated Row'].map(name => { const e = makeExercise('lb', 0, name); e.sets = [makeSet('lb')]; return e; });
  workout.blockOrder = workout.exercises.map(e => ({ type: 'exercise', id: e.id }));
  state.workouts = [workout]; state.activeWorkoutId = workout.id;
  await storage.saveTrainingState(state);
  const root = createRoot(document.getElementById('root'));
  try {
    root.render(React.createElement(App)); await until(() => document.querySelector('.active-workout-card'), 'active'); document.querySelector('.active-workout-card').click();
    await until(() => document.querySelector('.workout-shell'), 'editor');
    assert.ok(document.querySelector('[aria-label="Barbell Bench Press, Set 1, actual weight in pounds total"]'));
    assert.ok(document.querySelector('[aria-label="Cable Seated Row, Set 1, actual reps"]'));
    const reps = document.querySelector('[aria-label="Barbell Bench Press, Set 1, actual reps"]');
    inputValue(dom, reps, 'abc'); await until(() => reps.getAttribute('aria-invalid') === 'true', 'invalid described');
    assert.ok(document.getElementById(reps.getAttribute('aria-describedby')).textContent.includes('positive whole'));
    inputValue(dom, reps, '8'); await until(() => reps.getAttribute('aria-invalid') === 'false', 'corrected');
    const options = document.querySelector('[aria-label="Options for Barbell Bench Press, Set 1"]');
    options.focus(); options.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true, ctrlKey: false }));
    await until(() => [...document.querySelectorAll('[role="menuitem"]')].some(e => e.textContent === 'Add set note'), 'set menu');
    [...document.querySelectorAll('[role="menuitem"]')].find(e => e.textContent === 'Add set note').click();
    await until(() => document.querySelector('[aria-label="Note for Barbell Bench Press, Set 1"]'), 'note dialog');
    document.querySelector('[role="dialog"] button:not([data-slot="dialog-close"])').click();
    await until(() => !document.querySelector('[role="dialog"]'), 'note closed');
    await until(() => document.activeElement === options, 'note returns focus to original set');
  } finally { root.unmount(); await wait(30); dom.window.close(); }
});
