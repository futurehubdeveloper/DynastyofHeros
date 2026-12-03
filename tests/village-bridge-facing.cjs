// Regression check for the Village Escape bridge's "crab-walk" bug.
// Run with: node tests/village-bridge-facing.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const walkerSource = fs.readFileSync(path.join(root, 'palace-walker.js'), 'utf8');
const palaceMotion = fs.readFileSync(path.join(root, 'palace-motion.js'), 'utf8');
const walker = vm.runInNewContext(walkerSource + '\nPalaceWalker', {});

const face = walker.facingPoint;
assert.deepEqual(Array.from(face(50, 10, 100, 0)), [50, 10], 'zero yaw must preserve the original palace poses');
assert.ok(face(50, 10, 100, 1)[0] > 50, 'turning toward screen right rotates the forward surface rightward');
assert.ok(face(50, 10, 100, -1)[0] < 50, 'opposite yaw turns it leftward');
assert.ok(face(70, 0, 100, .34)[0] < 70, 'positive yaw gives a gentle three-quarter profile');
const originalWidth = 100;
const turnedWidth = face(originalWidth,0,originalWidth,.34)[0] - face(0,0,originalWidth,.34)[0];
assert.ok(turnedWidth/originalWidth > .92, 'keep at least 92% of the illustrated character width; no cardboard edge-on view');
assert.ok(palaceMotion.includes('!motion.yaw'), 'do not cache a front-facing idle sprite while the model is turning');

const events = [];
const mockContext = {translate() {}};
const canvas = {getContext: () => mockContext, clientWidth: 1280};
const line = {firstElementChild: {}, lastElementChild: {}, style: {setProperty() {}}};
const picker = {options: [{}, {}, {}], previousElementSibling: {}};
const dialog = {
  querySelector(selector) {return selector === '.opening-line' ? line : {};},
  addEventListener() {}
};
const ids = {
  villageOpening: dialog, openingMap: canvas, openingScene: picker,
  openingPause: {}, openingNext: {}, openingSkip: {}
};
const doc = {
  getElementById(id) {return ids[id];},
  createElement() {return {width: 0, height: 0, getContext: () => mockContext};},
  addEventListener() {},
  querySelectorAll() {return [];}
};
const sceneSource = fs.readFileSync(path.join(root, 'village-opening.js'), 'utf8');
const debugSource = sceneSource.replace('return {play};', 'return {play, bridgeForTest:bridge, poseForTest:poseFor};');
assert.notEqual(debugSource, sceneSource, 'bridge implementation should be accessible in the test');
const scene = vm.runInNewContext(debugSource + '\nVillageOpening', {
  document: doc,
  window: {addEventListener() {}},
  location: {search: ''},
  URLSearchParams,
  PalaceMotion: {
    stride() {return .5;},
    draw(_ctx, _model, _height, pose) {events.push(pose); return true;}
  }
});

const woodcutters = t => scene.bridgeForTest(t).filter(a => ['general', 'tint', 'pyae'].includes(a.id));
for (const actor of woodcutters(4)) {
  assert.ok(actor.yaw >= .25 && actor.yaw <= .42, actor.id + ' should face the bridge gently, not edge-on');
}
for (const actor of woodcutters(10)) {
  assert.ok(Math.abs(actor.yaw) < .01, actor.id + ' should face the conversation after stopping');
}
for (const actor of woodcutters(23)) {
  assert.ok(actor.yaw >= .25 && actor.yaw <= .42, actor.id + ' should turn toward the village without becoming paper-thin');
}
const patrol = scene.bridgeForTest(11).filter(a => a.id.startsWith('royal'));
assert.ok(patrol.length > 0 && patrol.every(a => a.yaw >= .25 && a.yaw <= .42), 'incoming guards keep readable three-quarter silhouettes');

scene.poseForTest('wood-work-general', 'walk', .25, 1, 0, undefined, -.4, undefined, 0, .34);
assert.ok(events.length > 0 && events.at(-1).yaw > .25 && events.at(-1).yaw < .42, 'gentle turn reaches the skinned model renderer');
const before=events.length;
scene.poseForTest('wood-work-general', 'walk', .25, 1, 0, undefined, -.4, undefined, 0, .34);
assert.equal(events.length, before, 'same turn/stride sample reuses the cache');
scene.poseForTest('wood-work-general', 'walk', .25, 1, 0, undefined, -.4, undefined, 0, 0);
assert.equal(events.length, before+1, 'front-facing dialogue does not reuse the side-facing pose');

const walkerSource = fs.readFileSync(path.join(root,'palace-walker.js'),'utf8');
assert.ok(walkerSource.includes('woodWalk?.028'), 'bridge woodcutters should lift their feet gently');
assert.ok(walkerSource.includes('woodWalk?.0025'), 'bridge woodcutters should not bounce heavily');
console.log('Village bridge safe three-quarter facing, softer steps and pose caching: OK.');
