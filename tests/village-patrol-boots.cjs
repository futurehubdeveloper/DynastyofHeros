// A glove or a toe in the spear's costume region can look correct at rest
// and then leave the body as soon as the weapon or the other leg moves.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
for (const file of ['palace-models/patrol','village-opening/trail-guard','village-opening/trail-fright']) {
  const glb = fs.readFileSync(path.join(__dirname,'../assets/game',file+'.glb'));
  const jsonSize = glb.readUInt32LE(12);
  const data = JSON.parse(glb.toString('utf8',20,20+jsonSize));
  const attributes = data.meshes[0].primitives[0].attributes;
  const names = data.skins[0].joints.map(i=>data.nodes[i].name);
  function values(key,Type,size) {
    const attr=data.accessors[attributes[key]],view=data.bufferViews[attr.bufferView];
    const bytes=glb.subarray(28+jsonSize+view.byteOffset,28+jsonSize+view.byteOffset+view.byteLength);
    return new Type(Uint8Array.from(bytes).buffer,0,attr.count*size);
  }
  const pos=values('POSITION',Float32Array,3), joints=values('JOINTS_0',Uint8Array,4), weights=values('WEIGHTS_0',Float32Array,4);
  const [w,h]=data.extras.size;
  const toes={nearFoot:0,farFoot:0};
  for(let i=0;i<pos.length/3;i++){
    const x=pos[i*3]*h+w/2,y=h-pos[i*3+1]*h;
    if(y<h*.936)continue;
    for(let slot=0;slot<4;slot++){
      const bone=names[joints[i*4+slot]];
      if(weights[i*4+slot]>.8 && Object.hasOwn(toes,bone)){
        if(x-data.extras.pivots[bone][0]>h*.055)toes[bone]++;
      }
      if(bone==='weapon' && weights[i*4+slot]>.5)assert(x<=166-(y-440)*.195,file+' toe still follows the spear');
    }
  }
  assert(toes.nearFoot>=8 && toes.farFoot>=8,file+' needs a complete toe on each foot');
}
console.log('Both royal boots are bound to their own legs in every village guard costume.');
