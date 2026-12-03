// Load the palace's skinned glTF characters. Each asset carries its rest pose,
// joint weights, indexed geometry, and one self-contained costume material.
const PalaceModels = (() => {
  const loaded = new Map();
  const ids = document.currentScript?.dataset.cast?.split(',') || ['palace-guard','patrol','escort','saw-speaking','mother','maya','kan','pone-nar','saw-reading','saw-throne'];
  // Original woodcutting art has one calf and sandal painted front-on and
  // the other painted as a side view. The GLBs are shallow, so body yaw alone
  // cannot rotate those painted views. Use the existing profile shin+shoe on
  // BOTH legs while walking toward the bridge. Leave every other mesh alone.
  function fixWoodcutterSideFoot(id,data,coords,uv,bones,weights) {
    if (!/^wood-work-(?:general|tint|pyae)$/.test(id)) return false;
    const names=data.skins[0].joints.map(i=>data.nodes[i].name);
    const clamp01=t=>Math.max(0,Math.min(1,t));
    const stats=()=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],ids:[]});
    const groups=Object.create(null);
    for(const name of ['nearShin','farShin','nearFoot','farFoot'])groups[name]=stats();
    for(let i=0;i<coords.length/3;i++) {
      let best=0;
      for(let k=1;k<4;k++)if(weights[4*i+k]>weights[4*i+best])best=k;
      const info=groups[names[bones[4*i+best]]];
      if(!info)continue;
      info.ids.push(i);
      const values=[coords[3*i],uv[2*i],uv[2*i+1]];
      for(let k=0;k<3;k++){
        info.min[k]=Math.min(info.min[k],values[k]);
        info.max[k]=Math.max(info.max[k],values[k]);
      }
    }
    const pairs=[['nearShin','farShin'],['nearFoot','farFoot']];
    // Validate BOTH pairs before touching the skinned GLB, to avoid partial edits.
    for(const [nearName,farName] of pairs){
      const near=groups[nearName],far=groups[farName];
      if(near.ids.length<16||far.ids.length<16)return false;
      if(Math.min(near.max[0]-near.min[0],near.max[1]-near.min[1],
        near.max[2]-near.min[2],far.max[0]-far.min[0])<.0001)return false;
    }
    const [width,height]=data.extras.size;
    const pivotLocal=name=>data.extras.pivots[name][0]/height-width/(2*height);
    for(const [nearName,farName] of pairs) {
      const near=groups[nearName],far=groups[farName];
      const originalWidth=near.max[0]-near.min[0];
      const nearU=near.max[1]-near.min[1],nearV=near.max[2]-near.min[2];
      const farWidth=far.max[0]-far.min[0];
      const nearPivot=pivotLocal(nearName),farPivot=pivotLocal(farName);
      for(const i of near.ids) {
        const x=clamp01((coords[3*i]-near.min[0])/originalWidth);
        const u=clamp01((uv[2*i]-near.min[1])/nearU);
        const v=clamp01((uv[2*i+1]-near.min[2])/nearV);
        // Retain this leg's own joint and walk phase, but give its actual
        // textured triangles the profile geometry and existing side-view art.
        coords[3*i]=nearPivot+(far.min[0]-farPivot)+x*farWidth;
        uv[2*i]=far.min[1]+u*(far.max[1]-far.min[1]);
        uv[2*i+1]=far.min[2]+v*(far.max[2]-far.min[2]);
      }
    }
    return true;
  }

  async function load(id) {
    const folder = /^(wood-|trail-)/.test(id) ? 'village-opening' : 'palace-models';
    const version = /^(patrol|trail-guard|trail-fright)$/.test(id) ? 'fuller-trousers'
      : id.startsWith('wood-') ? 'village-strides'
      : ['saw-speaking','escort'].includes(id) ? 'quiet-steps' : 'natural-stance';
    const response = await fetch('assets/game/'+folder+'/'+id+'.glb?v='+version);
    if (!response.ok) throw new Error('Could not load '+id);
    const file = await response.arrayBuffer(), header = new DataView(file);
    const jsonBytes = header.getUint32(12,true);
    const data = JSON.parse(new TextDecoder().decode(new Uint8Array(file,20,jsonBytes)));
    const offset = 28+jsonBytes;
    const view = i => data.bufferViews[i];
    function attribute(i, Type, size) {
      const field = data.accessors[i], bytes = view(field.bufferView);
      return new Type(file,offset+(bytes.byteOffset||0)+(field.byteOffset||0),field.count*size);
    }
    const prim = data.meshes[0].primitives[0], a = prim.attributes;
    const coords = attribute(a.POSITION,Float32Array,3), uv = attribute(a.TEXCOORD_0,Float32Array,2);
    const bones = attribute(a.JOINTS_0,Uint8Array,4), weights = attribute(a.WEIGHTS_0,Float32Array,4);
    fixWoodcutterSideFoot(id,data,coords,uv,bones,weights);
    const imageData = view(data.images[0].bufferView);
    const bytes = new Uint8Array(file,offset+imageData.byteOffset,imageData.byteLength);
    const image = new Image(), objectUrl = URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
    try { image.src = objectUrl; await image.decode(); } finally { URL.revokeObjectURL(objectUrl); }
    const canvas = document.createElement('canvas');
    canvas.width=image.width; canvas.height=image.height;
    const ctx = canvas.getContext('2d',{willReadFrequently:true}); ctx.drawImage(image,0,0);
    const [width,height] = data.extras.size, count = coords.length/3;
    const mesh = {vertices:new Float32Array(count*3), projected:new Float32Array(count*5),
      w:image.width,h:image.height, sx:0,sy:0, texture:canvas,
      pixels:new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer),
      indices:attribute(prim.indices,Uint16Array,1)};
    for(let i=0;i<count;i++) {
      mesh.vertices[3*i]=width/2+coords[3*i]*height;
      mesh.vertices[3*i+1]=height-coords[3*i+1]*height;
      mesh.vertices[3*i+2]=coords[3*i+2]*height;
      mesh.projected[5*i+3]=uv[2*i]*image.width-.5;
      mesh.projected[5*i+4]=uv[2*i+1]*image.height-.5;
    }
    loaded.set(id,{id,mesh,width,height,bones,weights,packing:data.extras.packing,joints:data.extras.pivots,
      names:data.skins[0].joints.map(i=>data.nodes[i].name)});
  }
  const ready = Promise.allSettled(ids.map(load));
  return {ready,get:id=>loaded.get(id)};
})();
