const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const opening = read('palace-opening.js');
const game = read('play-demo.html');
const menu = read('game.html');
const scope = vm.createContext({
  URLSearchParams, location: {search:'?lang=my'}, NodeFilter:{SHOW_TEXT:4},
  document:{documentElement:{}, createTreeWalker:()=>({nextNode:()=>false}),querySelectorAll:()=>[]}
});
vm.runInContext(read('palace-language.js'),scope);
const locale = scope.PalaceLanguage;
const passages = Array.from(opening.matchAll(/\btext: '([^'\n]*)'/g),match=>match[1]).filter(Boolean);
const missionLines = ['Let’s move quickly.\nWe need to escape before they know we’re leaving.',
  'Yes, we must.\nMy lady, please follow me.','Let’s go.\nThey should be waiting.\nWe need to be first.',
  'Yes, Grandma.','Young man, where are you going?\nPlease come back with us.',
  'My lady, where are you going?\nPlease come back with us.'];
for (const line of [...passages,...missionLines]) {
  const recording = locale.recording(line);
  assert(recording, 'Missing Burmese recording for ' + line);
  assert.match(locale.text(line),/[\u1000-\u102a]/);
  assert(fs.statSync(path.join(root,'assets/game/palace-opening/my',recording.clip+'.mp3')).size > 1000);
  if(recording.phrases) {
    assert.equal(recording.phrases.join(''),locale.text(line));
    assert.equal(recording.phrases.length,recording.times.length);
    assert(recording.times.every((t,i)=> i===0 ? t===0 : t>recording.times[i-1]));
  }
}
assert.match(locale.text(passages[0]),/မောင်ကျန်လေး/);
assert.match(locale.text(passages[1]),/မောင်ကန်/);
assert.match(locale.text('⌛ Turn {0} \/ 20',3),/၃ \/ ၂၀/);
assert(!/Kyansittha/i.test(opening+game));
assert(passages.slice(0,2).every(line=>line.includes('Little Mg Kyan')));
assert(game.includes(passages[0]));
assert(menu.includes('play-demo.html?lang=en') && menu.includes('play-demo.html?lang=my'));
for(const language of ['', '?lang=en', '?lang=invalid']) {
  const en = vm.createContext({URLSearchParams,location:{search:language}});
  vm.runInContext(read('palace-language.js'),en);
  assert.equal(en.PalaceLanguage.text(passages[0]),passages[0]);
  assert.equal(en.PalaceLanguage.myanmar,false);
}
console.log('Palace language links, child names, subtitles and Burmese voice assets passed.');
