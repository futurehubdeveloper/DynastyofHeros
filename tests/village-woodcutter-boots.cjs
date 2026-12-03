// Prevent another destructive cut-body / cut-leg regression.
// We deliberately retain the authored original woodcutter GLB mesh/UVs.
// The shallow original art has mixed shoe views; it cannot be fixed safely by
// reassigning triangles across unrelated skin islands.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const repo = path.resolve(__dirname,'..');
const loader = fs.readFileSync(path.join(repo,'palace-models.js'),'utf8');
assert.ok(!loader.includes('fixWoodcutterSideFoot'), 'No direct mutation of skinned shoe/shin mesh or UVs');
assert.ok(loader.includes('mesh.vertices[3*i]'), 'Load original GLB positions');
assert.ok(loader.includes('mesh.projected[5*i+3]=uv[2*i]'), 'Load original GLB texture coordinates');
for(const id of ['general','tint','pyae']){
  const file=path.join(repo,'assets/game/village-opening/wood-work-'+id+'.glb');
  const buf=fs.readFileSync(file);
  assert.equal(buf.toString('ascii',0,4),'glTF');
  const length=buf.readUInt32LE(12),data=JSON.parse(buf.toString('utf8',20,20+length));
  const names=data.skins[0].joints.map(i=>data.nodes[i].name);
  for(const part of ['nearThigh','nearShin','nearFoot','farThigh','farShin','farFoot']){
    assert.ok(names.includes(part),id+' preserves joint '+part);
  }
  assert.ok(data.meshes[0].primitives[0].attributes.TEXCOORD_0!==undefined, 'Texture atlas intact');
  assert.ok(data.meshes[0].primitives[0].attributes.WEIGHTS_0!==undefined, 'Original joint weights intact');
  assert.ok(data.images.length>0, 'Original painted costumes preserved');
  console.log(id+': original mesh and body parts kept intact');
}
console.log('Woodcutter model integrity: PASS');
