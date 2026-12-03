/* Character animation shared by the palace rooms and the playable courtyard. */
const PalaceMotion = (() => {
  const folder = 'assets/game/palace-motion/';
  let cast, atlas;
  const ready = Promise.all([
    fetch(folder + 'cast.json?v=relaxed-arm').then(response => {
      if (!response.ok) throw new Error('Palace cast unavailable');
      return response.json();
    }),
    (async () => {
      const texture = new Image();
      texture.src = folder + 'cast.webp?v=palace-cast-2';
      await texture.decode();
      return texture;
    })(),
    typeof PalaceModels === 'undefined' ? null : PalaceModels.ready
  ]).then(([models, texture]) => { cast = models; atlas = texture; return true; }, () => false);

  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const tau = Math.PI * 2;
  const identity = [1, 0, 0, 0];
  // A transform stores cosine, sine and translation in the model's rest coordinates.
  function turn(parent, pivot, angle) {
    const [a, b, x, y] = parent, [px, py] = pivot;
    const c = Math.cos(angle), s = Math.sin(angle);
    const u = a*c - b*s, v = a*s + b*c;
    return [u, v, x + (a-u)*px + (v-b)*py, y + (b-v)*px + (a-u)*py];
  }
  const angleOf = (from, to) => Math.atan2(to[1]-from[1], to[0]-from[0]);
  const lengthOf = (from, to) => Math.hypot(to[1]-from[1], to[0]-from[0]);

  // The support foot travels backward at ground speed. On the return stroke
  // the ankle clears the ground and a two-link solve bends the knee toward travel.
  function leg(j, bones, side, pelvis, h, phase, amount, stride) {
    const thigh = side+'Thigh', shin = side+'Shin', foot = side+'Foot';
    const hip = j[thigh], knee = j[shin], ankle = j[foot];
    const contact = .53, swing = clamp((phase-contact)/(1-contact), 0, 1);
    const wave = Math.sin(Math.PI*swing);
    const travel = phase < contact ? contact/2-phase : contact*(swing*swing*(3-2*swing)-.5);
    const targetX = ankle[0] + stride*h*travel;
    const targetY = ankle[1] - h*.115*wave - pelvis[3];
    const first = lengthOf(hip,knee), second = lengthOf(knee,ankle);
    const dx = targetX-hip[0], dy = targetY-hip[1];
    const distance = clamp(Math.hypot(dx,dy), Math.abs(first-second)+.01, first+second-.01);
    const bend = Math.acos(clamp((first*first+distance*distance-second*second)/(2*first*distance),-1,1));
    const upperAngle = Math.atan2(dy,dx)-bend;
    const kneeX = hip[0]+first*Math.cos(upperAngle), kneeY = hip[1]+first*Math.sin(upperAngle);
    const upper = upperAngle-angleOf(hip,knee);
    const lower = Math.atan2(targetY-kneeY,targetX-kneeX)-angleOf(knee,ankle);
    bones[thigh] = turn(pelvis,hip,amount*upper);
    bones[shin] = turn(bones[thigh],knee,amount*(lower-upper));
    bones[foot] = turn(bones[shin],ankle,amount*(.27*wave-lower));
  }

  function draw(ctx, id, height, motion = {}) {
    const solid = typeof PalaceModels !== 'undefined' && PalaceModels.get(id);
    const rig = cast?.[id] || solid;
    if (!rig || !height) return false;
    if (solid && typeof PalaceWalker !== 'undefined') {
      // A stationary actor can still turn to face the path. Do not reuse a
      // cached front-facing idle frame while its skinned body is rotating.
      const resting=!motion.amount && !motion.rise && !motion.yaw && motion.throwProgress===undefined &&
        (!motion.action || motion.action==='listen' || motion.action==='walk' || motion.action==='run');
      const walker=walkerFor(id,rig,solid,resting);
      const scale=height/solid.height;
      let grip;
      if(!resting || !walker.atRest) {
        walker.paint({...motion,onGrip:motion.onGrip && ((x,y)=>{ grip=[x*scale,y*scale]; })});
        walker.atRest=resting;
      }
      ctx.drawImage(walker.surface,-solid.width*scale,-height*1.2,solid.width*2*scale,height*1.4);
      if(grip) motion.onGrip(...grip);
      return true;
    }
    if ((motion.amount > 0 || motion.rise > 0 || id === 'palace-guard') && typeof PalaceWalker !== 'undefined') {
      const walker = walkerFor(id,rig);
      walker.paint({cycles:0,amount:0,seconds:0,...motion});
      const scale=height/rig.size[1];
      ctx.drawImage(walker.surface,-rig.size[0]*scale,-height*1.2,rig.size[0]*2*scale,height*1.4);
      return true;
    }
    const {joints:j, size:[w,h]} = rig, bones = {};
    const amount = motion.amount || 0, phase = (motion.cycles || 0)%1, stride = motion.stride || .63;
    const t = motion.seconds || 0, action = motion.action || 'listen';
    const swing = Math.sin(phase*tau), settle = 1-Math.exp(-t*5);
    const speaking = ['speak','command','guide','call','plead','bow'].includes(action);
    const gesture = speaking ? settle*(.62+.38*Math.cos(t*3.3)) : 0;
    const breath = motion.acting ? Math.sin(t*2.1)*.006 : 0;
    // A lower hip at foot contact absorbs the landing while the ankle stays planted.
    const pelvis = [1,0,0,amount*h*(.007+.023*Math.cos(phase*tau*2))];
    const seated = id==='saw-throne' || id==='saw-reading', carrying = id==='maya';
    let lean = amount*(carrying ? .045 : .13) + breath;
    if (action==='bow') lean += gesture*.14;
    if (seated) lean = 0; // Keep the throne, cushion and feet on the floor.
    bones.body = turn(pelvis,j.body,lean);
    let headAngle = -amount*.09 + breath*2 + gesture*.075;
    if (action==='read') headAngle += .06+.035*Math.sin(t*1.7);
    if (action==='call' || action==='react') headAngle -= settle*.19;
    if (action==='look') headAngle -= settle*.12;
    bones.head = turn(bones.body,j.head,headAngle);
    if (j.held) {
      let tilt = breath*3;
      if (id==='saw-reading') tilt += (action==='read' ? .02 : settle*.18);
      if (carrying) tilt += .032*Math.sin(t*2.8)+gesture*.04;
      if (id==='pone-nar') tilt -= gesture*.15;
      bones.held = turn(bones.body,j.held,tilt);
    }
    for (const side of ['far','near']) {
      const upper=side+'Upper', lower=side+'Lower';
      if (j[side+'Thigh']) leg(j,bones,side,pelvis,h,(phase+(side==='far' ? .5 : 0))%1,amount,stride);
      if (!j[upper]) continue;
      const near = side==='near', armSwing = (near ? 1 : -1)*swing;
      const holdsSpear = near && !!j.weapon;
      let shoulder = amount*(holdsSpear ? .24 : .59)*armSwing;
      let elbow = -amount*(holdsSpear ? .20 : .38)*(1-armSwing);
      if (near) {
        shoulder -= gesture*(action==='guide' ? .64 : holdsSpear ? .08 : .21);
        elbow -= gesture*(holdsSpear ? .11 : .27);
      }
      if (motion.throwProgress!==undefined && near) {
        const p=motion.throwProgress;
        // An overhand windup, forward release and recovery.
        const reach = p<.32 ? p/.32 : p<.50 ? 1-(p-.32)/.18 : 0;
        const follow = p<.32 ? 0 : p<.50 ? (p-.32)/.18 : (1-p)/.50;
        shoulder += reach*1.9-follow*1.5;
        elbow -= reach*1.70+follow*.3;
      }
      bones[upper]=turn(bones.body,j[upper],shoulder);
      bones[lower]=turn(bones[upper],j[lower],elbow);
    }
    if (j.weapon) {
      const wrist=j.nearHand, [a,b,x,y]=bones.nearLower;
      const carried=[1,0,a*wrist[0]-b*wrist[1]+x-wrist[0],b*wrist[0]+a*wrist[1]+y-wrist[1]];
      bones.weapon=turn(carried,wrist,amount*(.19+.08*swing)+gesture*.035);
    }
    ctx.save();
    ctx.scale(height/h,height/h);ctx.translate(-w/2,-h);
    for (const [name,part] of Object.entries(rig.parts)) {
      const [a,b,x,y]=bones[name] || identity;
      const [sx,sy,width,pixels,ox,oy,mirror]=part;
      ctx.save();ctx.transform(a,b,-b,a,x,y);
      if(mirror){ctx.translate(2*ox+width,0);ctx.scale(-1,1);}
      ctx.drawImage(atlas,sx,sy,width,pixels,ox,oy,width,pixels);ctx.restore();
    }
    ctx.restore();
    if (motion.onGrip && j.nearHand) {
      const [px,py]=j.nearHand, [a,b,x,y]=bones.nearLower;
      motion.onGrip((a*px-b*py+x-w/2)*height/h,(b*px+a*py+y-h)*height/h);
    }
    return true;
  }
  const walkers = new Map();
  function walkerFor(id,rig,solid,resting=false) {
    const key=resting ? id+'-idle' : id;
    if (!walkers.has(key)) {
      const surface=document.createElement('canvas');
      surface.height=492;
      const aspect=solid ? solid.width/solid.height : rig.size[0]/rig.size[1];
      surface.width=Math.round(surface.height*2*aspect/1.4);
      walkers.set(key,{surface,paint:solid ? PalaceWalker.bindModel(surface,solid) : PalaceWalker.bind(surface,id,rig,atlas)});
    }
    return walkers.get(key);
  }
  function size(id) {
    const model=typeof PalaceModels!=='undefined' && PalaceModels.get(id);
    return model ? [model.width,model.height] : cast?.[id]?.size;
  }
  function stride(id,gait) {
    const solid=typeof PalaceModels!=='undefined' && PalaceModels.get(id);
    if(solid) return PalaceWalker.strideLength(solid.joints,solid.height,gait);
    const rig=cast?.[id];
    return rig && typeof PalaceWalker!=='undefined' ? PalaceWalker.strideLength(rig.joints,rig.size[1],gait) : .63;
  }
  return {ready, draw, size, stride,
    hasModel:id=>typeof PalaceModels!=='undefined' && !!PalaceModels.get(id)};
})();
