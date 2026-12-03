// Regression: Mg Kan must pick up two bags without a reversed forearm,
// inverted wrist, detached hand, or instantaneous direction flip.
// Run with: node tests/village-kan-bag-pickup.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const walkerSource=fs.readFileSync(path.join(root,'palace-walker.js'),'utf8');
const exposed=walkerSource.replace(
  'return {bind,bindModel,strideLength,facingPoint};',
  'return {bind,bindModel,strideLength,facingPoint,poseForTest:modelPose};'
);
assert.notEqual(exposed,walkerSource,'need to test the actual skinned rig');
const walker=vm.runInNewContext(exposed+'\nPalaceWalker',{});
const joints={
  pelvis:[128,349,0],body:[128,349,0],head:[165,219,3],
  nearUpper:[199,248,8],nearLower:[182,304,8],nearHand:[176,408,8]
};
const model={id:'trail-kan-pack',height:430,joints,packing:{
  ties:[[140,359],[216,363]],lip:[81,308]
}};
const point=(m,[x,y,z])=>[
  m[0]*x+m[1]*y+m[2]*z+m[3],
  m[4]*x+m[5]*y+m[6]*z+m[7],
  m[8]*x+m[9]*y+m[10]*z+m[11]
];
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const heading=m=>Math.atan2(m[4],m[0]);
const lerp=(a,b,t)=>a+(b-a)*t;
const expected=(bundle,progress)=>{
  const start=model.packing.ties[bundle],lip=model.packing.lip,h=model.height;
  const high=[lip[0]+h*.065,lip[1]-h*.07],crest=.69;
  const from=progress<crest?start:high,to=progress<crest?high:lip;
  const t=progress<crest?progress/crest:(progress-crest)/(1-crest);
  return from.map((v,i)=>lerp(v,to[i],t));
};

for(const bundle of [0,1]){
  let previousWrist=null,previousElbow=null;
  for(let i=0;i<=80;i++){
    const t=i/80, pose=walker.poseForTest(model,{action:'pack',amount:0,cycles:0,seconds:0,pack:t,bundle});
    const wrist=point(pose.nearLower,joints.nearHand),target=expected(bundle,t);
    const elbow=point(pose.nearUpper,joints.nearLower);
    assert.ok(wrist.every(Number.isFinite)&&elbow.every(Number.isFinite),'finite joint transforms');
    assert.ok(Math.hypot(wrist[0]-target[0],wrist[1]-target[1])<1.5,
      'wrist should reach the bag handle exactly: '+bundle+' / '+t);
    const palmAngle=heading(pose.packingPalm),armAngle=heading(pose.nearLower);
    assert.ok(Math.abs(delta(palmAngle,armAngle))<=.25,
      'the hand should not twist backwards relative to the forearm');
    if(previousWrist) assert.ok(Math.hypot(wrist[0]-previousWrist[0],wrist[1]-previousWrist[1])<4.5,
      'bag contact must follow a continuous path');
    if(previousElbow) assert.ok(Math.hypot(elbow[0]-previousElbow[0],elbow[1]-previousElbow[1])<8,
      'elbow may not snap to the opposite side of the body');
    previousWrist=wrist;previousElbow=elbow;
  }
}

const opening=fs.readFileSync(path.join(root,'village-opening.js'),'utf8');
assert.ok(opening.includes('a.x+a.face*folded.hand[0]*a.h'),'hand and bag use identical scale and facing');
assert.ok(opening.includes('holder.face*holder.h/215'),'fingertip redraw uses actor scale');
const mockDoc={
 getElementById(id){
  if(id==='villageOpening')return{querySelector(){return {firstElementChild:{},lastElementChild:{},style:{setProperty(){}}}},addEventListener(){}};
  if(id==='openingMap')return{getContext(){return{}},clientWidth:1280};
  if(id==='openingScene')return{options:[{},{},{}],previousElementSibling:{}};
  return{};
 },
 querySelectorAll(){return[]},
 addEventListener(){}
};
const debug=opening.replace('return {play};','return {play,hutForTest:hut};');
assert.notEqual(opening,debug);
const scene=vm.runInNewContext(debug+'\nVillageOpening',{
 document:mockDoc,window:{addEventListener(){}},
 location:{search:''},URLSearchParams,
 PalaceMotion:{stride(){return.5}}
});
const mgKan=t=>scene.hutForTest(t).find(actor=>actor.id==='kan');
assert.equal(mgKan(27).face,-1,'approach the corner normally');
assert.equal(mgKan(28.2).face,1,'turn toward the bags before bending');
assert.ok(mgKan(28.2).turnWidth<.25,'pivot must be visually smoothed');
assert.ok(mgKan(28.9).packing,'start pickup after the turn');
assert.ok(mgKan(31.2).packing,'keep a continuous pickup pose while switching bags');
assert.equal(mgKan(37.9).face,-1,'turn toward the family only after putting away the bags');
console.log('Mg Kan two-bag hand contact, wrist continuity and smooth hut pivot: OK.');
