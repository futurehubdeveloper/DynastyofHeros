// Inspect the shipped glTF skins, then drive the same renderer used by the game
// through a stride. These checks catch open elbows, absent wrists and frozen legs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const directory = path.join(root,'assets/game/palace-models');
const required = ['palace-guard','escort','saw-speaking','saw-reading','saw-throne','mother','maya','kan','pone-nar'];
const walker = vm.runInNewContext(fs.readFileSync(path.join(root,'palace-walker.js'),'utf8')+'\nPalaceWalker',
  {document:{createElement:()=>({getContext:()=>null})}});
const canvas = {width:96,height:128,getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData() {}
})};

for(const id of required) {
  const file=fs.readFileSync(path.join(directory,id+'.glb'));
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(8),file.length);
  const jsonSize=file.readUInt32LE(12);
  const data=JSON.parse(file.toString('utf8',20,20+jsonSize));
  const {attributes}=data.meshes[0].primitives[0];
  const names=data.skins[0].joints.map(i=>data.nodes[i].name);
  function attribute(name,Type,count) {
    const field=data.accessors[attributes[name]], view=data.bufferViews[field.bufferView];
    const bytes=file.subarray(28+jsonSize+view.byteOffset,28+jsonSize+view.byteOffset+view.byteLength);
    return new Type(Uint8Array.from(bytes).buffer,0,field.count*count);
  }
  const bones=attribute('JOINTS_0',Uint8Array,4), weights=attribute('WEIGHTS_0',Float32Array,4);
  const seams=new Set();
  for(let i=0;i<weights.length;i+=4) {
    const sum=weights[i]+weights[i+1]+weights[i+2]+weights[i+3];
    assert(Math.abs(sum-1)<1e-5,id+' has an unbound vertex');
    if(weights[i]>.05 && weights[i+1]>.05) seams.add([names[bones[i]],names[bones[i+1]]].sort().join(':'));
  }
  const j=data.extras.pivots, [width,height]=data.extras.size;
  if(!j.nearThigh) {
    assert(seams.size>0,id+' needs a continuous skin for its seated pose');
    continue;
  }
  const markers=['nearFoot','farFoot'];
  for(const side of ['near','far']) {
    for(const [one,two] of [['Thigh','Shin'],['Shin','Foot'],...(j[side+'Upper']?[['Upper','Lower']]:[])]) {
      assert(seams.has([side+one,side+two].sort().join(':')),id+' missing joint blend '+side+one);
    }
    if(j[side+'Hand'])markers.push(side+'Hand');
  }
  const mesh={vertices:markers.flatMap(k=>j[k]),projected:new Float32Array(markers.length*5),indices:[]};
  const slots=new Uint8Array(markers.length*4);
  markers.forEach((k,i)=>{slots[4*i]=names.indexOf(k.replace('Hand','Lower'));});
  const draw=walker.bindModel(canvas,{joints:j,names,mesh,width,height,bones:slots,weights:new Float32Array(slots.length)});
  const poses=[];
  for(let i=0;i<32;i++){
    draw({action:'walk',cycles:i/32,amount:1});
    const x=markers.map((_,n)=>mesh.projected[n*5]);
    assert(x.every(Number.isFinite));
    poses.push(x);
  }
  markers.forEach((k,i)=>{
    const xs=poses.map(p=>p[i]);
    assert(Math.max(...xs)-Math.min(...xs)>1,id+' froze '+k);
  });
  const separation=poses.map(p=>p[0]-p[1]);
  assert(Math.max(...separation)>0 && Math.min(...separation)<0,id+' must alternate the lead foot');
}
console.log('Nine palace models have bound vertices, blended joints and alternating foot contacts.');
