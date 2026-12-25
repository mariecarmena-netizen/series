const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const listeners = {};
const storage = new Map([['tus-series-v23-2026-10-11', new Map()], ['another-app', new Map()]]);
let active = false;
const caches = {
  open: async name => {
    if (!storage.has(name)) storage.set(name, new Map());
    const entries = storage.get(name);
    return {
      addAll: async assets => assets.forEach(asset => {
        assert.ok(fs.existsSync(path.join(root, asset)), `Falta ${asset}`);
        entries.set(asset, fs.readFileSync(path.join(root, asset)));
      }),
      put: async (request, response) => entries.set(request.url, response)
    };
  },
  keys: async () => [...storage.keys()],
  delete: async name => storage.delete(name),
  match: async request => {
    const key = typeof request === 'string' ? request : request.url;
    for (const entries of storage.values()) if (entries.has(key)) return entries.get(key);
  }
};
vm.runInNewContext(fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8'), {
  caches,
  fetch: async () => { throw new Error('Sin conexión'); },
  self: {
    addEventListener: (name, handler) => {listeners[name] = handler;},
    skipWaiting: async () => {},
    clients: {claim: async () => {active = true;}}
  }
});

async function lifecycle(name) {
  let pending;
  listeners[name]({waitUntil: promise => {pending = promise;}});
  await pending;
}
async function offlineRequest(url, mode = 'same-origin') {
  let response;
  listeners.fetch({request: {url, method: 'GET', mode}, respondWith: promise => {response = promise;}});
  return response;
}

(async () => {
  await lifecycle('install');
  await lifecycle('activate');
  assert.ok(active);
  assert.ok(!storage.has('tus-series-v23-2026-10-11'));
  assert.ok(storage.has('another-app'));
  const offlineHtml = await offlineRequest('/series/', 'navigate');
  assert.ok(offlineHtml.toString().includes('./release-data.js'));
  const releaseData = await offlineRequest('./release-data.js');
  assert.ok(releaseData.toString().includes('"reviewedOn": "2026-12-25"'));
  assert.ok(releaseData.toString().includes('"catalogUpdatedOn": "2026-12-25"'));
  for (const id of ['faites-entrer-laccuse', 'enquetes-criminelles', 'chroniques-criminelles', 'pluribus', 'brothers', 'bad-sisters', 'bad-monkey', 'mascarade-qui-est-qui', 'lol-si-te-ries-pierdes-espana', 'harry-potter']) {
    assert.ok(offlineHtml.toString().includes(`"id": "${id}"`));
    assert.ok(releaseData.toString().includes(`"serieId":"${id}"`));
  }
  assert.ok(offlineHtml.toString().includes('"id": "el-plan-del-diablo"'));
  assert.ok(releaseData.toString().includes('"serieId":"el-plan-del-diablo"'));
  assert.ok(releaseData.toString().includes('2026-11-09T02:00:00Z'));
  assert.ok(releaseData.toString().includes('2027-01-26'));
  assert.ok(releaseData.toString().includes('2027-03-19T01:00:00Z'));
  assert.ok(releaseData.toString().includes('Identity Showdown'));
  assert.ok(releaseData.toString().includes('Panic Attack'));
  assert.ok(releaseData.toString().includes('A Very Sketchy Christmas'));
  assert.ok(releaseData.toString().includes('Le buisson qui cache la forêt'));
  assert.ok(releaseData.toString().includes('Cámara, acción... y venganza'));
  assert.ok(releaseData.toString().includes('Double the Blocking, Double the Fun'));
  assert.ok(releaseData.toString().includes('Scary Poppins'));
  assert.ok(releaseData.toString().includes('Chifoumi'));
  assert.ok(releaseData.toString().includes('2026-12-19T02:00:00Z'));
  assert.ok(await offlineRequest('./manifest.webmanifest'));
  console.log('OK: app y calendario en caché sin conexión; otras aplicaciones conservan su caché.');
})().catch(error => {console.error(error); process.exitCode = 1;});
