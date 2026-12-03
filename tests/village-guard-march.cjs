// Prevent the Village Escape Royal Guards from crouching, crossing knees,
// or using their spear like a walking stick.
// Run: node tests/village-guard-march.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname,'..');
const source = fs.readFileSync(path.join(root,'palace-walker.js'),'utf8');
const publicReturn = 'return {bind,bindModel,strideLength,facingPoint};';
assert.ok(source.includes(publicReturn),'expected the stable PalaceWalker public API');
const instrumented = source.replace(publicReturn,
  'return {bind,bindModel,strideLength,facingPoint,poseForTest:modelPose};');
const walker = vm.runInNewContext(instrumented+'\nPalaceWalker',{});

// Rest joints are from the approved patrol.glb in the web game's main branch.
const j={
  weapon:[190,264,30.24],
  nearUpper:[122,226,30.24], nearLower:[145,259,30.24], nearHand:[190,264,30.24],
  head:[132,216,0],
  nearThigh:[75,312,30.24],nearShin:[58,384,30.24],nearFoot:[38,451,30.24],
  farThigh:[135,312,-26.4],farShin:[138,389,-26.4],farFoot:[138,446,-26.4],
  body:[105,312,0]
};
const model={id:'patrol',height:480,joints:j};
const transform=(m,[x,y,z])=>[m[0]*x+m[1]*y+m[2]*z+m[3],
                                m[4]*x+m[5]*y+m[6]*z+m[7],
                                m[8]*x+m[9]*y+m[10]*z+m[11]];

for (const phase of [0,.125,.25,.375,.5,.625,.75,.875]) {
  const pose=walker.poseForTest(model,{action:'walk',amount:1,cycles:phase,seconds:phase*1.5,slope:-.40});
  const nearHip=transform(pose.pelvis,j.nearThigh);
  const farHip=transform(pose.pelvis,j.farThigh);
  const nearKnee=transform(pose.nearThigh,j.nearShin);
  const farKnee=transform(pose.farThigh,j.farShin);
  const nearFoot=transform(pose.nearFoot,j.nearFoot);
  const farFoot=transform(pose.farFoot,j.farFoot);
  const hand=transform(pose.nearLower,j.nearHand);
  assert.ok(pose.weapon,'Royal Guard must hold a modeled spear');
  assert.ok(Math.abs(pose.pelvis[7])<2,'No stomping torso bounce: phase '+phase);
  assert.ok(nearKnee[0]<nearHip[0]+9,'Near knee should not buckle inward: phase '+phase);
  assert.ok(farKnee[0]>farHip[0]-11,'Far knee should not buckle inward: phase '+phase);
  console.log('guard gait debug',phase,'near foot',nearFoot[0].toFixed(1),'far foot',farFoot[0].toFixed(1),'near knee',nearKnee[0].toFixed(1),'far knee',farKnee[0].toFixed(1),'hand height',hand[1].toFixed(1));
  assert.ok(farFoot[0]-nearFoot[0]>50,'Feet must keep distinct tracks: phase '+phase);
  assert.ok(hand[1]<251,'Royal Guard spear grip must stay near the chest, phase '+phase+': '+hand[1]);
  for(const p of [nearKnee,farKnee,nearFoot,farFoot,hand])
    assert.ok(p.every(Number.isFinite),'No invalid skinned coordinates');
}
const idle=walker.poseForTest(model,{action:'walk',amount:0,cycles:0,seconds:0});
assert.ok(transform(idle.nearLower,j.nearHand)[1]<251,'Keep spear ready when standing still');
// All non-military actors should continue using their own gait models.
const woodcutters=fs.readFileSync(path.join(root,'village-opening.js'),'utf8');
assert.ok(woodcutters.includes("const walkFacing=.34"),'Do not regress the woodcutters visual angle');
console.log('Royal Guards: grounded marching, separated knees, controlled bounce and raised spear: OK.');
