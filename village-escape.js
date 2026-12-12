'use strict';
const get = id => document.getElementById(id);
const villageMyanmar = /^(my|mm)$/.test(new URLSearchParams(location.search).get('lang') || '');
const villageText = (english, myanmar) => villageMyanmar ? myanmar : english;
if (villageMyanmar) {
  for (const element of document.querySelectorAll('[data-village-my]')) {
    element.textContent = element.dataset.villageMy;
    element.lang = 'my';
  }
}
const field = get('field'), ctx = field.getContext('2d');
const art = 'assets/game/village/';
const models = ['general','tint','pyae','guard','commander'];
const portraitPath = unit => unit.model === 'commander' ? 'assets/portraits/royal-commander.webp' : art+unit.model+'.webp';
const sprites = new Map();
const silhouettes = new WeakMap();
const unitHeight = {general:108, tint:110, pyae:96, guard:98, commander:120};
// Visible source rectangles and the center of the planted feet in each original pose.
// Each row gives source x, y, width, height and foot x relative to that rectangle.
const poseFrames = {
  'commander-backhand': [32, 14, 337, 351, 154],
  'commander-hit': [4, 15, 351, 359, 143],
  'commander-kneel': [42, 1, 198, 205, 98],
  'commander-warCry': [9, 1, 359, 382, 184],
  'commander': [0, 97, 248, 347, 135],
  'general-def': [0, 0, 294, 360, 165],
  'tint-def': [0, 0, 316, 360, 167],
  'pyae-def': [0, 0, 322, 360, 144],
  'guard-def': [0, 0, 369, 360, 156],
  'commander-def': [0, 0, 306, 360, 165],
  'general-kick-turn': [0, 0, 312, 360, 171],
  'general-kick-heel': [0, 0, 430, 354, 213],
  'general-hit': [2, 1, 353, 382, 163],
  'general-hook-left': [2, 1, 302, 382, 155],
  'general-hook-right': [1, 1, 261, 382, 150],
  'general-kneel': [2, 15, 207, 242, 104],
  'general-valor': [2, 1, 285, 382, 152],
  'general': [2, 54, 258, 389, 152],
  'guard-hit': [0, 0, 360, 271, 118],
  'guard-kneel': [47, 28, 219, 175, 108],
  'guard': [4, 34, 298, 429, 133],
  'pyae-hit': [0, 0, 359, 309, 124],
  'pyae-kneel': [40, 16, 215, 243, 104],
  'pyae': [2, 91, 333, 354, 148],
  'tint-shoulder': [0, 0, 485, 360, 279],
  'tint-hit': [1, 0, 359, 328, 127],
  'tint-kneel': [25, 12, 207, 244, 125],
  'tint': [20, 50, 294, 392, 162],
  'general-slip': [0, 0, 367, 350, 121, 0.9, 202, 74],
  'general-bewildered': [0, 0, 239, 350, 115, 1, 139, 0],
  'tint-slip': [0, 0, 384, 350, 134, 0.89, 215, 74],
  'tint-bewildered': [0, 0, 248, 350, 129, 1, 134, 4],
  'pyae-slip': [0, 0, 417, 350, 188, 0.92, 217, 91],
  'pyae-bewildered': [0, 0, 276, 350, 121, 1, 119, 0],
  'guard-slip': [0, 0, 350, 350, 122, 0.9, 182, 105],
  'guard-bewildered': [0, 0, 239, 350, 86, 1, 93, 21],
  'commander-slip': [0, 0, 399, 350, 176, 0.9, 263, 91],
  'commander-bewildered': [0, 0, 263, 350, 160, 1, 174, 0],
  'well': [0, 0, 114, 135, 56]
};

const wellImage = new Image();
wellImage.dataset.pose = 'well';
wellImage.onload = () => { if (battle) paint(); };
wellImage.src = art + 'well.webp?v=hut-lane';
const renderScale = 2;
field.width = 1200 * renderScale;
field.height = 675 * renderScale;
ctx.scale(renderScale, renderScale);
ctx.imageSmoothingQuality = 'high';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let statusFrame = 0;
const fmt = n => n.toLocaleString('en-US');
let battle, selected, inspected, mode, busy, cursor, keyboard = false;
let visual = null;
let choosingSkill = false;
function aimedSkill() {
  return mode==='backKick' || brotherTechniques[mode] ? mode : mode==='skill';
}
for (const model of models) {
  for (const suffix of ['', '-hit', '-slip', '-bewildered']) {
    const key = model + suffix, img = new Image();
    img.dataset.pose=key;
    img.onload = () => { if (battle) paint(); };
    img.src = art + key + '.webp';
    sprites.set(key, img);
  }
}
for(const key of [...models.map(model=>model+'-def'),'general-kick-turn','general-kick-heel','tint-shoulder','commander-backhand','general-kneel','tint-kneel','pyae-kneel','guard-kneel','commander-kneel','general-valor','general-hook-left','general-hook-right','commander-warCry']){
  const img=new Image();
  img.dataset.pose=key;
  img.onload=()=>{if(battle) paint();};
  img.src=art+key+'.webp';
  sprites.set(key,img);
}
function project(x, y) { return { x: 40 + 64*x + 15*y, y: 280 - 4.5*x + 41*y }; }
function tilePath(x,y) {
  const corners = [[x-.5,y-.5],[x+.5,y-.5],[x+.5,y+.5],[x-.5,y+.5]];
  const path = new Path2D();
  corners.forEach(([a,b],i) => { const p=project(a,b); if(i) path.lineTo(p.x,p.y); else path.moveTo(p.x,p.y); });
  path.closePath(); return path;
}
function ring(p, rx, ry, stroke, fill, width = 2) {
  ctx.beginPath(); ctx.ellipse(p.x,p.y,rx,ry,0,0,Math.PI*2);
  ctx.fillStyle=fill; ctx.fill(); ctx.lineWidth=width; ctx.strokeStyle=stroke; ctx.stroke();
}
let gateScene = '';
let advanceDialogue;
function actorPosition(u) {
  if (gateScene==='defeat') {
    const center=project(8,4);
    if (!u.enemy) return {x:center.x+(battle.family.indexOf(u)-1)*53,y:center.y};
    const angle=battle.guards.indexOf(u)*Math.PI/3;
    return {x:center.x+139*Math.cos(angle),y:center.y+68*Math.sin(angle)};
  }
  if (gateScene && u.enemy) {
    const index=battle.guards.indexOf(u);
    return project(7+(index%3)*1.55,3+Math.floor(index/3)*2);
  }
  if (gateScene && battle.family.includes(u)) {
    const i=battle.family.indexOf(u);
    const t=visual?.kind==='gateRun'?visual.t:0;
    const travel=Math.max(0,Math.min(1,(t-i*.07)/.86));
    const p=project(villageWidth-3+i*.75+4.3*travel, .25+i*.22-6*travel);
    p.y-=Math.abs(Math.sin(travel*18))*5;
    return p;
  }
  if (visual?.kind==='slip' && visual.unit===u) {
    const foot=project(u.x,u.y);
    if(!reduced.matches) foot.x+=u.facing*5*Math.sin(Math.PI*visual.t);
    return foot;
  }
  if (visual?.kind==='strike' && visual.target===u && visual.pushedFrom) {
    const {pushedFrom,t}=visual;
    const f=Math.max(0,Math.min(1,(t-.42)/.37));
    return project(pushedFrom.x+(u.x-pushedFrom.x)*f,pushedFrom.y+(u.y-pushedFrom.y)*f);
  }
  if (visual?.kind==='rush' && visual.unit===u) {
    const {from,landing,t}=visual;
    const f=Math.min(1,t/.38);
    const p=project(from.x+(landing.x-from.x)*f,from.y+(landing.y-from.y)*f);
    p.y-=6*Math.sin(Math.PI*f);
    return p;
  }
  if (visual?.kind === 'move' && visual.unit === u) {
    const {points, t} = visual, travel = Math.min(t * (points.length-1), points.length-1);
    const i=Math.min(Math.floor(travel),points.length-2), f=travel-i;
    const a=points[i], b=points[i+1], p=project(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f);
    p.y-=Math.sin(Math.PI*f)*4;
    return p;
  }
  return project(u.x,u.y);
}
function pose(u) {
  const p=actorPosition(u);
  let hit=false, rotation=0, lift=0;
  if (visual?.kind==='rush' && visual.unit===u) {
    hit=visual.t>.18 && visual.t<.87;
    rotation=hit ? .14*Math.sin(Math.PI*visual.t) : 0;
  }
  if (visual?.kind === 'strike') {
    const {attacker,target,t,skill}=visual, a=project(attacker.x,attacker.y);
    const contact=visual.pushedFrom || target, b=project(contact.x,contact.y);
    const dx=b.x-a.x, dy=b.y-a.y;
    if (attacker===u && skill==='backKick') {
      const flight=Math.max(0,Math.min(1,(t-.12)/.72));
      const leap=Math.sin(Math.PI*flight);
      lift=30*leap;
      p.x+=dx*.63*leap; p.y+=dy*.63*leap-lift;
    } else if (attacker===u && skill==='shoulderBreak') {
      const lean=Math.sin(Math.PI*Math.min(1,Math.max(0,(t-.08)/.82)));
      p.x+=dx*.74*lean; p.y+=dy*.74*lean;
      rotation=.11*lean;
    } else if (attacker===u && visual.hookHand) {
      const load = Math.sin(Math.PI*Math.min(1,t/.35));
      const swing = Math.sin(Math.PI*Math.max(0,Math.min(1,(t-.25)/.64)));
      const side = visual.hookHand==='left' ? -1 : 1;
      p.x += dx*(.61*swing-.09*load);
      p.y += dy*(.61*swing-.09*load)+3*load+side*3*swing;
      rotation = -.08*load+.12*swing;
      hit = t>.32 && t<.82;
    } else if (attacker===u && skill && u.weapon==='Spear') {
      const beat=visual.hitIndex, master=u.id==='pyae';
      const reach=master?[.31,.42,.72][beat]:.29;
      const lift=master?[-6,4,-2][beat]:0;
      const angle=master?[-.16,.13,-.04][beat]:0;
      const extend=Math.sin(Math.PI*t);
      p.x+=dx*reach*extend;
      p.y+=(dy*reach+lift)*extend;
      rotation=angle*extend;
      hit=t>.18 && t<.82;
    } else if (attacker===u) {
      // Wind up, extend the weapon, then settle back onto the actor's tile.
      let thrust = Math.sin(Math.PI * Math.max(0,Math.min(1,(t-.14)/.68)));
      if (u.weapon==='Fists') thrust *= .82 + .18*Math.cos(4*Math.PI*t);
      if (skill && u.id==='tint') p.y -= 12*Math.sin(Math.PI*t);
      const advance = skill && u.model==='commander' ? .05 : u.weapon==='Spear' ? .39 : .65;
      p.x+=dx*advance*thrust; p.y+=dy*advance*thrust-5*thrust;
      hit=t>.22 && t<.79;
    }
    if (visual.collidedWith && (u===target || u===visual.collidedWith)) {
      const front=u===target, start=front ? .40 : .56;
      const wave=Math.sin(Math.PI*Math.max(0,(t-start)/(1-start)));
      const recoil=(front ? .48 : .18)*wave;
      p.x+=dx*recoil; p.y+=dy*recoil;
    } else if (target===u && t>.46) {
      const recoil=Math.sin(Math.PI*(t-.46)/.54);
      const finisher=skill && attacker.id==='pyae' && visual.hitIndex===2;
      p.x+=Math.sign(dx || 1)*(finisher?16:10)*recoil; p.y-=(finisher?7:4)*recoil;
    }
  }
  return {p,hit,rotation,lift};
}
// The same source pixels drive the sprite, its cast shadow and pointer hit testing.
function spriteMask(img) {
  if (silhouettes.has(img)) return silhouettes.get(img);
  const [x,y,w,h]=poseFrames[img.dataset.pose];
  const surface=document.createElement('canvas');
  surface.width=w; surface.height=h;
  const brush=surface.getContext('2d');
  brush.drawImage(img,x,y,w,h,0,0,w,h);
  const pixels=brush.getImageData(0,0,w,h).data;
  brush.globalCompositeOperation='source-in';
  brush.fillStyle='#382a20'; brush.fillRect(0,0,w,h);
  const mask={surface,pixels};
  silhouettes.set(img,mask);
  return mask;
}
function groundShadow(img,p,height,facing) {
  const [, ,w,h,foot]=poseFrames[img.dataset.pose], scale=height/h;
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.transform(facing,0,.39,-.16,0,0);
  ctx.globalAlpha=.31;
  ctx.drawImage(spriteMask(img).surface,-foot*scale,-height,w*scale,height);
  ctx.restore();
  ctx.save();
  ctx.translate(p.x,p.y-.5); ctx.scale(height*.24,3.5);
  const contact=ctx.createRadialGradient(0,0,0,0,0,1);
  contact.addColorStop(0,'#35281eb3');contact.addColorStop(1,'#35281e00');
  ctx.fillStyle=contact;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
// Reaction frames also specify height relative to idle and the location of their face cue.
function slipPose(unit) {
  if(visual?.kind!=='slip') return null;
  const falling=visual.unit===unit;
  const key=unit.model+(falling?'-slip':'-bewildered');
  const img=sprites.get(key);
  if(!img.naturalWidth) return null;
  const [, , ,sh,foot,heightRatio,cueX,cueY]=poseFrames[key];
  const p=actorPosition(unit), h=unitHeight[unit.model]*heightRatio;
  const facing=falling?unit.facing:Math.sign(actorPosition(visual.unit).x-p.x)||unit.facing;
  const scale=h/sh;
  return {img,h,facing,cue:{x:p.x+facing*(cueX-foot)*scale,y:p.y-h+cueY*scale}};
}
function drawUnit(u) {
  if (u.hp <= 0 && !(visual?.kind==='strike' && visual.target===u && visual.t<.46)) {
    const img=sprites.get(u.model), p=project(u.x,u.y);
    if (!img?.naturalWidth) return;
    const [sx,sy,sw,sh]=poseFrames[img.dataset.pose], h=unitHeight[u.model]*.83, w=h*sw/sh;
    ctx.save();ctx.translate(p.x,p.y-w*.25);ctx.rotate(u.facing*Math.PI*.48);
    ctx.drawImage(img,sx,sy,sw,sh,-w/2,-h/2,w,h);ctx.restore();
    return;
  }
  const {p,hit,rotation,lift}=pose(u), active=selected===u && !u.enemy;
  const color=u===battle.commander?'#ffce69':u.enemy?'#ee7666':active?'#a5f4ff':'#8ed7ef';
  let img=sprites.get(u.model+(hit?'-hit':''));
  if(hit && u.model==='commander' && visual.skill && visual.hitIndex===1) img=sprites.get('commander-backhand');
  if (visual?.skill==='shoulderBreak' && visual.attacker===u && visual.t>.08 && visual.t<.88) {
    const charge=sprites.get('tint-shoulder');
    if (charge.naturalWidth) img=charge;
  }
  if (hit && visual.hookHand) {
    const hook = sprites.get('general-hook-'+visual.hookHand);
    if (hook.naturalWidth) img=hook;
  }
  const kicking=visual?.kind==='strike' && visual.attacker===u && visual.skill==='backKick';
  if(kicking && visual.t>.12 && visual.t<.84) {
    const extended=visual.t>.39 && visual.t<.68;
    const next=sprites.get(extended?'general-kick-heel':'general-kick-turn');
    if(next.naturalWidth) img=next;
  }
  let fallStart;
  if(visual?.kind==='strike') {
    if(visual.target===u && visual.shoulder) fallStart=.42;
    if(visual.collidedWith===u && u.knockedDown) fallStart=.56;
  }
  const tipped=fallStart!==undefined && visual.t>fallStart;
  const recovering=!gateScene && u.knockedDown && (fallStart===undefined || tipped);
  const kneeling=gateScene==='defeat' ? !u.enemy : gateScene && u.enemy;
  const guarding=u.defending && !gateScene && !(visual?.kind==='move' && visual.unit===u);
  if(guarding && sprites.get(u.model+'-def').naturalWidth) img=sprites.get(u.model+'-def');
  if(kneeling || recovering) img=sprites.get(u.model+'-kneel');
  const commandPose=visual?.unit===u && (visual.kind==='valor' || visual.kind==='order');
  if(commandPose && visual.t>.12 && visual.t<.92){
    const alternate=sprites.get(visual.kind==='order'?'commander-warCry':u.model+'-'+visual.kind);
    if(alternate?.naturalWidth) img=alternate;
  }
  const reaction=slipPose(u);
  if(reaction) img=reaction.img;
  const h=reaction?.h ?? unitHeight[u.model] * (kneeling || recovering ? .72 : guarding ? .89 : hit ? .9 : 1);
  if (img.complete && img.naturalWidth) {
    const [sx,sy,sw,sh,foot]=poseFrames[img.dataset.pose];
    const w=h*sw/sh;
    let facing=gateScene==='defeat' && u.enemy ? (p.x>project(8,4).x?-1:1) : kneeling?1:u.facing;
    if(reaction) facing=reaction.facing;
    groundShadow(img,{x:p.x,y:p.y+lift},h,facing);
    ctx.save(); ctx.translate(p.x,p.y); ctx.scale(facing,1);
    if(tipped) ctx.rotate(-.95*Math.sin(Math.PI*(visual.t-fallStart)/(1-fallStart)));
    if(kicking) {
      const windup=Math.sin(Math.PI*Math.min(1,visual.t/.12));
      ctx.scale(1+.05*windup,1-.11*windup);
    }
    if (rotation) ctx.rotate(rotation);
    if(commandPose){
      const t=visual.t, shout=Math.sin(Math.PI*t);
      if(visual.kind==='valor'){ctx.scale(1+.055*shout,1+.085*shout);}
      else {ctx.translate(3*shout,0);ctx.rotate(.045*shout);}
    }
    if(u.valor && !gateScene) {
      const phase=reduced.matches?0:performance.now()/520;
      const pulse=(1+Math.sin(phase))/2;
      ctx.save();
      ctx.translate(0,-h*.48);
      ctx.scale(Math.min(w*.6+8,46),h*.64);
      const halo=ctx.createRadialGradient(0,0,.12,0,0,1);
      halo.addColorStop(0,'rgba(255,240,170,.28)');
      halo.addColorStop(.65,'rgba(255,209,92,'+(.38+.2*pulse)+')');
      halo.addColorStop(1,'rgba(255,202,69,0)');
      ctx.fillStyle=halo;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
      ctx.shadowColor='#ffe08c';
      ctx.shadowBlur=7+4*pulse;
    }
    ctx.drawImage(img,sx,sy,sw,sh,-foot*h/sh,-h,w,h); ctx.restore();
  } else { ctx.fillStyle=color; ctx.fillRect(p.x-6,p.y-25,12,23); }
  if(gateScene) return;
  drawStatus(u,p,h);
  const barWidth=30;
  let barHp=u.hp;
  if (visual?.kind==='strike' && visual.target===u) {
    barHp=Math.max(0,visual.hpBeforeHit-(visual.t>=.46?visual.damage:0));
  }
  if ((!busy && (barHp<u.maxHp || active || inspected===u)) || (visual?.kind==='strike' && visual.target===u)) {
    ctx.fillStyle='#211812cf'; ctx.fillRect(p.x-barWidth/2-1,p.y+5,barWidth+2,4);
    ctx.fillStyle=u.enemy?'#f27864':'#79c6a0'; ctx.fillRect(p.x-barWidth/2,p.y+6,barWidth*barHp/u.maxHp,2);
  }
  if (active && !busy) {
    ctx.beginPath(); ctx.moveTo(p.x-5,p.y-h-8); ctx.lineTo(p.x+5,p.y-h-8); ctx.lineTo(p.x,p.y-h-2);
    ctx.closePath(); ctx.fillStyle='#fff1ac'; ctx.fill();
  }
}
function impact() {
  if (visual?.kind==='rush') {
    const {landing,tiles,t,hits}=visual;
    const start=project(landing.x,landing.y), last=tiles.at(-1), end=project(last.x,last.y);
    if (t<.36) return;
    const reach=Math.min(1,(t-.36)/.27), fade=Math.min(1,(1-t)*4);
    ctx.save();ctx.globalAlpha=fade;ctx.lineCap='round';
    const x=start.x+(end.x-start.x)*reach, y=start.y+(end.y-start.y)*reach-32;
    for (const [width,color] of [[8,'#64dceabb'],[2,'#fff4b6']]) {
      ctx.lineWidth=width;ctx.strokeStyle=color;
      ctx.beginPath();ctx.moveTo(start.x,start.y-32);ctx.lineTo(x,y);ctx.stroke();
    }
    ctx.textAlign='center';ctx.font='bold 18px Georgia';ctx.lineWidth=3;
    for (const {target,damage,dazed} of hits) {
      if (distance(landing,target)>reach*tiles.length+.08) continue;
      const at=project(target.x,target.y), label='−'+fmt(damage)+(dazed?' · Daze':'');
      ring({x:at.x,y:at.y-32},10,6,'#fff0ac','#fff0ac44');
      ctx.strokeStyle='#382329';ctx.fillStyle='#ffedb0';
      ctx.strokeText(label,at.x,at.y-58-t*9);ctx.fillText(label,at.x,at.y-58-t*9);
    }
    ctx.restore();
    return;
  }
  if (visual?.kind!=='strike') return;
  const { t,attacker,target,damage,skill,critical,hitIndex }=visual;
  const p=actorPosition(target), sign=attacker.facing;
  if (skill && attacker.model==='commander' && t>.12 && t<.6) {
    const origin=project(attacker.x,attacker.y), progress=(t-.12)/.48;
    ctx.save();ctx.translate(origin.x+(p.x-origin.x)*progress,origin.y-38+(p.y-origin.y)*progress);
    ctx.rotate(Math.atan2(p.y-origin.y,p.x-origin.x)+(hitIndex===0?.48:-.48));
    ctx.beginPath();ctx.moveTo(-8,-22);ctx.quadraticCurveTo(22,0,-8,22);
    ctx.quadraticCurveTo(6,0,-8,-22);ctx.fillStyle='#fff1af';ctx.shadowColor='#ffce46';ctx.shadowBlur=9;ctx.fill();ctx.restore();
  }
  if(skill==='backKick') {
    const base=project(attacker.x,attacker.y);
    if(t>.12 && t<.56) {
      const k=(t-.12)/.44, at=pose(attacker).p;
      ctx.save();ctx.translate(at.x,at.y-27);ctx.scale(sign,1);
      ctx.globalAlpha=Math.sin(Math.PI*k)*.8;ctx.lineCap='round';
      ctx.strokeStyle='#ffe4a5';ctx.lineWidth=2.6;ctx.beginPath();
      ctx.ellipse(-4,0,32,11,-.2,.4,.4+Math.PI*1.45*k);ctx.stroke();ctx.restore();
    }
    if(t>.78) {
      const k=(t-.78)/.22;
      ctx.save();ctx.fillStyle='#cbb182';ctx.globalAlpha=.55*(1-k);
      for(const [dx,dy] of [[-22,-3],[16,-2],[-11,-7],[27,-4]]) {
        ctx.beginPath();ctx.ellipse(base.x+dx*k,base.y+dy*k,2+5*k,1+3*k,0,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
  }
  const f=(t-.39)/.5;
  if (f<0 || f>1) return;
  ctx.save(); ctx.translate(p.x,p.y-38); ctx.scale(sign,1);
  ctx.globalAlpha=Math.sin(Math.PI*f);
  ctx.strokeStyle=skill?'#ffe5a1':'#fff5d0'; ctx.lineWidth=3.5; ctx.shadowColor='#fee3a0'; ctx.shadowBlur=7;
  if (skill && attacker.model==='commander') {
    ctx.lineCap='round';ctx.lineWidth=5;ctx.strokeStyle='#ffe596';
    const slash=(side,progress)=>{ctx.beginPath();ctx.moveTo(-25,-23*side);ctx.lineTo(-25+50*progress,(-23+46*progress)*side);ctx.stroke();};
    if(hitIndex===1) slash(1,1);
    slash(hitIndex===0?1:-1,Math.min(1,2*f));
  } else if (skill==='shoulderBreak') {
    ring({x:0,y:0},8+22*f,6+12*f,'#ffe19d','#ffdc7f25',3);
  } else if (skill && attacker.id==='tint') {
    // A descending cleaver arc with a second bright edge on a critical hit.
    ctx.lineWidth=critical?9:6;ctx.strokeStyle=critical?'#fff5d1':'#ffbb55';
    ctx.beginPath();ctx.arc(-12,-38,42,-1.55,-1.55+2.95*f);ctx.stroke();
    if(critical){ctx.lineWidth=3;ctx.beginPath();ctx.arc(-12,-38,51,-1.55,-1.55+2.95*f);ctx.stroke();}
  } else if (skill && attacker.weapon==='Spear') {
    if (attacker.model==='guard') {
      ctx.strokeStyle='#ffc6a1';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-32,-1);ctx.lineTo(7,-1);ctx.stroke();
    } else {
      const startY=[3,-5,0][hitIndex],endY=[-17,13,-2][hitIndex],finisher=hitIndex===2;
      const endX=finisher?24:12;
      ctx.strokeStyle=finisher?'#fff0aa':'#9cefff';ctx.lineWidth=finisher?6:4;
      ctx.beginPath();ctx.moveTo(finisher?-73:-43,startY);ctx.lineTo(endX,endY);ctx.stroke();
      if(finisher) {
        ctx.lineWidth=2;
        for(const offset of [-6,6]) {
          ctx.beginPath();ctx.moveTo(-55,offset);ctx.lineTo(8,endY+offset/2);ctx.stroke();
        }
        ring({x:endX,y:endY},4+f*20,4+f*11,'#fff1ac','#fff1ac22');
      }
    }
  } else if (skill==='backKick') {
    ctx.lineWidth=3;ctx.strokeStyle='#fff1c5';ctx.lineCap='round';
    for (let i=0;i<7;i++) {
      const angle=i*Math.PI*2/7, reach=10+f*20;
      ctx.beginPath();ctx.moveTo(5*Math.cos(angle),5*Math.sin(angle));ctx.lineTo(reach*Math.cos(angle),reach*Math.sin(angle));ctx.stroke();
    }
  } else if (visual.hookHand) {
    const side=visual.hookHand==='left'?-1:1;
    ctx.scale(1,side); ctx.lineCap='round'; ctx.lineWidth=4;
    ctx.strokeStyle='#ffda92';
    ctx.beginPath();ctx.ellipse(-13,-1,26,12,0,-2.65,-2.65+2.9*Math.min(1,f*2));ctx.stroke();
  } else if(attacker.weapon==='Sword') {
    ctx.beginPath();ctx.moveTo(-33,-31);ctx.quadraticCurveTo(18,-18,22,28);ctx.quadraticCurveTo(4,5,-33,-31);ctx.fillStyle='#fff0c8a0';ctx.fill();ctx.stroke();
  } else if(attacker.weapon==='Spear') {
    for(let i=0;i<3;i++) { ctx.beginPath();ctx.moveTo(-55,-3+i*4);ctx.lineTo(17-i*9,-9+i*3);ctx.stroke(); }
  } else {
    for(let i=0;i<2;i++) ring({x:i*13-8,y:4-i*10},4+f*12,4+f*10,'#fff4bb','#ffe2a033',2.5);
  }
  ctx.restore();
  ctx.save(); ctx.globalAlpha=Math.min(1,2*(1-f)); ctx.font='bold 24px Georgia';ctx.textAlign='center';ctx.lineWidth=4;
  ctx.strokeStyle='#45251b';ctx.fillStyle='#fff1bd';const label=(critical?'CRIT ':'')+'−'+fmt(damage);
  ctx.strokeText(label,p.x,p.y-unitHeight[target.model]-f*24);ctx.fillText(label,p.x,p.y-unitHeight[target.model]-f*24);ctx.restore();
}
function drawStatus(unit,p,height) {
  const time=reduced.matches ? 0 : performance.now()/450;
  ctx.save();
  if (unit.valor) {
    const pulse=(Math.sin(time)+1)/2;
    ring(p,22+pulse*2,7+pulse,'#ffe69b','#ffd25b38');
  }
  if (unit.model==='guard' && battle.ordersGiven) {
    ctx.strokeStyle='#ffb65a';ctx.lineWidth=2;
    for (let i=0;i<2;i++) {
      const y=p.y-height+12-i*5-2*Math.sin(time);
      ctx.beginPath();ctx.moveTo(p.x+12,y+3);ctx.lineTo(p.x+16,y);ctx.lineTo(p.x+20,y+3);ctx.stroke();
    }
  }
  if (unit.dazed) {
    const r=Math.max(3,height*.043);
    for (const offset of [-.048,.055]) {
      const x=p.x+unit.facing*height*(.10+offset), y=p.y-height*.78;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#fff1c2';ctx.fill();
      ctx.beginPath();
      for(let i=0;i<=36;i++){
        const angle=time*2+i*.28, radius=r*.92*i/36;
        const px=x+radius*Math.cos(angle),py=y+radius*Math.sin(angle);
        if(i) ctx.lineTo(px,py); else ctx.moveTo(px,py);
      }
      ctx.strokeStyle='#522956';ctx.lineWidth=1.2;ctx.stroke();
    }
  }
  ctx.restore();
}
function scheduleStatusFrame() {
  if(statusFrame || reduced.matches || document.hidden || visual || battle.result) return;
  if(!battle.units.some(u=>standing(u) && (u.valor || u.dazed || (u.model==='guard' && battle.ordersGiven)))) return;
  statusFrame=requestAnimationFrame(()=>{statusFrame=0;paint();});
}
function supportAnimation() {
  if(!visual || !['order','valor','potion','herb','daze'].includes(visual.kind)) return;
  const {kind,unit,targets,t,amount}=visual;
  const origin=project(unit.x,unit.y);
  ctx.save();ctx.globalAlpha=Math.max(.1,Math.sin(Math.PI*t));
  if(kind==='order'){
    for(let i=0;i<3;i++){const f=(t+i/3)%1;ring(origin,20+f*110,8+f*43,'#ffc069','#e35a2420',3);}
  }
  for(const ally of targets){
    const p=project(ally.x,ally.y), y=p.y-28-t*19;
    if(kind==='valor'){
      ctx.strokeStyle='#8edfff';ctx.fillStyle='#3eaeee44';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(p.x-13,y-10);ctx.lineTo(p.x,y-15);ctx.lineTo(p.x+13,y-10);
      ctx.quadraticCurveTo(p.x+13,y+6,p.x,y+14);ctx.quadraticCurveTo(p.x-13,y+6,p.x-13,y-10);ctx.fill();ctx.stroke();
    } else if(kind==='order'){
      ctx.font='bold 15px Georgia';ctx.textAlign='center';ctx.fillStyle='#ffe3a0';ctx.fillText('Lv '+ally.level,p.x,y-12);
    } else if(kind==='daze'){
      ring({x:p.x,y:p.y-unitHeight[ally.model]},11+9*t,4+3*t,'#ffe077','#ffb70022',2);
    } else {
      ctx.textAlign='center';ctx.fillStyle=kind==='potion'?'#acffcf':'#cbef88';ctx.font='bold 18px Georgia';
      ctx.fillText('+'+amount,p.x,y-12);
      for(let i=0;i<3;i++){const x=p.x+(i-1)*14,dy=y+6+(i%2)*5;
        if(kind==='potion'){ctx.fillRect(x-4,dy-1,9,3);ctx.fillRect(x-1,dy-4,3,9);}
        else{ctx.beginPath();ctx.ellipse(x,dy,3,6,-.6,0,2*Math.PI);ctx.fill();}
      }
    }
  }
  ctx.restore();
}
document.addEventListener('visibilitychange',()=>{if(battle && !document.hidden) paint();});
reduced.addEventListener('change',()=>{if(battle) paint();});
// Put each technique over its caster. Impacts and status markers stay over the target.
function drawActionName() {
  if(!visual) return;
  const names={defend:'Def',order:'Battle Frenzy',valor:'Valor',potion:'Potion',herb:'Herb',daze:'Dazed'};
  const strike=visual.kind==='strike';
  const name=visual.kind==='potion'?'Potion → '+visual.targets[0].name:visual.name || names[visual.kind];
  if(!name) return;
  const caster=strike ? visual.attacker : visual.unit;
  const p=pose(caster).p;
  const progress=visual.t;
  const tint=visual.critical?'#ffbe75':caster.enemy?'#ffdad0':'#fff0b8';
  ctx.save();
  ctx.font='bold 21px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
  const width=ctx.measureText(name).width+26;
  const x=Math.max(width/2+5,Math.min(1200-width/2-5,p.x));
  const y=Math.max(18,p.y-unitHeight[caster.model]-22);
  ctx.fillStyle='#201b22ed';ctx.strokeStyle=tint;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(x-width/2,y);ctx.lineTo(x-width/2+7,y-13);
  ctx.lineTo(x+width/2-7,y-13);ctx.lineTo(x+width/2,y);ctx.lineTo(x+width/2-7,y+13);
  ctx.lineTo(x-width/2+7,y+13);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle=tint;ctx.fillText(name,x,y+1);
  const shout=visual.kind==='valor'?'BATTLE!':visual.kind==='order'?'FIGHT!':'';
  if(shout && progress>.12){
    ctx.font='bold 23px Georgia';ctx.lineWidth=4;ctx.strokeStyle='#321b16';
    ctx.strokeText(shout,x,y-22);ctx.fillStyle='#fff1bb';ctx.fillText(shout,x,y-22);
  }
  ctx.restore();
}
function drawPuddle(x,y) {
  const p=project(x,y);
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate((x-y-4)*.077);
  ctx.scale((x%2 ? .95 : .78)*(y%2 ? -1 : 1),y%2 ? .93 : 1.12);
  ctx.beginPath();ctx.moveTo(-23,3);
  ctx.bezierCurveTo(-25,-2,-13,-5,-7,-4);ctx.bezierCurveTo(-2,-3,4,-8,14,-6);
  ctx.bezierCurveTo(24,-5,17,-2,22,0);ctx.bezierCurveTo(28,4,9,6,2,5);
  ctx.bezierCurveTo(-6,4,-17,8,-23,3);ctx.closePath();
  const water=ctx.createLinearGradient(0,-6,3,6);
  water.addColorStop(0,'#756447d9');water.addColorStop(.48,'#92a093df');water.addColorStop(1,'#b3ad8bc9');
  ctx.fillStyle=water;ctx.fill();ctx.strokeStyle='#806340ba';ctx.lineWidth=1.4;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-10,1);ctx.quadraticCurveTo(-6,2,0,0);
  ctx.moveTo(5,-2);ctx.lineTo(10,-2.6);ctx.strokeStyle='#efeac4b3';ctx.lineWidth=1;ctx.stroke();ctx.restore();
}
function drawReactionCue(brush,cue,falling,facing) {
  brush.save();
  if(falling) {
    brush.translate(cue.x,cue.y);brush.scale(facing,1);
    brush.lineCap='round';
    const marks=new Path2D();
    for(const [x1,y1,x2,y2] of [[1,-5,6,-12],[6,-1,15,-6],[8,4,17,4]]) {
      marks.moveTo(x1,y1);marks.lineTo(x2,y2);
    }
    brush.strokeStyle='#522c25';brush.lineWidth=5;brush.stroke(marks);
    brush.strokeStyle='#fff1ac';brush.lineWidth=2.5;brush.stroke(marks);
  } else {
    const y=Math.max(14,cue.y-12);
    brush.font='bold 25px Georgia';brush.lineJoin='round';
    brush.textAlign='center';brush.textBaseline='middle';
    brush.strokeStyle='#41251d';brush.lineWidth=4;brush.strokeText('?',cue.x,y);
    brush.fillStyle='#fff0b6';brush.fillText('?',cue.x,y);
  }
  brush.restore();
}
function drawSlipReactions(units) {
  if(visual?.kind!=='slip') return;
  for(const u of units.filter(standing)) {
    const reaction=slipPose(u), p=actorPosition(u);
    const cue=reaction?.cue ?? {x:p.x,y:p.y-unitHeight[u.model]};
    drawReactionCue(ctx,cue,u===visual.unit,u.facing);
  }
}
function drawRushLine({landing,tiles,targets}) {
  const ready=targets.length>0;
  ctx.save();
  ctx.lineWidth=ready?2.5:1.5;
  ctx.strokeStyle=ready?'#ffe298':'#a8ddf4';
  ctx.fillStyle=ready?'#eda72870':'#27749655';
  for(const tile of [landing,...tiles]) {
    const path=tilePath(tile.x,tile.y);
    ctx.fill(path);ctx.stroke(path);
  }
  const start=project(landing.x,landing.y), last=tiles.at(-1), end=project(last.x,last.y);
  const length=Math.hypot(end.x-start.x,end.y-start.y);
  ctx.translate(start.x,start.y);ctx.rotate(Math.atan2(end.y-start.y,end.x-start.x));
  ctx.lineCap='round';ctx.lineJoin='round';
  const shaft=new Path2D();shaft.moveTo(0,0);shaft.lineTo(length,0);
  const tip=new Path2D();tip.moveTo(length-10,-6);tip.lineTo(length,0);tip.lineTo(length-10,6);
  if(!ready) ctx.setLineDash([6,6]);
  ctx.strokeStyle='#26313b';ctx.lineWidth=ready?7:4;ctx.stroke(shaft);
  ctx.strokeStyle=ready?'#ffe39b':'#b7e6ff';ctx.lineWidth=ready?3.5:2;ctx.stroke(shaft);
  ctx.setLineDash([]);ctx.stroke(tip);
  ctx.restore();
}
function rushPrompt(unit) {
  const lines=battle.rushLines(unit);
  if(lines.some(line=>line.targets.length)) return 'Tap a gold arrow or its guard to rush. Dashed blue arrows show empty lanes.';
  const advice=unit.moved?'Choose another action this turn.':'Use Move to line up a guard 2–4 squares away with the first square clear.';
  return (lines.length?'Blue arrows show your reach. No guard is in line. ':'The rush path is blocked. ')+advice;
}
function paint() {
  ctx.clearRect(0,0,field.width,field.height);
  const canChoose=!busy && !choosingSkill && !battle.result && battle.phase==='family' && standing(selected) && !selected.dazed;
  const showMoves=canChoose && mode==='move' && !selected.moved;
  const targets=canChoose && !selected.acted && (mode==='attack'||aimedSkill()) ? battle.targets(selected,aimedSkill()) : [];
  for(const [dx,dy] of directions) drawPuddle(wellTile.x+dx,wellTile.y+dy);
  if(canChoose && mode==='piercingRush' && !selected.acted) {
    for(const line of battle.rushLines(selected)) drawRushLine(line);
  }
  if(showMoves) {
    const routes=battle.routes(selected);
    for(let y=firstVillageRow;y<villageHeight;y++) for(let x=0;x<villageWidth;x++) {
      const gate=isGate(x,y);
      if(!gate && !routes.has(squareKey(x,y))) continue;
      const tile=tilePath(x,y);
      ctx.fillStyle=gate?'#e8b13e45':'#1578a640';
      ctx.strokeStyle=gate?'#ffeaad':'#95deecbd';ctx.lineWidth=gate?2:1.3;
      if(x===selected.x && y===selected.y) { ctx.strokeStyle='#d6fcff';ctx.lineWidth=2.5; }
      ctx.fill(tile);ctx.stroke(tile);
      if(gate) {const at=project(x,y);ctx.textAlign='center';ctx.fillStyle='#fff0b1';ctx.font='bold 19px Georgia';ctx.fillText('✦',at.x,at.y+5);}
    }
  }
  if(keyboard && canChoose) {
    if(showMoves) {
      ctx.save();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.setLineDash([4,4]);
      ctx.stroke(tilePath(cursor.x,cursor.y));ctx.restore();
    } else {
      const at=project(cursor.x,cursor.y);
      ring(at,8,3,'#fff1b9','transparent',2);
    }
  }
  const visible=battle.units.filter(u=>u.hp<=0 || (gateScene ? u.enemy || (gateScene==='family' && u.hp>0) || gateScene==='defeat' : standing(u) || (visual?.kind==='move' && visual.unit===u) || (visual?.kind==='strike' && visual.target===u) || (visual?.kind==='rush' && (visual.unit===u || visual.hits.some(hit=>hit.target===u)))));
  const well = project(wellTile.x,wellTile.y);
  const drawWell = () => {
    if (!wellImage.naturalWidth) return;
    const [sx,sy,sw,sh,foot]=poseFrames.well, h=96, scale=h/sh;
    groundShadow(wellImage,well,h,1);
    ctx.drawImage(wellImage,sx,sy,sw,sh,well.x-foot*scale,well.y-h,sw*scale,h);
  };
  let wellDrawn=false;
  for(const u of visible.sort((a,b)=>actorPosition(a).y-actorPosition(b).y || Number(a.hp>0)-Number(b.hp>0))) {
    if(!wellDrawn && actorPosition(u).y>=well.y){drawWell();wellDrawn=true;}
    drawUnit(u);
  }
  if(!wellDrawn) drawWell();
  drawSlipReactions(visible);
  // Mark the units themselves when targeting, keeping the terrain unobstructed.
  for(const target of targets) {
    const at=actorPosition(target), height=unitHeight[target.model]*(target.defending ? .89 : 1);
    ctx.save();ctx.translate(at.x,at.y-height-11);
    ctx.beginPath();ctx.moveTo(-5,-3);ctx.lineTo(0,3);ctx.lineTo(5,-3);
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#543222';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#ffda85';ctx.lineWidth=2.5;ctx.stroke();ctx.restore();
  }
  impact();
  supportAnimation();
  drawActionName();
  scheduleStatusFrame();
}
function showStatus(text) { get('message').textContent=text; }
function display() {
  const u=inspected;
  get('portrait').src=portraitPath(u); get('rank').textContent=u.rank+' · Lv. '+u.level;
  get('unitName').textContent=u.name;
  get('weapon').textContent=u.model==='guard' ? u.weapon+' · '+villageSkillName(u)+' · '+rushLabel(u) : u.weapon;
  for(const [id,value,max] of [['hp',u.hp,u.maxHp],['mp',u.mp,u.maxMp]]) {
    get(id).max=max;get(id).value=value;get(id+'Value').textContent=fmt(value)+' / '+fmt(max);
  }
  get('strength').textContent=fmt(u.str);get('defense').textContent=fmt(u.def);
  const effects=[];
  if(u.defending) effects.push('Def · +30% DEF until next turn');
  if(u.valor) effects.push('Valor · +10% STR / DEF · '+(battle.valorUntil-battle.turn)+' rounds left');
  if(u.slipped) effects.push('Slipped · recovers next turn');
  if(u.dazeTurns) effects.push('Dazed · '+u.dazeTurns+' turn'+(u.dazeTurns===1?'':'s'));
  if(u.model==='guard' && battle.ordersGiven) effects.push('Battle Frenzy · +'+(u.level-soldierLevel)+' levels'+(u.level===battle.commander.level?' · capped':''));
  if(u===battle.commander) {
    const canBoost=battle.guards.some(ally=>ally.model==='guard' && standing(ally) && ally.level<u.level);
    const orderMana=skillCost(u);
    effects.push('Potions ×'+battle.potions+' · Battle Frenzy ('+orderMana+' MP) '+(!canBoost?'no levels to grant':u.mp<orderMana?'needs mana':battle.turn>=battle.orderReady?'ready':'from turn '+battle.orderReady));
  }
  get('effects').textContent=effects.join(' · ');
  get('phase').textContent='Turn '+battle.turn+' · '+(battle.phase==='guards'?'Royal guards':'Family');
  get('progress').textContent=battle.family.filter(a=>a.escaped).length+' escaped · 1 needed · '+battle.guards.filter(a=>a.hp<=0).length+'/6 enemies defeated';
  const locked=busy || !!battle.result || battle.phase!=='family' || !standing(selected) || selected.dazed;
  get('rootCommands').hidden=choosingSkill;
  get('skillCommands').hidden=!choosingSkill;
  get('openSkills').setAttribute('aria-expanded',String(choosingSkill));
  for(const button of document.querySelectorAll('[data-command]')) {
    const cmd=button.dataset.command;
    button.disabled=locked || (cmd==='move' ? selected.moved : (cmd==='wait' ? selected.acted && selected.moved : selected.acted)) ||
      (cmd==='herb' && (!battle.herbs || selected.hp===selected.maxHp)) || (cmd==='skill' && selected.mp<skillCost(selected));
    button.setAttribute('aria-pressed',String(mode===cmd || (cmd==='skills' && Boolean(aimedSkill()))));
    if(cmd==='herb') button.textContent='Herb ×'+battle.herbs;
    if(cmd==='skill') {
      button.textContent=villageSkillName(selected);
      button.title=villageSkillName(selected)+' · '+skillCost(selected)+' MP';
    }
    if(brotherTechniques[cmd]) {
      const technique=brotherTechniques[cmd];
      button.hidden=technique.owner!==selected.id;
      button.disabled=button.disabled || button.hidden || selected.mp<skillCost(selected,cmd);
      button.textContent=cmd==='piercingRush' && !button.hidden ? rushLabel(selected) : technique.name;
      button.title=technique.hint+(cmd==='piercingRush'?' 10% chance to daze each enemy for 1 turn.':'')+' · '+skillCost(selected,cmd)+' MP';
    }
    if(cmd==='backKick') {
      button.hidden=selected.id!=='general';
      button.disabled=button.disabled || button.hidden || selected.mp<skillCost(selected,cmd);
      button.title=villageSkillName(selected,cmd)+' · 2× damage · 1–2 squares in a straight line · '+skillCost(selected,cmd)+' MP';
    }
    if(cmd==='valor') {
      button.hidden=selected.id!=='general';
      const mana = skillCost(selected);
      button.disabled=button.disabled || button.hidden || battle.turn<battle.valorReady || selected.mp<mana;
      button.textContent='Valor · '+mana+' MP'+(battle.turn<battle.valorReady?' · T'+battle.valorReady:'');
      button.title='Team STR and DEF +10% for five rounds. Five-turn cooldown. Uses one action.';
    }
  }
  get('endTurn').disabled=busy || Boolean(battle.result) || battle.phase !== 'family';
  for(const btn of get('roster').children) {
    const a=battle.units.find(t=>t.id===btn.dataset.unit);
    btn.disabled=!standing(a)||busy||!!battle.result;
    btn.classList.toggle('spent',a.moved&&a.acted);
    btn.setAttribute('aria-pressed',String(a===inspected));
    btn.title=a.name+' · '+a.rank+' Lv. '+a.level+' · '+a.hp+' HP';
  }
  const result=battle.result;
  get('outcome').hidden=!result || busy;
  if(result) {
    get('resultTitle').textContent=result==='lost'?'GAME OVER!':'Mission complete';
    get('resultBody').textContent={escaped:battle.family.filter(u=>u.escaped).map(u=>u.name).join(', ')+' made it through the village entrance.','defeated-guards':'The commander and all five soldiers have been defeated. The road is open.',lost:'No family member remains on the field to complete the escape.'}[result];
  }
  paint();
}
function selectHero(u) {
  if(busy || !standing(u) || battle.result) return;
  choosingSkill=false;
  inspected=u;
  if(!u.enemy) {
    selected=u; mode='idle'; cursor={x:u.x,y:u.y};
    showStatus(u.name+' · Choose a command.');
  } else showStatus(u.name+' · '+u.rank+' Lv. '+u.level+' · '+u.weapon+' · '+fmt(u.hp)+' HP.');
  display();
}
async function setMode(cmd) {
  if(busy || battle.result || !standing(selected)) return;
  inspected=selected;
  choosingSkill=cmd==='skills';
  if(choosingSkill) {
    showStatus('Choose a skill for '+selected.name+'.');
    display();
    get('skillCommands').querySelector('button:enabled:not([hidden])').focus({preventScroll:true});
    return;
  }
  if(cmd==='wait') {
    mode='idle';
    selected.moved=selected.acted=true;showStatus(selected.name+' waits. Choose another relative or end the turn.');
  } else if(cmd==='defend') {
    if(!battle.defend(selected)) return;
    showStatus(selected.name+' takes a defensive stance · +30% DEF until the next family turn.');
    mode='idle';
  } else if(cmd==='valor' || cmd==='herb') {
    const session=battle, unit=selected;
    const amount=cmd==='herb' ? battle.heal(unit) : 0;
    if(cmd==='valor' ? !battle.castValor(unit) : !amount) return;
    const targets=cmd==='valor' ? battle.family.filter(standing) : [unit];
    showStatus(cmd==='valor'?'“BATTLE!” Valor grants +10% STR and DEF through turn '+(battle.valorUntil-1)+'.':unit.name+' recovered '+fmt(amount)+' HP.');
    busy=true;mode='idle';display();
    await tween({kind:cmd,unit,targets,amount},cmd==='valor'?1050:650,session);
    if(battle!==session) return;
    busy=false;
  } else {
    mode=cmd;
    const skill=aimedSkill();
    const action=skill?villageSkillName(selected,skill)+' · '+skillCost(selected,skill)+' MP':cmd==='attack'?selected.weapon:'';
    const instruction=brotherTechniques[cmd]?.hint;
    if(cmd==='piercingRush') {
      cursor={x:selected.x,y:selected.y};
      showStatus(action+' · '+rushPrompt(selected));
    } else if(instruction) {
      const prompt=battle.targets(selected,skill).length?'Choose a highlighted guard.':'No target in reach.';
      showStatus(action+' · '+instruction+' '+prompt);
    } else showStatus(cmd==='move'?'Choose a blue tile. Gold tiles mark the village entrance.':action+' · '+(battle.targets(selected,skill).length?'Choose a highlighted guard.':'Move closer to a guard.'));
  }
  display();
  if(cmd==='move') { cursor={x:selected.x,y:selected.y}; field.focus({preventScroll:true}); }
  else if(aimedSkill()) field.focus({preventScroll:true});
}
function closeSkills() {
  choosingSkill=false;
  showStatus(selected.name+' · Choose a command.');
  display();
  get('openSkills').focus({preventScroll:true});
}
get('skillBack').onclick=closeSkills;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && choosingSkill && !document.querySelector('dialog[open]')) {
    e.preventDefault(); closeSkills();
  }
});
function tween(effect, duration, session) {
  if(reduced.matches) {
    if(effect.kind==='move' || (effect.kind==='strike' && !effect.skill && effect.attacker.model!=='commander')) return Promise.resolve();
    visual={...effect,t:.55};paint();
    return new Promise(resolve=>setTimeout(()=>{
      if(battle===session){visual=null;paint();}
      resolve();
    },effect.kind==='slip'?duration:400));
  }
  return new Promise(resolve=>{
    const start=performance.now();
    function frame(time) {
      if(battle!==session) {resolve();return;}
      effect.t=Math.max(0, Math.min(1, (time - start) / duration));visual=effect;paint();
      if(effect.t<1 && !reduced.matches) requestAnimationFrame(frame);
      else {visual=null;resolve();}
    }
    requestAnimationFrame(frame);
  });
}
const slipLines={en:'Oh no, I slipped!', my:'ဟဲ့ ဟဲ့၊ ချော်ပြီ!'};
const slipLanguage=get('slipLanguage'), slipSpeech=get('slipSpeech');
slipLanguage.value=villageMyanmar?'my':'en';
slipLanguage.onchange=()=>{
  const url=new URL(location.href);
  url.searchParams.set('lang',slipLanguage.value);
  history.replaceState(history.state,'',url);
};
async function playSlip(unit,session) {
  slipSpeech.lang=slipLanguage.value;
  slipSpeech.textContent=slipLines[slipLanguage.value];
  slipSpeech.hidden=false;
  const foot=project(unit.x,unit.y), width=field.clientWidth;
  const actorX=foot.x*width/1200;
  const left=Math.max(3,Math.min(width-slipSpeech.offsetWidth-3,actorX-slipSpeech.offsetWidth/2));
  slipSpeech.style.left=left+'px';
  slipSpeech.style.top=Math.max(3,(foot.y-unitHeight[unit.model]-6)*field.clientHeight/675-slipSpeech.offsetHeight)+'px';
  slipSpeech.style.setProperty('--tail',Math.max(6,Math.min(slipSpeech.offsetWidth-12,actorX-left-4))+'px');
  showStatus(unit.name+' slipped and can act again next turn.');
  await tween({kind:'slip',unit},1450,session);
  if(battle===session) slipSpeech.hidden=true;
}
async function walk(u,x,y,session) {
  const movement=battle.move(u,x,y);
  if(!movement) return false;
  const points=[movement.from,...movement.path];
  await tween({kind:'move',unit:u,points},Math.min(650,points.length*125),session);
  if(movement.slipped && session===battle) await playSlip(u,session);
  return true;
}
async function hit(u,target,skill,session) {
  const name=skill?villageSkillName(u,skill):u.weapon;
  if(skill) {
    showStatus(u.name+' · '+name);
    await tween({kind:'announce',unit:u,name},320,session);
    if(battle!==session) return;
  }
  let hpBeforeHit=target.hp;
  const result=battle.strike(u,target,skill);
  if(!result) return;
  let hitIndex=0;
  for(const damage of result.hits){
    let duration=skill==='backKick'?900:u.enemy?470:650;
    if (skill && u.weapon==='Spear') duration=u.id==='pyae'?[265,300,465][hitIndex]:245;
    await tween({kind:'strike',attacker:u,target,damage,skill,name:skill?name:null,hitIndex,hpBeforeHit,hookHand:result.hookHand,critical:result.critical,shoulder:result.shoulder,pushedFrom:result.pushedFrom,collidedWith:result.collidedWith},duration,session);
    if(session!==battle) return;
    hpBeforeHit-=damage;
    hitIndex++;
  }
  let outcome=' ('+fmt(target.hp)+' HP left).';
  if(!target.hp) outcome=' · defeated.';
  else if(result.shoulder) outcome=(result.pushedFrom?' · pushed back 1 tile':' · held in place')+' and dazed for 2 turns.';
  else if(result.dazed) outcome=' · dazed for one turn.';
  if(result.collidedWith) outcome+=' '+result.collidedWith.name+' was caught in the collision and dazed for 2 turns.';
  showStatus(u.name+' · '+name+(result.critical?' · Critical!':'')+' · '+result.hits.map(fmt).join(' + ')+' damage to '+target.name+outcome);
}
function rushLabel(unit) {
  return villageSkillName(unit,'piercingRush')+' · '+rushRanks[unit.model].name;
}
async function playRush(unit,rush,session) {
  const name=rushLabel(unit);
  if(rush.slipped) {
    await tween({kind:'move',unit,points:[rush.from,rush.landing]},250,session);
    if(session!==battle) return;
    await playSlip(unit,session);
    if(session!==battle) return;
    showStatus(unit.name+' slipped during '+name+' and can act again next turn.');
  } else {
    await tween({kind:'rush',unit,name,...rush},860,session);
    if(session!==battle) return;
    const impacts=rush.hits.map(({target,damage,dazed})=>
      target.name+' −'+fmt(damage)+(dazed?' (dazed)':target.hp?'':' (defeated)'));
    showStatus(unit.name+' · '+name+' · '+impacts.join(' · '));
  }
}
async function activate(x,y,unit=battle.at(x,y)) {
  if(busy || battle.result || battle.phase!=='family') return;
  if(choosingSkill) { if(unit) selectHero(unit); return; }
  const rushAim=mode==='piercingRush' && battle.rushLineAt(selected,x,y);
  if(!rushAim && unit && (!unit.enemy || (mode!=='attack' && !aimedSkill()))) {selectHero(unit);return;}
  if(!standing(selected) || selected.dazed) return;
  const session=battle;
  if(mode==='piercingRush') {
    const rush=battle.rush(selected,x,y);
    if(!rush) {showStatus(rushPrompt(selected));return;}
    const unit=selected;
    busy=true;mode='idle';display();
    await playRush(unit,rush,session);
    if(session!==battle) return;
    if(unit.escaped) selected=battle.family.find(standing) || unit;
    inspected=selected;
  } else if(unit?.enemy) {
    const skill=aimedSkill();
    if(selected.acted || (skill && selected.mp<skillCost(selected,skill)) || !inReach(selected,unit,skill)) {
      inspected=unit;showStatus(unit.name+' · Out of reach or action unavailable.');display();return;
    }
    busy=true;inspected=selected;display();await hit(selected,unit,skill,session);
  } else if(mode==='move' && !selected.moved && battle.routes(selected).get(squareKey(x,y))?.length) {
    busy=true;display();await walk(selected,x,y,session);
    if(session!==battle) return;

    showStatus(selected.name+(selected.slipped?' slipped and can act again next turn.':selected.escaped?' reached the village entrance.':' moved. Choose an action or another relative.'));
    if(selected.escaped) selected=battle.family.find(standing) || selected;
    inspected=selected;mode='idle';
  } else {showStatus(mode==='move'?'Choose an unoccupied blue tile within three steps.':mode==='idle'?'Choose Move, Attack, Skills, or Def.':'Choose a guard marked in gold.');return;}
  if(session===battle && ['escaped','defeated-guards'].includes(battle.result)) await gateEnding(session);
  if(session===battle){busy=false;display();}
}
async function endTurn() {
  if(busy || !battle.startGuards()) return;
  choosingSkill=false;
  const session=battle;busy=true;showStatus('The royal guards advance.');display();
  const notices=[];
  for(const guard of battle.guards.filter(standing)) {
    if(battle!==session || battle.result) break;
    if(guard.dazed){
      notices.push(guard.name+' missed its turn (dazed).');
      showStatus(notices.at(-1));
      await tween({kind:'daze',unit:guard,targets:[guard]},500,session);
      continue;
    }
    let rushLine=battle.guardRush(guard);
    if(!rushLine) {
      const dest=battle.guardDestination(guard);
      if(dest) await walk(guard,dest.x,dest.y,session);
    }
    if(battle!==session) return;
    if(guard.dazed) { notices.push(guard.name+" slipped in a puddle."); continue; }
    rushLine ??= battle.guardRush(guard);
    if(rushLine) {
      const {x,y}=rushLine.landing;
      const rush=battle.rush(guard,x,y);
      inspected=guard;
      await playRush(guard,rush,session);
      if(battle!==session) return;
      notices.push(get('message').textContent);
      display();
      continue;
    }
    const support=guard===battle.commander ? battle.commanderAction() : null;
    if(support){
      notices.push(support.kind==='order'?'“FIGHT!” Battle Frenzy raised the soldiers to level '+support.targets[0].level+'.':'Commander used a potion on '+support.targets[0].name+' (+'+support.amount+' HP).');
      inspected=support.kind==='potion'?support.targets[0]:guard;
      showStatus(notices.at(-1));display();
      await tween({...support,unit:guard},support.kind==='order'?1050:700,session);
      continue;
    }
    const target=battle.targets(guard).sort((a,b)=>distance(guard,a)-distance(guard,b)||a.hp-b.hp)[0];
    if(target) {
      const doubleThrust = guard.model==='guard' && guard.mp>=skillCost(guard) && target.hp>villageDamage(guard,target);
      const crossSlash=battle.crossSlashReady(guard);
      if(guard===battle.commander) battle.crossSlashNext=!crossSlash;
      await hit(guard,target,doubleThrust || crossSlash,session);
      if(battle===session && guard===battle.commander) notices.push(get('message').textContent);
    } else if(battle.defend(guard)) {
      notices.push(guard.name+' defends.');
      showStatus(guard.name+' braces behind his weapon · +30% DEF.');
    }
    if(battle!==session) return;
    display();
  }
  if(session!==battle) return;
  if (battle.result==='lost') {
    gateScene='defeat';
    paint();
    await gateDialogue(session.commander,villageText('General…\nYou’re old now.\nSoldiers, let’s end it here.','စစ်သူကြီး…\nအသက်ကြီးသွားပြီပဲ။\nတပ်သားတို့၊ ဒီမှာပဲ အဆုံးသတ်လိုက်ကြ။'));
    if (battle!==session) return;
    get('gateTalk').hidden=true;
  }
  battle.nextRound();busy=false;
  selected=battle.family.find(u=>standing(u) && !u.dazed)||battle.family.find(standing)||selected;inspected=selected;mode='idle';
  if(!battle.result) showStatus('Turn '+battle.turn+' · '+(notices.length?notices.join(' '):'Choose a relative, then move or attack.'));
  display();
}
function placeSpeakerBubble(panel,canvas,headX,headY,figureHeight,commander){
 const width=canvas.clientWidth,height=canvas.clientHeight;
 const x=headX*width/1200,y=headY*height/675;
 const gap=10,margin=4,boxW=panel.offsetWidth,boxH=panel.offsetHeight;
 const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
 const bodyH=figureHeight*height/675, beside=bodyH*.42+gap;
 const leftSpace=x-beside-margin, rightSpace=width-x-beside-margin;
 const sideFits=Math.max(leftSpace,rightSpace)>=boxW;
 const side=sideFits && (commander || y<boxH+gap+margin);
 let left,top,arrow;
 if(side) {
   const toLeft=leftSpace>=rightSpace;
   left=toLeft ? x-beside-boxW : x+beside;
   top=clamp(y+bodyH*.28-boxH*.85,margin,height-boxH-margin);
   arrow=toLeft?'right':'left';
   panel.style.setProperty('--pointer-y',clamp(y+bodyH*.28-top,15,boxH-15)+'px');
 } else {
   const above=y>=boxH+gap+margin || y>height-y-bodyH;
   top=clamp(above?y-gap-boxH:y+bodyH+gap,margin,height-boxH-margin);
   left=clamp(x-boxW/2,margin,width-boxW-margin);
   arrow=above?'bottom':'top';
   panel.style.setProperty('--pointer-x',clamp(x-left,14,boxW-14)+'px');
 }
 panel.style.left=left+'px';panel.style.top=top+'px';
 panel.dataset.arrow=arrow;
}
let villageSpeaker;
function positionVillageDialogue(){
 const panel=get('gateTalk');
 if(panel.hidden||!villageSpeaker) return;
 const p=actorPosition(villageSpeaker);
 const height=unitHeight[villageSpeaker.model];
 const kneeling=gateScene==='defeat'?!villageSpeaker.enemy:gateScene&&villageSpeaker.enemy;
 const figureH=height*(kneeling ? .72 : 1);
 placeSpeakerBubble(panel,field,p.x,p.y-figureH,figureH,villageSpeaker.model==='commander');
}
const villageLayout=new ResizeObserver(positionVillageDialogue);
villageLayout.observe(field);
villageLayout.observe(get('gateTalk'));
async function gateDialogue(unit,line) {
  villageSpeaker=unit;
  get('gateFace').src=portraitPath(unit);
  get('gateSpeaker').textContent=unit.name;
  const lines=line.split('\n');
  let shown=1;
  const bubble=get('gateLine');
  bubble.replaceChildren();
  function appendLine(text) {
    const row=document.createElement('span');
    row.textContent=text;
    bubble.append(row);
    bubble.scrollTo({top:bubble.scrollHeight,behavior:reduced.matches?'instant':'smooth'});
  }
  appendLine(lines[0]);
  get('gateTalk').hidden=false;
  positionVillageDialogue();
  get('gateNext').focus({preventScroll:true});
  await new Promise(resolve=>{
    const timer=setInterval(()=>{
      if (shown<lines.length) appendLine(lines[shown++]);
      if (shown===lines.length) clearInterval(timer);
    },850);
    advanceDialogue=(finish=false)=>{
      clearInterval(timer);
      if (!finish && shown<lines.length) {
        while(shown<lines.length) appendLine(lines[shown++]);
      } else {advanceDialogue=null;resolve();}
    };
  });
}
get('gateNext').onclick=()=>advanceDialogue?.();
async function gateEnding(session) {
  gateScene='family';
  const survivors=session.family.filter(u=>u.hp>0);
  const speaker=survivors[0];
  survivors.forEach(u=>{u.facing=1;});
  paint();
  await new Promise(resolve=>setTimeout(resolve,600));
  if (battle!==session) return;
  await gateDialogue(speaker,survivors.length===1?"I’ve made it through.":"Let’s leave.\nWe’ll deal with them later.");
  if (battle!==session) return;
  get('gateTalk').hidden=true;
  if (!reduced.matches) await tween({kind:'gateRun'},1100,session);
  if (battle!==session) return;
  gateScene='pursuit';
  paint();
  const officer=session.commander;
  if (officer) {
    const address = speaker.id==='general' ? villageText('....\nGeneral, you’re still very strong.\n','စစ်သူကြီး၊ သန်မာတုန်းပါလား။\n') : '';
    const pursuit = survivors.length===1
      ? villageText('Men!\nChase after him.','တပ်သားတို့၊\nသူ့နောက်ကို လိုက်ကြ။')
      : villageText('Men!\nChase after them.','တပ်သားတို့၊\nသူတို့နောက်ကို လိုက်ကြ။');
    await gateDialogue(officer,address+pursuit);
  }
  if (battle!==session) return;
  gateScene='';
  get('gateTalk').hidden=true;
}
function start(withOpening = false) {
  slipSpeech.hidden=true;
  choosingSkill=false;
  advanceDialogue?.(true); advanceDialogue=null; gateScene='';
  get('gateTalk').hidden=true;
  battle=new VillageBattle();busy=true;visual=null;selected=battle.family[0];inspected=selected;
  if (villageMyanmar) selected.name='စစ်သူကြီးဟောင်း မင်းစည်သူ';
  cursor={x:selected.x,y:selected.y};mode='idle';keyboard=false;
  const roster=get('roster');roster.replaceChildren();
  for(const unit of battle.units) {
    const b=document.createElement('button');b.type='button';b.dataset.unit=unit.id;b.setAttribute('aria-label',unit.name);
    if(unit.enemy) b.className='enemy';
    const img=document.createElement('img');img.src=portraitPath(unit);img.alt='';b.append(img);
    b.onclick=()=>activate(unit.x,unit.y,unit);roster.append(b);
  }
  showStatus('The level-60 commander holds the entrance. Escape with any one relative or defeat all six enemies.');
  display();
  if(withOpening === true && new URLSearchParams(location.search).get('from') === 'palace') {
    playVillageArrival(playVillageOpening);
  } else if(withOpening === true) playVillageOpening();
  else if(!get('missionBriefing').open) get('missionBriefing').showModal();
}
function playVillageOpening() {
  const briefing=get('missionBriefing');
  if(briefing.open) briefing.close();
  VillageOpening.play(() => { if(!briefing.open) briefing.showModal(); });
}
get('watchVillageOpening').onclick=playVillageOpening;
get('missionBriefing').addEventListener('cancel',event=>event.preventDefault());
get('beginVillage').onclick=async ()=>{
  const session=battle;
  get('missionBriefing').close();
  const [general,tint,pyae]=session.family;
  for(const [unit,line] of [
    [general,villageText('Sons, we must break through them quickly.','သားတို့၊ သူတို့ကို မြန်မြန် ဖောက်ထွက်ကြရမယ်။')],
    [tint,'Yes, we can’t let them surround us.'],
    [pyae,'Sure! Lead the way, Father!'],
    [session.commander,'Surround them!\nDo not let them escape!']
  ]){
    await gateDialogue(unit,line);
    if(battle!==session) return;
  }
  get('gateTalk').hidden=true;
  busy=false;
  display();
  field.focus({preventScroll:true});
};
function pick(event) {
  const r=field.getBoundingClientRect(),x=(event.clientX-r.left)*1200/r.width,y=(event.clientY-r.top)*675/r.height;
  const bodies=battle.units.filter(standing).sort((a,b)=>project(b.x,b.y).y-project(a.x,a.y).y);
  const u=bodies.find(u=>{
    const p=project(u.x,u.y), img=sprites.get(u.model+(u.knockedDown?'-kneel':u.defending?'-def':''));
    if (!img.naturalWidth) return false;
    const [, ,sw,sh,foot]=poseFrames[img.dataset.pose], scale=unitHeight[u.model]*(u.knockedDown ? .72 : u.defending ? .89 : 1)/sh;
    const sx=Math.floor(foot+(x-p.x)*u.facing/scale), sy=Math.floor(sh+(y-p.y)/scale);
    return sx>=0 && sx<sw && sy>=0 && sy<sh && spriteMask(img).pixels[(sy*sw+sx)*4+3]>70;
  });
  const body=u && {x:u.x,y:u.y,unit:u};
  if(body && (mode!=='piercingRush' || (u.enemy && battle.rushLineAt(selected,u.x,u.y)))) return body;
  for(let ty=firstVillageRow;ty<villageHeight;ty++) for(let tx=0;tx<villageWidth;tx++) {
    if(!onBoard(tx,ty) || !ctx.isPointInPath(tilePath(tx,ty),x*renderScale,y*renderScale)) continue;
    if(body && !battle.rushLineAt(selected,tx,ty)) return body;
    return {x:tx,y:ty};
  }
  return body;
}
field.addEventListener('click',e=>{keyboard=false;const p=pick(e);if(p) activate(p.x,p.y,p.unit);});
field.addEventListener('pointermove',e=>{
  if(busy) return; const p=pick(e), u=p && battle.at(p.x,p.y);
  const skill=aimedSkill(), count=strikeCount(selected,skill);
  const reachable=u && (skill==='piercingRush'?battle.rushLineAt(selected,u.x,u.y):inReach(selected,u,skill));
  field.title=u?u.name+' · Lv. '+u.level+(u.enemy && reachable?' · '+(count>1?count+' × ':'')+fmt(villageDamage(selected,u,skill))+' forecast damage':''):(p && wetTile(p.x,p.y)?'Wet ground · 10% slip chance':'');
});
field.addEventListener('keydown',e=>{
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(dir) {
    e.preventDefault();keyboard=true;
    const x=cursor.x+dir[0], y=cursor.y+dir[1];
    if(onBoard(x,y)) cursor={x,y};
    paint();
  }
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(cursor.x,cursor.y);}
});
document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>setMode(b.dataset.command));
get('guide').onclick=()=>get('brief').showModal();get('closeGuide').onclick=()=>get('brief').close();
get('endTurn').onclick=endTurn;get('restart').onclick=start;get('replay').onclick=start;
start(true);
