const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const game = fs.readFileSync(path.join(__dirname, '../play-demo.html'), 'utf8');
const script = game.match(/<script>([\s\S]*?)<\/script>/)[1];
const frames = [];
const elements = new Map();
const noop = () => {};
let sprites = 0;
const canvas = new Proxy({
  clearRect() { sprites = 0; },
  drawImage() { sprites++; }
}, { get: (target, key) => target[key] ?? noop });

function element(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      style: { setProperty: noop }, classList: { toggle: noop, add: noop, remove: noop },
      getContext: () => canvas, addEventListener: noop, focus: noop
    });
  }
  return elements.get(id);
}

const context = vm.createContext({
  document: { getElementById: element },
  window: { matchMedia: () => ({ matches: false }), addEventListener: noop },
  Image: class { complete = true; naturalWidth = 80; naturalHeight = 150; },
  ResizeObserver: class { observe() {} },
  performance: { now: () => 1000 },
  requestAnimationFrame: callback => frames.push(callback)
});
const run = source => vm.runInContext(source, context);
run(script);
run('begin(); advanceDialogue(); advanceDialogue(); select(2); setMode("move");');
assert.equal(sprites, 8);
run('tryMove(1, 4)');
assert.equal(frames.length, 1);

// The browser can give the first callback the timestamp of a frame that began
// before the click handler sampled performance.now().
function playFrames(times) {
  for (const time of times) {
    assert.equal(frames.length, 1);
    frames.shift()(time);
    assert.equal(sprites, 8, 'all five party members and three patrols are visible');
  }
  assert.equal(frames.length, 0);
}
playFrames([992, 1000, 1078, 1160]);
assert.equal(run('team[2].x === 1 && team[2].y === 4 && canAct()'), true);

run('endTurn()');
playFrames([995, 1030, 1200]);
assert.equal(run('turn'), 2);
console.log('Palace party and patrols stay visible during movement and return control.');
