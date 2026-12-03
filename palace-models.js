// Load the palace's skinned glTF characters. Each asset carries its rest pose,
// joint weights, indexed geometry, and one self-contained costume material.
const PalaceModels = (() => {
  const loaded = new Map();
  const ids = document.currentScript?.dataset.cast?.split(',') || ['palace-guard','patrol','escort','saw-speaking','mother','maya','kan','pone-nar','saw-reading','saw-throne'];
  // The three woodcutters were built with one sandal in SIDE profile and
  // the other painted directly toward the camera. Rotating their shallow 3D
  // bodies cannot change the direction painted into that front-view sandal.
  // Reuse the existing side-profile sandal for the second foot, extending its
  // geometry toward the bridge. This changes only wood-work-* GLBs in memory.
  function fixWoodcutterSideFoot(id,data,coords,uv,bones,weights) {
    if (!/^wood-work-(?:general|tint|pyae)$/.test(id)) return false;
    const names=data.skins[0].joints.map(i=>data.nodes[i].name);
    const near=names.indexOf('nearFoot'), far=names.indexOf('farFoot');
    if(near<0||far<0) return false;
    const bounds=()=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],ids:[]});
    const footNear=bounds(), footFar=bounds();
    const count=coords.length/3;
    for(let i=0;i<count;i++) {
      let best=-1,level=-1;
      for(let k=0;k<4;k++) if(weights[4*i+k]>level){level=weights[4*i+k];best=bones[4*i+k];}
      const info=best===near?footNear:best===far?footFar:null;
      if(!info)continue;
      info.ids.push(i);
      const values=[coords[3*i],uv[2*i],uv[2*i+1]];
      for(let k=0;k<3;k++){
        info.min[k]=Math.min(info.min[k],values[k]);
        info.max[k]=Math.max(info.max[k],values[k]);
      }
    }
    if(footNear.ids.length<20||footFar.ids.length<20) return false;
    const nearWidth=footNear.max[0]-footNear.min[0];
    const srcUVWidth=footNear.max[1]-footNear.min[1],srcUVHeight=footNear.max[2]-footNear.min[2];
    const farWidth=footFar.max[0]-footFar.min[0];
    if(Math.min(nearWidth,srcUVWidth,srcUVHeight,farWidth)<.0001)return false;
    const [width,height]=data.extras.size;
    const pivotLocal=(foot)=>data.extras.pivots[foot][0]/height-width/(2*height);
    const nearPivot=pivotLocal('nearFoot'),farPivot=pivotLocal('farFoot');
    const clamp01=t=>Math.max(0,Math.min(1,t));
    // Only the original camera-facing *nearFoot* island is remapped. Keep
    // both shins, ankles, body, and the original side-profile farFoot intact.
    for(const i of footNear.ids) {
      const x=clamp01((coords[3*i]-footNear.min[0])/nearWidth);
      const u=clamp01((uv[2*i]-footNear.min[1])/srcUVWidth);
      const v=clamp01((uv[2*i+1]-footNear.min[2])/srcUVHeight);
      coords[3*i]=nearPivot+(footFar.min[0]-farPivot)+x*farWidth;
      uv[2*i]=footFar.min[1]+u*(footFar.max[1]-footFar.min[1]);
      uv[2*i+1]=footFar.min[2]+v*(footFar.max[2]-footFar.min[2]);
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
