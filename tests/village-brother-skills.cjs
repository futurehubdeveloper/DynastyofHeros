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
  assert.ok(pyae.slipped && pyae.acted && pyae.moved);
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
{
  // From the actual opening square Pyae can preview his reach, then move into an attack.
  const battle=new VillageBattle(() => .9), pyae=battle.family[2];
  const previews=battle.rushLines(pyae), mp=pyae.mp;
  assert.equal(previews.length,4);
  assert.ok(previews.every(line=>line.tiles.length && !line.targets.length));
  assert.equal(battle.rush(pyae,3,3),null);
  assert.equal(pyae.mp,mp);
  assert.equal(pyae.acted,false);
  assert.ok(battle.move(pyae,2,4));
  const guard=battle.at(2,7);
  for (const y of [5,6,7,8]) assert.ok(battle.rushLineAt(pyae,2,y).targets.includes(guard));
  const result=battle.rush(pyae,2,5);
  assert.equal(result.hits[0].target,guard);
}
{
  const {battle,pyae,c}=fixture();
  place(pyae,0,9);
  assert.ok(battle.rushLines(pyae).every(line=>line.tiles.length>0));
  for (const unit of battle.family) unit.escaped=true;
  battle.startGuards();
  assert.equal(battle.guardRush(c),null);
}
for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
  const {battle,tint,a,b,c}=fixture();
  place(tint,5,4);place(a,5+dx,4+dy);place(b,5+2*dx,4+2*dy);place(c,5+3*dx,4+3*dy);
  const hp=b.hp;
  assert.equal(battle.strike(tint,a,'shoulderBreak').collidedWith,b);
  assert.deepEqual(position(a),[5+dx,4+dy]);
  assert.deepEqual(position(b),[5+2*dx,4+2*dy]);
  assert.equal(b.hp,hp);
  assert.equal(c.dazeTurns,0);
  for(const turns of [2,1]) {
    battle.startGuards();
    for(const unit of [a,b]) {
      assert.equal(unit.dazeTurns,turns);
      assert.equal(battle.canAct(unit),false);
      assert.ok(unit.knockedDown);
    }
    battle.nextRound();
  }
  assert.ok(!a.dazed && !b.dazed);
}
{
  const {battle,tint,pyae,a}=fixture();
  place(pyae,4,2);
  assert.equal(battle.strike(tint,a,'shoulderBreak').collidedWith,null);
  assert.equal(pyae.dazeTurns,0);
}
{
  const {battle,tint,a,b}=fixture();
  place(b,4,2);a.hp=1;
  assert.equal(battle.strike(tint,a,'shoulderBreak').collidedWith,b);
  assert.equal(a.hp,0);
  assert.equal(b.dazeTurns,2);
}
{
  const {battle,general,tint,pyae}=fixture(()=>0);
  tint.hp=pyae.hp=0;
  place(general,4,9);
  const fall=battle.move(general,6,9);
  assert.equal(fall.slipped,true);
  assert.deepEqual(position(general),[5,9]);
  assert.equal(battle.result,'');
  assert.equal(battle.defend(general),false);
  battle.startGuards();battle.nextRound();
  assert.ok(!general.slipped && !general.dazed && !general.acted && !general.moved);
  assert.ok(battle.move(general,6,9));
  assert.equal(battle.defend(general),true);
}
{
  const {battle,c}=fixture(()=>0);
  place(c,4,9);
  battle.startGuards();
  assert.equal(battle.move(c,5,9).slipped,true);
  assert.equal(battle.canAct(c),false);
  battle.nextRound();battle.startGuards();
  assert.ok(battle.move(c,6,9));
}
console.log('Village brother skills passed');
