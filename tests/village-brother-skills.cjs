const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {VillageBattle, villageDamage, villageSkillName, skillCost} = vm.runInNewContext(
  fs.readFileSync(require.resolve('../village-battle.js'),'utf8') +
  '\n;({VillageBattle,villageDamage,villageSkillName,skillCost})');

function fixture(random = () => .9) {
  const battle = new VillageBattle(random);
  const [general,tint,pyae] = battle.family;
  const [commander,a,b,c] = battle.guards;
  Object.assign(tint,{x:2,y:2});
  Object.assign(pyae,{x:3,y:5});
  Object.assign(a,{x:3,y:2});
  return {battle,general,tint,pyae,commander,a,b,c};
}
function place(unit,x,y) { Object.assign(unit,{x,y}); }
function position(unit) { return [unit.x,unit.y]; }

{
  const {battle,tint,pyae,a}=fixture(() => 0);
  assert.equal(villageSkillName(tint),'Dar Ma Gyi Khote');
  assert.equal(villageSkillName(pyae),'3 Sint Thoe');
  assert.equal(villageSkillName(a),'2 Sint Htoe');
  assert.equal(villageSkillName(tint,'shoulderBreak'),'Pa Khone Tite');
  assert.equal(villageSkillName(pyae,'piercingRush'),'Hlan Soot Htoe');
  const mp=tint.mp, hp=a.hp;
  const hit=battle.strike(tint,a,'shoulderBreak');
  assert.equal(hit.hits.length,1);
  assert.equal(hit.critical,false);
  assert.equal(hp-a.hp,Math.floor(1.15*tint.str*tint.str/(tint.str+a.def)));
  assert.deepEqual(position(a),[4,2]);
  assert.equal(tint.mp,mp-skillCost(tint));
  assert.equal(a.knockedDown,true);
  assert.equal(battle.strike(tint,a,'shoulderBreak'),null);
  for (const turns of [2,1]) {
    battle.startGuards();
    assert.equal(a.dazeTurns,turns);
    assert.equal(battle.canAct(a),false);
    battle.nextRound();
  }
  battle.startGuards();
  assert.equal(battle.canAct(a),true);
  assert.equal(a.knockedDown,false);
}
{
  for (const barrier of ['occupied','well','border','commander']) {
    const {battle,tint,commander,a,b}=fixture();
    let target=a;
    if (barrier==='occupied') place(b,4,2);
    if (barrier==='well') {place(tint,7,5);place(a,8,5);}
    if (barrier==='border') {place(tint,1,5);place(a,0,5);}
    if (barrier==='commander') {place(a,7,5);place(commander,3,2);target=commander;}
    const start=position(target);
    const attack=battle.strike(tint,target,'shoulderBreak');
    assert.equal(attack.pushedFrom,null);
    assert.deepEqual(position(target),start);
    assert.equal(target.dazeTurns,barrier==='commander'?0:2);
  }
}
{
  const rolls=[.09,.10,.03];
  const {battle,pyae,a,b,c,commander}=fixture(()=>rolls.shift());
  place(a,5,5);place(b,6,5);place(c,7,5);
  const originalMp=pyae.mp, commanderHp=commander.hp;
  const hit=battle.rush(pyae,6,5);
  assert.deepEqual(position(pyae),[4,5]);
  assert.equal(hit.hits.length,3);
  assert.equal(pyae.mp,originalMp-skillCost(pyae));
  assert.equal(a.hp,a.maxHp-villageDamage(pyae,a,'piercingRush'));
  assert.deepEqual([a.dazeTurns,b.dazeTurns,c.dazeTurns],[1,0,1]);
  assert.equal(commander.hp,commanderHp);
  assert.equal(battle.rush(pyae,5,5),null);
  battle.startGuards();
  assert.equal(battle.canAct(a),false);
  assert.equal(battle.canAct(b),true);
  battle.nextRound();
  assert.equal(a.dazeTurns,0);
}
{
  const {battle,pyae,a,b,tint}=fixture();
  place(a,5,5);place(b,4,5);
  const mp=pyae.mp;
  for(const aim of [[4,5],[5,5],[5,6],[14,5]]) assert.equal(battle.rush(pyae,...aim),null);
  assert.equal(pyae.acted,false);
  assert.equal(pyae.mp,mp);
  assert.equal(battle.rush(tint,3,2),null);
  place(b,11,4);place(tint,5,5);place(a,6,5);
  pyae.mp=0;
  assert.equal(battle.rush(pyae,4,5),null);
  pyae.mp=mp;
  const result=battle.rush(pyae,4,5);
  assert.equal(result.hits.length,1);
  assert.equal(tint.hp,tint.maxHp);
}
{
  const {battle,pyae,a}=fixture(()=>0);
  place(pyae,7,5);place(a,10,5);
  assert.equal(battle.rush(pyae,10,5),null,'well blocks the line');
  place(pyae,5,5);place(a,7,5);
  assert.equal(battle.rush(pyae,7,5).slipped,true);
  assert.equal(a.hp,a.maxHp);
  assert.equal(pyae.dazeTurns,2);
  battle.startGuards(); battle.nextRound();
  assert.equal(battle.canAct(pyae),false);
  battle.startGuards(); battle.nextRound();
  assert.equal(battle.canAct(pyae),true);
}
{
  const {battle,pyae,a}=fixture();
  place(pyae,12,0);place(a,14,0);
  for(const guard of battle.guards) if(guard!==a) guard.hp=0;
  a.hp=1;
  assert.equal(battle.rush(pyae,14,0).hits.length,1);
  assert.equal(pyae.escaped,true);
  assert.equal(battle.result,'defeated-guards');
}
{
  const {battle,pyae,a}=fixture(()=>0);
  place(a,4,5);
  const attack=battle.strike(pyae,a,true);
  assert.equal(attack.hits.length,3);
  assert.equal(a.dazeTurns,1);
}
{
  const {battle,general,tint,pyae,a,b,c}=fixture(() => { throw Error('Normal rank rolled for daze'); });
  place(c,3,3);place(tint,5,3);place(pyae,6,3);place(general,7,3);
  place(a,9,3);place(b,11,3);
  battle.startGuards();
  const line=battle.guardRush(c);
  assert.equal(line.targets.length,3);
  const result=battle.rush(c,line.landing.x,line.landing.y);
  assert.deepEqual(position(c),[4,3]);
  assert.equal(result.hits.length,3);
  assert.equal(c.mp,c.maxMp-skillCost(c));
  for (const {target,dazed} of result.hits) {
    assert.equal(target.dazeTurns,0);
    assert.equal(dazed,false);
    assert.equal(target.hp,target.maxHp-villageDamage(c,target,'piercingRush'));
  }
}
console.log('Village brother skills passed');
