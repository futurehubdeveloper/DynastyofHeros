const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const game = read('play-demo.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const nodes = new Map(), timers = new Map();
let clock = 0, sequence = 0, handoffs = 0;
const noop = () => {};
const brush = new Proxy({}, {get: () => noop});

function element() {
  const listeners = new Map(), classes = new Set();
  return {
    style: {setProperty: noop}, dataset: {}, children: [],
    clientWidth: 1600, clientHeight: 900, offsetWidth: 200, offsetHeight: 90,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
    click() { listeners.get('click')?.(); },
    classList: {add: key => classes.add(key), remove: key => classes.delete(key),
      contains: key => classes.has(key),
      toggle: (key, value) => value ? classes.add(key) : classes.delete(key)},
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    getContext: () => brush, setAttribute: noop, focus: noop, remove: noop
  };
}
function byId(id) {
  if (!nodes.has(id)) nodes.set(id, element());
  return nodes.get(id);
}
function schedule(fn, delay) {
  timers.set(++sequence, {fn, at: clock + delay});
  return sequence;
}
function until(predicate, maxTime = 30000) {
  const deadline = clock + maxTime;
  while (!predicate()) {
    const first = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    assert(first && first[1].at <= deadline, 'script should advance without player input');
    const [id, task] = first;
    timers.delete(id);
    clock = task.at;
    task.fn(clock);
  }
}
const cast = JSON.parse(read('assets/game/palace-motion/cast.json'));
const scope = vm.createContext({
  document: Object.assign(element(), {getElementById: byId, createElement: element}),
  window: {matchMedia: () => ({matches: false}), addEventListener: noop},
  fetch: async () => ({ok: true, json: async () => cast}),
  Image: class { async decode() {} }, ResizeObserver: class {observe() {} disconnect() {}},
  performance: {now: () => clock}, setTimeout: schedule, clearTimeout: id => timers.delete(id),
  requestAnimationFrame: fn => schedule(fn, 16), cancelAnimationFrame: id => timers.delete(id)
});

async function main() {
  vm.runInContext(game, scope);
  const motion = vm.runInContext(read('palace-motion.js') + '\nPalaceMotion', scope);
  assert(await motion.ready);
  // A slide would give every body part the same transform. On opposite strides
  // both shins and the spear hand must rotate independently of the torso.
  function pose(cycles) {
    const names = Object.keys(cast['palace-guard'].parts);
    const rotations = {};
    let angle, part = 0;
    const ctx = {...brush, save: noop, restore: noop, translate: noop, scale: noop,
      transform(a, b) { angle = Math.atan2(b, a); },
      drawImage() { rotations[names[part++]] = angle; }};
    motion.draw(ctx, 'palace-guard', 200, {amount: 1, cycles});
    return rotations;
  }
  const forward = pose(.18), back = pose(.68);
  for (const part of ['nearShin', 'farShin', 'nearLower']) {
    assert(Math.abs(forward[part] - back[part]) > .1, part + ' must articulate');
  }
  scope.begin = showIntro => { assert.equal(showIntro, false); handoffs++; };
  vm.runInContext(read('palace-opening.js'), scope);
  const room = () => byId('palaceStory').dataset.room;
  const actor = label => byId('storyActors').children.find(node => node.children[0]?.alt === label);
  const xpos = label => parseFloat(actor(label).style.left);
  const firstPassage = byId('storyPassage').textContent;
  until(() => byId('storyPassage').textContent !== firstPassage);
  assert(clock >= 5000 && clock <= 9000);
  const pageTwoStart = clock;
  until(() => room() === 'study');
  assert(clock - pageTwoStart >= 6000 && clock - pageTwoStart <= 11500);
  const table=actor('Low reading table with manuscripts and a bundle of spare scrolls');
  assert(Math.abs(parseFloat(table.style.left)-xpos('Prince Min Saw'))<1);
  assert(parseFloat(table.style.top)>parseFloat(actor('Prince Min Saw').style.top));
  const shaking=()=>byId('storyWorld').classList.contains('quake');
  assert(!shaking());
  until(shaking);
  const quakeStart=clock;
  until(()=>!shaking());
  assert(clock-quakeStart>=2500 && clock-quakeStart<2800);
  until(() => !actor('Palace Guard').hidden);
  assert(byId('storyTalk').hidden);
  function crossingSill(label) {
    const node=actor(label);
    const x=parseFloat(node.style.left), y=parseFloat(node.style.top);
    if (y<47.9 || y>50.1) return false;
    // The swung leaf ends at 92% of the scene. Allow room for the body,
    // clothing and spear on either side of the actor's foot anchor.
    assert(x>95.9 && x<96.8, label+' must clear the leaf on the terrace side');
    return true;
  }
  const doorway = xpos('Palace Guard');
  until(() => crossingSill('Palace Guard'));
  assert(xpos('Palace Guard') < doorway - 3);
  assert(byId('storyTalk').hidden);
  until(() => !byId('storyTalk').hidden);
  assert.equal(byId('storyName').textContent, 'Palace Guard');
  assert.equal(xpos('Palace Guard'), 65);
  until(() => byId('storySpeech').textContent.includes('open courtyard is safer'));
  assert.equal(xpos('Prince Min Saw'),35);
  until(() => xpos('Prince Min Saw')>50);
  assert.equal(room(),'study');
  until(() => Math.abs(xpos('Palace Guard')-90.5)<.01);
  assert.equal(parseFloat(actor('Palace Guard').style.top),57.2,'wait on interior floorboards');
  until(() => crossingSill('Palace Guard'));
  until(() => crossingSill('Prince Min Saw'));
  assert(xpos('Palace Guard')>100,'the guard clears the opening before the prince crosses');
  until(() => xpos('Prince Min Saw')>100);
  until(() => room() === 'sitting');
  assert(actor('Prince Min Saw').children[0].src.includes('saw-throne.webp'));
  assert(!actor('Fruit beside the left armrest') && !actor('Jug and cup beside the right armrest'),
    'Side tables reside on the same fixed set as the seated prince.');
  const entrance = xpos('Pone Nar');
  until(() => !byId('storyTalk').hidden);
  assert(xpos('Pone Nar') > entrance + 5);
  until(() => room() === 'chamber');
  until(() => byId('storyNext').textContent === 'Enter courtyard');
  until(() => xpos('Loyal Helper') > 72.5);
  assert.equal(xpos('Princess Pyin Sa'), 36);
  assert.equal(xpos('Mg Kan'),49);
  until(() => xpos('Princess Pyin Sa') > 75);
  until(() => handoffs === 1);
  assert(byId('palaceStory').hidden);
  assert.equal(timers.size, 0, 'handoff stops all stage timers');
  console.log('Scripted palace rooms, articulated stride, prologue timing and automatic handoff passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
