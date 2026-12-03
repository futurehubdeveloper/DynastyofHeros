// The woodcutters' original glTF atlases contain one side-view sandal and
// one camera-facing sandal. This regression tests the real source GLBs
// and ensures the latter is remapped onto the actual side-view shoe.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const modelsSource=fs.readFileSync(path.join(root,'palace-models.js'),'utf8');
const oldReturn='return {ready,get:id=>loaded.get(id)};';
const newReturn='return {ready,get:id=>loaded.get(id),fixFootForTest:fixWoodcutterSideFoot};';
assert.ok(modelsSource.includes(oldReturn));
const models=vm.runInNewContext(modelsSource.replace(oldReturn,newReturn)+'\nPalaceModels',{
  document:{currentScript:{dataset:{cast:''}}},
  fetch:async()=>{throw new Error('source-only unit test')}
});
assert.equal(typeof models.fixFootForTest,'function');

function modelData(file) {
  const bytes=fs.readFileSync(file);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  const jsonLength=bytes.readUInt32LE(12);
  const json=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
  const bin=28+jsonLength,attrib=json.meshes[0].primitives[0].attributes;
  const read=(id,component)=> {
    const a=json.accessors[id],v=json.bufferViews[a.bufferView];
    const offset=bin+v.byteOffset+(a.byteOffset||0);
    const count=a.count*({VEC2:2,VEC3:3,VEC4:4,SCALAR:1}[a.type]);
    const result=component===5121?new Uint8Array(count):new Float32Array(count);
    for(let i=0;i<count;i++) result[i]=component===5121?
      bytes.readUInt8(offset+i):bytes.readFloatLE(offset+4*i);
    return result;
  };
  return {json,coords:read(attrib.POSITION,5126),uv:read(attrib.TEXCOORD_0,5126),
    bones:read(attrib.JOINTS_0,5121),weights:read(attrib.WEIGHTS_0,5126)};
}
function boneGroup(data,which){
 const names=data.json.skins[0].joints.map(j=>data.json.nodes[j].name);
 const index=names.indexOf(which),ids=[];
 for(let i=0;i<data.coords.length/3;i++){
   let strongest=0;
   for(let k=1;k<4;k++)if(data.weights[4*i+k]>data.weights[4*i+strongest])strongest=k;
   if(data.bones[4*i+strongest]===index)ids.push(i);
 }
 return ids;
}
const range=(array,indices,step,off=0)=>[Math.min(...indices.map(i=>array[step*i+off])),
  Math.max(...indices.map(i=>array[step*i+off]))];
const close=(a,b,eps=.000005)=>Math.abs(a-b)<eps;

for(const who of ['general','tint','pyae']){
 const file=path.join(root,'assets/game/village-opening/wood-work-'+who+'.glb');
 const model=modelData(file),near=boneGroup(model,'nearFoot'),far=boneGroup(model,'farFoot');
 const nearShin=boneGroup(model,'nearShin'),farShin=boneGroup(model,'farShin');
 assert.ok(near.length>65 && far.length>75,'model must contain both original sandal artworks');
 const oldCoords=model.coords.slice(),oldUV=model.uv.slice();
 const farRange=range(model.coords,far,3),farUV=range(model.uv,far,2);
 const frontRange=range(model.coords,near,3),frontUV=range(model.uv,near,2);
 assert.ok(farRange[1]-farRange[0]>frontRange[1]-frontRange[0],
   'the existing far-foot sandal must be the wide, side-view reference: '+who);
 assert.equal(models.fixFootForTest('wood-work-'+who,model.json,
   model.coords,model.uv,model.bones,model.weights),true);
 const after=range(model.coords,near,3),newUV=range(model.uv,near,2);
 assert.ok((after[1]-after[0]) > (frontRange[1]-frontRange[0])*1.25,
   who+': front-facing sandal must extend into a side-profile toe');
 assert.ok(close(after[1]-after[0],farRange[1]-farRange[0],.00001),
   who+': repaired foot should match the profile-sandal silhouette width');
 assert.ok(close(newUV[0],farUV[0])&&close(newUV[1],farUV[1]),
   who+': replace the original frontal shoe texture with side-view artwork');
 assert.ok(!close(newUV[0],frontUV[0]),
   who+': near-foot UVs must no longer select the front-facing sandal');
 const shinUVBefore=range(oldUV,nearShin,2),sideShinUV=range(oldUV,farShin,2);
 const shinUVAfter=range(model.uv,nearShin,2);
 assert.ok(close(shinUVAfter[0],sideShinUV[0]) && close(shinUVAfter[1],sideShinUV[1]),
    who+': front-facing shin needs side-profile texture too');
 assert.ok(!close(shinUVAfter[0],shinUVBefore[0]),who+': original front-facing shin art must be replaced');
 for(const i of [...far,...farShin]){
   assert.ok(close(model.coords[i*3],oldCoords[i*3]),
     who+': preserve the original side-view foot geometry');
   assert.ok(close(model.uv[i*2],oldUV[i*2]),
     who+': preserve the original side-view texture');
 }
 const other=new Set([...near,...far,...nearShin,...farShin]);
 for(let i=0;i<model.coords.length/3;i++)if(!other.has(i)) {
   assert.ok(close(model.coords[3*i],oldCoords[3*i]),'keep the original torso, legs and face');
   assert.ok(close(model.uv[2*i],oldUV[2*i]),'keep all non-sandal artwork intact');
 }
 assert.equal(models.fixFootForTest('patrol',model.json,model.coords,model.uv,
   model.bones,model.weights),false,'do not alter palace guards or other models');
 console.log(who+': side-view shin and sandal retarget verified ('+(near.length+nearShin.length)+' front leg vertices).');
}
console.log('Original woodcutter model foot and shin orientation fixes: PASS.');
