// A rigid-jointed 3D model. The costume atlas supplies the skin of each closed
// mesh. Its skeleton, foot contacts and spear grip are evaluated on the game clock.
const PalaceWalker = (() => {
  const sides = 16;
  const degrees = Math.PI / 180;
  const models = new Map();

  // Reassemble each leg in its rest pose before skinning it. The costume
  // cutouts overlap at the greave and sandal, so rotating them as separate
  // objects draws a second heel underneath the moving foot.
  function legMesh(side, parts, atlas) {
    const pieces=['Thigh','Shin','Foot'].map(part=>parts[side+part]);
    const x=Math.min(...pieces.map(p=>p[4])), y=Math.min(...pieces.map(p=>p[5]));
    const tile=document.createElement('canvas');
    tile.width=Math.max(...pieces.map(p=>p[4]+p[2]))-x;
    tile.height=Math.max(...pieces.map(p=>p[5]+p[3]))-y;
    const ctx=tile.getContext('2d',{willReadFrequently:true});
    for(const [sx,sy,w,h,ox,oy] of pieces) ctx.drawImage(atlas,sx,sy,w,h,ox-x,oy-y,w,h);
    return {tile,x,y};
  }

  function smoothBand(y, center, radius) {
    const t=Math.max(0,Math.min(1,(y-center+radius)/(2*radius)));
    return t*t*(3-2*t);
  }

  function build(id, rig, atlas) {
    const segments = [];
    const [width, height] = rig.size;
    const depth = {
      farThigh:-21, farShin:-21, farFoot:-21, nearThigh:19, nearShin:19, nearFoot:19,
      farUpper:-27, farLower:-27, body:0, head:6, nearUpper:28, nearLower:32, weapon:35, held:40
    };
    // Sample the silhouette at several heights and close the ends. The
    // ring depth gives the shoulders, face and limbs a three-dimensional profile.
    for (const [name, part] of Object.entries(rig.parts)) {
      const leg=/^(near|far)(Thigh|Shin|Foot)$/.exec(name);
      const side=leg && rig.parts[leg[1]+'Shin'] ? leg[1] : null;
      if(side && leg[2]!=='Thigh') continue;
      let [sx,sy,w,h,ox,oy,mirror]=part;
      let tile;
      if(side){
        const merged=legMesh(side,rig.parts,atlas);
        tile=merged.tile;
        sx=0; sy=0; w=tile.width; h=tile.height; ox=merged.x; oy=merged.y;
      }else{
        tile=document.createElement('canvas');
        tile.width=w; tile.height=h;
        const paint=tile.getContext('2d',{willReadFrequently:true});
        if(mirror){paint.translate(w,0);paint.scale(-1,1);}
        paint.drawImage(atlas,sx,sy,w,h,0,0,w,h);
        if(mirror){sx=0;sy=0;}
      }
      const texture=tile.getContext('2d').getImageData(0,0,w,h);
      const pixels=new Uint32Array(texture.data.buffer);
      const vertices=[], indices=[], weights=[];
      const thickness=name==='weapon' ? .52 : name==='body' ? .50 : .75;
      let previous=-1;
      for (let y=0; y<h; y=Math.min(h, y+Math.min(4,Math.max(1,h-1-y)))) {
        let left=w,right=-1;
        for (let x=0; x<w; x++) {
          const inBody=id!=='palace-guard' || name!=='body' || (x+ox>width*.235 && y+oy>height*.28);
          if (inBody && (pixels[y*w+x]>>>24)>100) {left=Math.min(left,x);right=x;}
        }
        if(right<left) continue;
        const mid=(left+right)/2, radius=Math.max(.65,(right-left)/2);
        const row=vertices.length/5;
        if(side){
          const knee=rig.joints[side+'Shin'][1], ankle=rig.joints[side+'Foot'][1];
          const calf=ankle-knee;
          weights.push(smoothBand(y+oy,knee,calf*.24)+smoothBand(y+oy,ankle,calf*.15));
        }
        for(let i=0;i<sides;i++){
          const theta=2*Math.PI*i/sides;
          const x=mid+radius*Math.cos(theta);
          vertices.push(x+ox,y+oy,depth[name]+Math.sin(theta)*radius*thickness,
            Math.min(right,Math.max(left,x)),y);
        }
        if(previous>=0){
          for(let i=0;i<sides;i++){
            const next=(i+1)%sides;
            indices.push(previous+i,previous+next,row+i, row+i,previous+next,row+next);
          }
        } else {
          for(let i=1;i<sides-1;i++) indices.push(row,row+i+1,row+i);
        }
        previous=row;
      }
      for(let i=1;previous>=0 && i<sides-1;i++) indices.push(previous,previous+i,previous+i+1);
      segments.push({name,vertices:new Float32Array(vertices),indices:new Uint16Array(indices),
        projected:new Float32Array(vertices.length),pixels,w,h,sx,sy,side,weights,
        texture:side || mirror ? tile : null});
    }
    const joints={};
    for(const [name,xy] of Object.entries(rig.joints)) joints[name]=[...xy,depth[name]??32];
    return {segments,joints,width,height};
  }

  const identity=[1,0,0,0, 0,1,0,0, 0,0,1,0];
  function joint(parent,pivot,roll=0,yaw=0,pitch=0) {
    const c=Math.cos(roll),s=Math.sin(roll),v=Math.cos(yaw),u=Math.sin(yaw);
    const k=Math.cos(pitch),l=Math.sin(pitch);
    const r=[c*v,c*u*l-s*k,c*u*k+s*l, s*v,s*u*l+c*k,s*u*k-c*l, -u,v*l,v*k];
    const [x,y,z]=pivot, out=[];
    for(let row=0;row<3;row++){
      const p=row*4, a=parent[p],b=parent[p+1],d=parent[p+2];
      for(let j=0;j<3;j++) out[p+j]=a*r[j]+b*r[3+j]+d*r[6+j];
      out[p+3]=parent[p+3]+(a-out[p])*x+(b-out[p+1])*y+(d-out[p+2])*z;
    }
    return out;
  }
  // Phase, thigh rotation, knee flexion and ankle rotation in degrees.
  // The ankle is local to the shin: after toe-off the whole boot pitches
  // forward with the calf, then unrolls to meet the floor at contact.
  const strides=[
    [0,-24,18,-3], [.12,-17,25,-8], [.26,0,13,-12], [.38,16,13,-5],
    [.48,24,29,6], [.58,13,51,8], [.68,-6,60,5], [.78,-26,54,-1],
    [.89,-32,33,-7], [1,-24,18,-3]
  ];
  function legPose(phase){
    const end=strides.findIndex(row=>row[0]>phase);
    const a=strides[end-1], b=strides[end], span=b[0]-a[0];
    const t=(phase-a[0])/span, t2=t*t, t3=t*t2;
    const previous=end===1 ? strides.at(-2) : strides[end-2];
    const next=end===strides.length-1 ? strides[1] : strides[end+1];
    const previousSpan=(a[0]-previous[0]+1)%1, nextSpan=(next[0]-b[0]+1)%1;
    // Monotone cubic tangents ease through toe-off without overshooting a joint limit.
    const tangent=(l,r)=>l*r>0 ? 2*l*r/(l+r) : 0;
    return [1,2,3].map(j=>{
      const slope=(b[j]-a[j])/span;
      const entry=tangent((a[j]-previous[j])/previousSpan,slope);
      const exit=tangent(slope,(next[j]-b[j])/nextSpan);
      return ((2*t3-3*t2+1)*a[j]+(t3-2*t2+t)*span*entry
        +(-2*t3+3*t2)*b[j]+(t3-t2)*span*exit)*degrees;
    });
  }
  function bones(j,pose,id) {
    const running=pose.action==='run';
    const rate=pose.amount*(running ? 1 : id==='maya' ? .56 : .76), phase=pose.cycles%1, swing=Math.cos(2*Math.PI*phase);
    const hip=joint(identity,j.body,0,rate*swing*.16);
    const body=joint(hip,j.body,rate*(running ? .23 : .065),-rate*swing*.22);
    const nod=pose.action==='speak' ? .035*Math.sin(pose.seconds*3.5) : 0;
    const result={body,head:joint(body,j.head,-rate*.17+nod,rate*.12)};
    if(j.held) result.held=joint(body,j.held,-rate*.04);
    for (const side of ['far','near']) {
      const near=side==='near', offset=near?0:.5, sign=near?1:-1;
      const [upper,bend,ankle]=legPose((phase+offset)%1);
      const crouch=pose.rise || 0;
      const thigh=side+'Thigh',shin=side+'Shin',foot=side+'Foot';
      result[thigh]=joint(hip,j[thigh],rate*upper-crouch*.92,0,rate*.09*sign);
      result[shin]=joint(result[thigh],j[shin],rate*bend+crouch*1.64);
      result[foot]=joint(result[shin],j[foot],rate*ankle-crouch*.72);
      const arm=side+'Upper',forearm=side+'Lower';
      if(!j[arm]) continue;
      const shoulder=near && j.weapon ? rate*(.1+.3*swing) : rate*(.78*sign*swing-.1);
      const elbow=near && j.weapon ? -rate*.78 : -rate*((running ? .9 : .37)-.26*sign*swing);
      result[arm]=joint(body,j[arm],shoulder,0,rate*.13*sign);
      result[forearm]=joint(result[arm],j[forearm],elbow);
      if(near && j.weapon){
        // Cancel arm rotation around the hand, allowing the shaft to trail at
        // running speed without breaking contact between the spear and fingers.
        result.weapon=joint(result[forearm],j.nearHand,rate*((id==='patrol' ? -.16 : -.47)+.12*swing)-shoulder-elbow-rate*.23);
      }
    }
    return result;
  }

  // Orthographic, depth-tested textured triangles. This small software renderer
  // also works on phones where a WebGL context is unavailable.
  function triangle(mesh,i,j,k,target,zbuffer,W,H){
    const v=mesh.projected, a=5*i,b=5*j,c=5*k;
    const x=v[a],y=v[a+1], bx=v[b]-x,by=v[b+1]-y,cx=v[c]-x,cy=v[c+1]-y;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<.014) return;
    const minX=Math.max(0,Math.floor(Math.min(x,v[b],v[c]))),maxX=Math.min(W-1,Math.ceil(Math.max(x,v[b],v[c])));
    const minY=Math.max(0,Math.floor(Math.min(y,v[b+1],v[c+1]))),maxY=Math.min(H-1,Math.ceil(Math.max(y,v[b+1],v[c+1])));
    const inv=1/det, dx1=cy*inv,dx2=-by*inv;
    const z0=v[a+2],z1=v[b+2]-z0,z2=v[c+2]-z0;
    const u0=v[a+3],u1=v[b+3]-u0,u2=v[c+3]-u0,v0=v[a+4],v1=v[b+4]-v0,v2=v[c+4]-v0;
    for(let py=minY;py<=maxY;py++){
      const dy=py+.5-y, dx=minX+.5-x;
      let t=(dx*cy-dy*cx)*inv, s=(bx*dy-by*dx)*inv;
      for(let px=minX;px<=maxX;px++,t+=dx1,s+=dx2){
        if(t<-.0001 || s<-.0001 || t+s>1.0001) continue;
        const at=py*W+px, z=z0+t*z1+s*z2;
        if(z<=zbuffer[at]) continue;
        const color=mesh.pixels[Math.round(v0+t*v1+s*v2)*mesh.w+Math.round(u0+t*u1+s*u2)];
        if((color>>>24)<95) continue;
        zbuffer[at]=z;target[at]=color;
      }
    }
  }
  // All actors share one graphics context. On devices with GPU acceleration the
  // depth buffer and texture sampling run on the GPU, including group exits.
  let gpu;
  function graphics(atlas) {
    const surface=document.createElement('canvas');
    surface.width=720; surface.height=540;
    const gl=surface.getContext('webgl',{alpha:true,depth:true,antialias:true,premultipliedAlpha:false});
    if(!gl || !gl.createShader) return null;
    const program=gl.createProgram();
    const shader=(kind,source)=>{
      const compiled=gl.createShader(kind);
      gl.shaderSource(compiled,source);gl.compileShader(compiled);
      gl.attachShader(program,compiled);
    };
    shader(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec2 uv;uniform vec2 screen,origin,textureSize;varying vec2 tex;void main(){gl_Position=vec4(p.x*2./screen.x-1.,1.-p.y*2./screen.y,-p.z/512.,1.);tex=(origin+uv+.5)/textureSize;}');
    shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 tex;uniform sampler2D skin;void main(){vec4 c=texture2D(skin,tex);if(c.a<.38)discard;gl_FragColor=c;}');
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    gl.useProgram(program); gl.enable(gl.DEPTH_TEST);
    function upload(source) {
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      return tex;
    }
    const atlasTexture=upload(atlas);
    const pos=gl.getAttribLocation(program,'p'),uv=gl.getAttribLocation(program,'uv');
    gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(uv);
    const screen=gl.getUniformLocation(program,'screen'),origin=gl.getUniformLocation(program,'origin');
    const textureSize=gl.getUniformLocation(program,'textureSize');
    const buffers=new WeakMap();
    return {draw(ctx,W,H,meshes){
      if(gl.isContextLost() || W>surface.width || H>surface.height)return false;
      gl.viewport(0,surface.height-H,W,H);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(screen,W,H);
      for(const mesh of meshes){
        let pair=buffers.get(mesh);
        if(!pair){
          pair=[gl.createBuffer(),gl.createBuffer(),mesh.texture ? upload(mesh.texture) : atlasTexture];buffers.set(mesh,pair);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pair[1]);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
        }
        gl.bindTexture(gl.TEXTURE_2D,pair[2]);
        gl.uniform2f(textureSize,mesh.texture ? mesh.w : atlas.naturalWidth,mesh.texture ? mesh.h : atlas.naturalHeight);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pair[1]);gl.bindBuffer(gl.ARRAY_BUFFER,pair[0]);
        gl.bufferData(gl.ARRAY_BUFFER,mesh.projected,gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(pos,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,20,12);
        gl.uniform2f(origin,mesh.sx,mesh.sy);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
      }
      ctx.clearRect(0,0,W,H);ctx.drawImage(surface,0,0,W,H,0,0,W,H);
      return true;
    }};
  }

  function bind(canvas,id,rig,atlas) {
    if(gpu===undefined) gpu=graphics(atlas);
    if (!models.has(id)) models.set(id,build(id,rig,atlas));
    const model=models.get(id);
    const ctx=canvas.getContext('2d'), W=canvas.width,H=canvas.height;
    const frame=ctx.createImageData(W,H),target=new Uint32Array(frame.data.buffer);
    const zbuffer=new Float32Array(W*H);
    const scale=H/(1.4*model.height);
    const ground=H/2+model.height*scale/2;
    return pose=>{
      const transforms=bones(model.joints,pose,id);
      let lowest=-Infinity;
      for(const mesh of model.segments){
        let m=transforms[mesh.name];
        const v=mesh.vertices,p=mesh.projected;
        const leg=mesh.side && ['Thigh','Shin','Foot'].map(part=>transforms[mesh.side+part]);
        const blended=leg && new Float64Array(12);
        for(let i=0;i<v.length;i+=5){
          // Every point on a cross-section shares the same skin weights.
          if(leg && i%(5*sides)===0){
            const weight=mesh.weights[i/(5*sides)];
            const section=weight<1 ? 0 : 1, mix=weight-section;
            const a=leg[section],b=leg[section+1];
            for(let n=0;n<12;n++) blended[n]=a[n]+(b[n]-a[n])*mix;
            m=blended;
          }
          const x=v[i],y=v[i+1],z=v[i+2];
          let px=m[0]*x+m[1]*y+m[2]*z+m[3];
          let py=m[4]*x+m[5]*y+m[6]*z+m[7];
          let pz=m[8]*x+m[9]*y+m[10]*z+m[11];
          // A long wrap follows its wearer's thighs and ankles. Blend the
          // front and back edges over the width of the hem to keep one garment.
          if(mesh.name==='body' && !rig.parts.nearShin && y>model.joints.body[1]){
            const hip=model.joints.body[1], ankle=model.joints.nearFoot[1];
            const weight=Math.min(1,(y-hip)/(ankle-hip));
            const across=Math.min(1,Math.max(0,(x/model.width-.32)/.38));
            const a=transforms.nearShin,b=transforms.farShin;
            const offset=(row)=>{
              const d=row*4,ax=a[d]*x+a[d+1]*y+a[d+2]*z+a[d+3],bx=b[d]*x+b[d+1]*y+b[d+2]*z+b[d+3];
              return ax+(bx-ax)*across;
            };
            px+=(offset(0)-px)*weight;
            py+=(offset(1)-py)*weight;
            pz+=(offset(2)-pz)*weight;
          }
          p[i]=W/2+scale*(px-model.width/2);
          p[i+1]=ground+scale*(py-model.height);
          p[i+2]=pz;
          p[i+3]=v[i+3];p[i+4]=v[i+4];
          if(leg || mesh.name.endsWith('Foot')) lowest=Math.max(lowest,p[i+1]);
        }
      }
      const running=pose.action==='run';
      const air=running ? Math.max(0,Math.cos(4*Math.PI*(pose.cycles-.47)))**2 : 0;
      const dy=ground-lowest-pose.amount*air*model.height*scale*.018;
      for(const mesh of model.segments){
        for(let i=1;i<mesh.projected.length;i+=5)mesh.projected[i]+=dy;
      }
      if(gpu?.draw(ctx,W,H,model.segments)) return;
      target.fill(0);zbuffer.fill(-Infinity);
      for(const mesh of model.segments){
        const indices=mesh.indices;
        for(let i=0;i<indices.length;i+=3)triangle(mesh,indices[i],indices[i+1],indices[i+2],target,zbuffer,W,H);
      }
      ctx.putImageData(frame,0,0);
    };
  }
  function strideLength(j,h,gait) {
    const run=gait==='run';
    if(!j?.nearThigh) return .63;
    const length=side=>{
      const hip=j[side+'Thigh'], knee=j[side+'Shin'], ankle=j[side+'Foot'];
      return Math.hypot(knee[0]-hip[0],knee[1]-hip[1])+Math.hypot(ankle[0]-knee[0],ankle[1]-knee[1]);
    };
    return Math.min(run ? .64 : .51,(length('near')+length('far'))/(2*h)*(run ? 1.60 : 1.35));
  }
  // Feet trace a support phase at map speed, then clear the ground on return.
  // Solve each leg to its ankle target so the two strides have equal reach.
  function modelPose(model, pose) {
    const j=model.joints, h=model.height, amount=pose.amount||0, phase=(pose.cycles||0)%1;
    const run=pose.action==='run', t=pose.seconds||0, rise=pose.rise||0;
    const step=Math.cos(2*Math.PI*phase), arms=pose.action==='throw' || pose.throwProgress!==undefined;
    const carrying=!!j.held && !!j.nearThigh;
    const villageGait=/^(wood-|patrol$|trail-(guard|fright)$)/.test(model.id || '');
    const woodWalk=(model.id||'').startsWith('wood-work-') && !run;
    const patrolWalk=/^(patrol|trail-guard|trail-fright|palace-guard)$/.test(model.id) && pose.action==='walk';
    const soldierRun=run && /^(patrol|trail-fright|palace-guard)$/.test(model.id);
    const militaryWalk=patrolWalk && model.id!=='patrol';
    // The armed guards keep their spears near the chest, not on the ground.
    const royalCarry=/^(patrol|palace-guard)$/.test(model.id) && !run && ['walk','speak','listen'].includes(pose.action);
    const chest=amount*(carrying ? .015 : soldierRun ? .045 : run ? .075 : royalCarry ? .052 : militaryWalk ? .018 : woodWalk ? .022 : .030), talking=['speak','guide','command','plead'].includes(pose.action);
    const hip=identity.slice();
    // The supporting leg extends as the body passes over it. A constant
    // downward offset here crouches the entire cast, even at mid-stance.
    const stride=strideLength(j,h,pose.action);
    // Carry weight over the supporting foot. The shoulders counter the step,
    // while the head and a held child remain comparatively steady.
    hip[3]=j.nearThigh ? amount*h*(royalCarry ? .002 : militaryWalk ? .003 : carrying ? .004 : .009)*Math.sin(phase*2*Math.PI) : 0;
    const twist=amount*(royalCarry ? .018 : militaryWalk ? .020 : carrying ? .013 : .047)*step;
    const legSpan=j.nearThigh ? j.nearFoot[1]-j.nearThigh[1] : h*.3;
    // Woodcutters carry heavy bundles, but should not stomp or bounce their torsos.
    hip[7]=legSpan*amount*((soldierRun?.012:run?.025:royalCarry?.002:militaryWalk?.0025:woodWalk?.0025:.004)+(soldierRun?.010:run?.025:royalCarry?.0018:militaryWalk?.002:woodWalk?.002:.005)*Math.cos(4*Math.PI*phase))+rise*h*.07;
    const gather=pose.gather||0;
    hip[7]+=gather*h*.21;
    const body=joint(hip,j.body,chest+gather*.90+(pose.action==='bow'?.065*Math.sin(Math.min(1,t)*Math.PI/2):0),twist);
    const b={pelvis:hip,body,head:joint(body,j.head,-chest*.7-gather*.17+(talking?.018*Math.sin(3*t):0),-twist*.78)};
    if(j.held) b.held=joint(body,j.held,.012*amount*Math.cos(4*Math.PI*phase));
    if(!j.nearThigh) {
      const read=pose.action==='read', react=pose.action==='react' || pose.action==='call';
      const settle=pose.acting===false ? 0 : 1-Math.exp(-3*t);
      b.head=joint(body,j.head,settle*(read ? .028*Math.sin(t*1.6) : react ? -.095 : talking ? .023*Math.sin(t*3):0));
      if(j.held)b.held=joint(body,j.held,settle*(read ? .02*Math.sin(t*1.6+.5) : react ? .065 : 0));
      if(j.nearUpper) {
        const tug=pose.action==='adjust-pasoe' ? .07*Math.cos(t*Math.PI) : 0;
        b.nearUpper=joint(body,j.nearUpper,talking ? -.035*settle : -tug*.5);
        b.nearLower=joint(b.nearUpper,j.nearLower,talking ? -.07*settle : tug);
      }
      if(pose.action==='pack' && model.packing) {
        // Solve the boy's empty hand to a tie, lift it over the satchel rim,
        // then lower his fingers through the opening to release the bundle.
        const {ties,lip}=model.packing, start=ties[pose.bundle||0];
        const lift=Math.max(0,Math.min(1,pose.pack||0)), crest=.69;
        const high=[lip[0]+h*.065,lip[1]-h*.07];
        const from=lift<crest?start:high,to=lift<crest?high:lip;
        const u=lift<crest?lift/crest:(lift-crest)/(1-crest);
        const target=from.map((v,i)=>v+(to[i]-v)*u);
        const [ax,ay]=j.nearUpper,[ex,ey]=j.nearLower,[wx,wy]=j.nearHand;
        const upperLength=Math.hypot(ex-ax,ey-ay),lowerLength=Math.hypot(wx-ex,wy-ey);
        const dx=target[0]-ax,dy=target[1]-ay;
        const length=Math.max(Math.abs(upperLength-lowerLength)+.01,Math.min(upperLength+lowerLength-.01,Math.hypot(dx,dy)));
        const bend=Math.acos(Math.max(-1,Math.min(1,(upperLength**2+length**2-lowerLength**2)/(2*upperLength*length))));
        const direction=Math.atan2(dy,dx);
        // Keep the carrying elbow on the open side, away from the hand bracing the bag.
        const upper=direction-bend;
        const lower=Math.atan2(length*Math.sin(direction)-upperLength*Math.sin(upper),
                               length*Math.cos(direction)-upperLength*Math.cos(upper));
        // The forearm direction crosses +/-PI as the bag travels over the rim.
        // Directly subtracting atan2 angles caused a near-360-degree flip,
        // which visibly twisted Mg Kan's wrist and turned his arm backwards.
        const shortestTurn=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
        const shoulder=shortestTurn(upper,Math.atan2(ey-ay,ex-ax));
        const forearm=shortestTurn(lower,Math.atan2(wy-ey,wx-ex));
        b.nearUpper=joint(body,j.nearUpper,shoulder);
        b.nearLower=joint(b.nearUpper,j.nearLower,forearm-shoulder);
        // A natural wrist adjusts only slightly instead of counter-rotating
        // the entire forearm and making the fingers point backward.
        const wrist=-Math.max(-.24,Math.min(.24,forearm*.22));
        b.packingPalm=joint(b.nearLower,j.nearHand,wrist);
      }
      return b;
    }
    for(const side of ['near','far']) {
      const near=side==='near', p=(phase+(near?0:.5))%1, support=run?.49:.59;
      const s=Math.max(0,(p-support)/(1-support)), lift=Math.sin(Math.PI*s);
      const ease=s*s*(3-2*s);
      const travel=p<support ? support/2-p : support*(ease-.5);
      const thigh=side+'Thigh',shin=side+'Shin',foot=side+'Foot';
      const [hx,hy]=j[thigh], [kx,ky]=j[shin], [ax,ay]=j[foot];
      const l1=Math.hypot(kx-hx,ky-hy),l2=Math.hypot(ax-kx,ay-ky);
      const center=(j.nearFoot[0]+j.farFoot[0])/2;
      // Ease from the authored three-quarter stance onto two parallel foot
      // tracks. Keep a small perspective offset between left and right.
      // Keep each patrol boot on its own track. Moving both toward the body
      // center caused the awkward crossing-knee shuffle.
      // A guard marches with two distinct, slightly wider boot lanes.
      const track=patrolWalk ? ax+(near?-.010:.010)*h*amount
        : ax+amount*(center-ax)*(villageGait ? .50 : woodWalk ? .22 : .64);
      const stepReach=patrolWalk ? .46 : woodWalk ? .78 : 1;
      const dx=track-hx-hip[3]+h*(travel*stride*amount*stepReach+rise*.038+(near?.08:-.11)*gather);
      const footTrack=villageGait && !near && !patrolWalk ? h*.025*amount : 0;
      const slopeTravel=(pose.slope||0)*h*travel*stride*amount;
      // Reduce the exaggerated raised-knee 'elephant stomp' in the bridge walk.
      let dy=ay-hy-hip[7]-footTrack+slopeTravel-(l1+l2)*(soldierRun?.085:run?.15:patrolWalk?.018:woodWalk?.028:.055)*lift*amount;
      if(patrolWalk && amount) {
        // Controlled 9-20 degree swing knee; eliminate the old 8-34 degree
        // exaggerated step that made soldiers look injured.
        const kneeAngle=(9+11*lift)*Math.PI/180;
        const reachSquared=l1*l1+l2*l2+2*l1*l2*Math.cos(kneeAngle);
        dy+=amount*(Math.sqrt(Math.max(0,reachSquared-dx*dx))-dy);
      }
      const distance=Math.max(Math.abs(l1-l2)+.01,Math.min(l1+l2,Math.hypot(dx,dy)));
      const flex=Math.acos(Math.max(-1,Math.min(1,(l1*l1+distance*distance-l2*l2)/(2*l1*distance))));
      const direction=Math.atan2(dy,dx);
      // A patrol knee should flex on the same side as its rest pose.
      const bendSide=patrolWalk && kx<hx ? 1 : -1;
      const upper=direction+bendSide*flex;
      const lower=Math.atan2(distance*Math.sin(direction)-l1*Math.sin(upper),distance*Math.cos(direction)-l1*Math.cos(upper));
      const blend=Math.min(1,(amount+rise+gather)*4);
      const angle1=(upper-Math.atan2(ky-hy,kx-hx))*blend, angle2=(lower-Math.atan2(ay-ky,ax-kx))*blend;
      b[thigh]=joint(hip,j[thigh],angle1);
      b[shin]=joint(b[thigh],j[shin],angle2-angle1);
      const pitch=p<support ? (patrolWalk?.045:woodWalk?.07:.12)*Math.max(0,(p/support-.72)/.28) : (soldierRun?.20:run?.34:patrolWalk?.08:woodWalk?.10:.17)*lift;
      b[foot]=joint(b[shin],j[foot],amount*pitch-angle2);
      const arm=side+'Upper',lowerArm=side+'Lower';
      if(!j[arm]) continue;
      const grip=near && j.weapon, counter=step*(near?1:-1);
      const woodcutter=model.id?.startsWith('wood-');
      const swing=woodcutter ? (run?.26:.13) : (run?.36:.21);
      // Royal soldiers hold the spear high, with an elbow tucked in instead
      // of pushing its hand down and forward like a walking stick.
      let shoulder=royalCarry && grip ? -.12+.018*amount*counter
        : amount*(grip ? .07*counter : swing*counter);
      let elbow=royalCarry && grip ? -.56+.025*amount*counter
        : -amount*(grip ? .10 : (run?.30:.10)*(1-.32*counter));
      if(gather) { shoulder-=gather*(near?.70:.56); elbow-=gather*.16; }
      if(talking && near && !grip) { shoulder-=.10; elbow-=.17; }
      if(near && arms) {
        const p=pose.throwProgress||0;
        const wind=p<.32?p/.32:p<.50?1-(p-.32)/.18:0;
        shoulder+=1.9*wind-1.4*Math.max(0,(p-.5)*2); elbow-=1.55*wind;
      }
      b[arm]=joint(body,j[arm],shoulder);
      b[lowerArm]=joint(b[arm],j[lowerArm],elbow);
      if(grip) {
        const upright=royalCarry ? -.18+.018*amount*step : amount*(-.16+.035*step);
        b.weapon=joint(b[lowerArm],j.nearHand,-chest-shoulder-elbow+upright);
      }
    }
    return b;
  }

  // Rotate the SKINNED model in its own X/Z plane. Mirroring a front-facing
  // picture only changes left/right; it cannot make a character face a path.
  // Keeping this optional preserves the existing palace and combat cameras.
  function facingPoint(x,z,width,yaw=0) {
    if (!yaw) return [x,z];
    const centered=x-width/2, c=Math.cos(yaw), s=Math.sin(yaw);
    return [width/2+centered*c+z*s,z*c-centered*s];
  }

  function bindModel(canvas,model) {
    const {mesh,width,height,bones,weights,names}=model;
    const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,scale=H/(1.4*height);
    const ground=H/2+height*scale/2, verts=mesh.vertices, dst=mesh.projected;
    if(gpu===undefined) gpu=graphics(mesh.texture);
    const frame=ctx.createImageData(W,H),pixels=new Uint32Array(frame.data.buffer),zbuf=new Float32Array(W*H);
    return pose=>{
      const transforms=modelPose(model,pose), matrices=names.map(name=>transforms[name]);
      let bottom=-Infinity;
      for(let k=0,v=0,d=0,b=0;v<verts.length;k++,v+=3,d+=5,b+=4) {
        const x=verts[v],y=verts[v+1],z=verts[v+2];
        const a=matrices[bones[b]], c=matrices[bones[b+1]], blend=weights[b+1];
        let px=a[0]*x+a[1]*y+a[2]*z+a[3],py=a[4]*x+a[5]*y+a[6]*z+a[7],pz=a[8]*x+a[9]*y+a[10]*z+a[11];
        if(blend) {
          px+=(c[0]*x+c[1]*y+c[2]*z+c[3]-px)*blend;
          py+=(c[4]*x+c[5]*y+c[6]*z+c[7]-py)*blend;
          pz+=(c[8]*x+c[9]*y+c[10]*z+c[11]-pz)*blend;
        }
        const third=weights[b+2];
        if(third) {
          // Three-way hem weights smoothly distribute a fold between both hips.
          const e=matrices[bones[b+2]];
          px+=third*((e[0]-a[0])*x+(e[1]-a[1])*y+(e[2]-a[2])*z+e[3]-a[3]);
          py+=third*((e[4]-a[4])*x+(e[5]-a[5])*y+(e[6]-a[6])*z+e[7]-a[7]);
          pz+=third*((e[8]-a[8])*x+(e[9]-a[9])*y+(e[10]-a[10])*z+e[11]-a[11]);
        }
        if(transforms.packingPalm && names[bones[b]]==='nearLower') {
          const palm=transforms.packingPalm;
          const influence=Math.max(0,Math.min(1,(y-model.joints.nearHand[1]+height*.09)/(height*.05)));
          px+=influence*(palm[0]*x+palm[1]*y+palm[2]*z+palm[3]-px);
          py+=influence*(palm[4]*x+palm[5]*y+palm[6]*z+palm[7]-py);
        }
        if(y>height*.90 && names[bones[b]]!=='weapon' && !(transforms.packingPalm && names[bones[b]]==='nearLower')) bottom=Math.max(bottom,py);
        [px,pz]=facingPoint(px,pz,width,pose.yaw||0);
        dst[d]=W/2+(px-width/2)*scale; dst[d+1]=py*scale; dst[d+2]=pz;
      }
      const floor=ground-bottom*scale;
      for(let d=1;d<dst.length;d+=5)dst[d]+=floor;
      if(!gpu?.draw(ctx,W,H,[mesh])) {
        pixels.fill(0);zbuf.fill(-Infinity);
        for(let i=0;i<mesh.indices.length;i+=3)triangle(mesh,mesh.indices[i],mesh.indices[i+1],mesh.indices[i+2],pixels,zbuf,W,H);
        ctx.putImageData(frame,0,0);
      }
      if(pose.onGrip && model.joints.nearHand){
        const m=transforms.nearLower,[x,y,z]=model.joints.nearHand;
        pose.onGrip(m[0]*x+m[1]*y+m[2]*z+m[3]-width/2,m[4]*x+m[5]*y+m[6]*z+m[7]-bottom);
      }
    };
  }
  return {bind,bindModel,strideLength,facingPoint};
})();
