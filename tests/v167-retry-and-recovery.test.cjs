/* Real shell and IndexedDB; storage failures are injected at put(). */
const test = require('node:test'), assert = require('node:assert/strict');
const { environment, until, wait } = require('./helpers/dom-environment.cjs');
const { IDBObjectStore } = require('fake-indexeddb');

test('v167: Retry repeats a failed action, but never over newer edits', async () => {
  const dom = environment(), React = require('react'), { createRoot } = require('react-dom/client');
  const storage = require('../app/persistence/training-storage.ts');
  const { useTrainingPersistence } = require('../app/persistence/use-training-persistence.ts');
  const { defaultState, makeWorkout } = require('../app/domain/training-types.ts');
  const state = defaultState();
  state.workouts = ['One', 'Two'].map(name => ({ ...makeWorkout('lb', 90, name), status: 'planned', startedAt: null }));
  await storage.saveTrainingState(state);
  let api; const Probe = () => { api = useTrainingPersistence(); return null; };
  const root = createRoot(document.getElementById('root')), put = IDBObjectStore.prototype.put;
  const names = async () => (await storage.loadTrainingState()).workouts.map(w => w.name);
  const remove = name => current => ({ ...current, workouts: current.workouts.filter(w => w.name !== name) });
  const breakStorage = () => { IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); }; };
  try {
    root.render(React.createElement(Probe));
    await until(() => api?.ready && api.localSaveStatus === 'saved', 'log opens');
    breakStorage();
    await assert.rejects(api.commitState(remove('One')));
    await until(() => api.failedAction && api.localSaveStatus === 'error', 'failure is shown');
    api.retrySave(); await wait(60);
    await until(() => api.failedAction, 'a second failure keeps the action');
    IDBObjectStore.prototype.put = put;
    api.retrySave();
    await until(() => !api.failedAction && api.localSaveStatus === 'saved', 'retry succeeds');
    assert.deepEqual(await names(), ['Two'], 'the delete really happened');

    breakStorage();
    await assert.rejects(api.commitState(remove('Two')));
    await until(() => api.failedAction, 'second action fails');
    IDBObjectStore.prototype.put = put;
    api.setState(current => ({ ...current, goals: ['newer edit'] }));
    await until(() => api.localSaveStatus === 'saved' && !api.failedAction, 'newer edit saves and retires the old action');
    api.retrySave(); await wait(60);
    assert.deepEqual(await names(), ['Two'], 'the stale action is not replayed');
    assert.deepEqual((await storage.loadTrainingState()).goals, ['newer edit']);
  } finally { IDBObjectStore.prototype.put = put; root.unmount(); await wait(30); dom.window.close(); }
});
