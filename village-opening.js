// Episode 3, pp. 3–6 (the bridge), and Episode 4, pp. 1–4, 8–10 (hut and trail).
// The scene clock drives positions, joint poses, projectiles and text together.
const VillageOpening = (() => {
  const dialog=document.getElementById('villageOpening'), canvas=document.getElementById('openingMap');
  const ctx=canvas.getContext('2d'), line=dialog.querySelector('.opening-line'), title=document.getElementById('openingTitle');
  const picker=document.getElementById('openingScene'), pause=document.getElementById('openingPause');
  const next=document.getElementById('openingNext'), skip=document.getElementById('openingSkip');
  const my=/^(my|mm)$/.test(new URLSearchParams(location.search).get('lang')||'');
  const tr=(en,mm)=>my?mm:en;
  const names={
    general:tr('General Min Sithu','စစ်သူကြီးဟောင်း မင်းစည်သူ'),tint:tr('Nga Tint','ငတင့်'),pyae:tr('Nga Pyae Wa','ငပြည့်ဝ'),
    maya:tr('A May Mya','အမေမြ'),mother:tr('Princess Pyin Sa','မင်းသမီး ပဉ္စ'),kan:tr('Mg Kan','မောင်ကံ')
  };
  const scenes=[
    {id:'bridge', title:tr('The village bridge','ရွာတံတား'),duration:27,lines:[
      [2.2,5.8,'pyae',tr('Brother, how do I always end up with the heaviest bundle?','အစ်ကိုရေ၊ ဘာလို့ အလေးဆုံးထင်းစည်းက ကျွန်တော့်ဆီပဲ အမြဲရောက်လာတာလဲ။')],
      [5.8,9.2,'tint',tr('You spent the day talking. Now you can carry the wood.','တစ်နေ့လုံး စကားပဲပြောနေတာကိုး။ အခုတော့ ထင်းထမ်းပေါ့ကွာ။')],
      [9.5,12,'general',tr('Stop. Do you hear that?','ခဏရပ်။ ကြားလား။')],
      [12,15.3,'tint',tr('Torches on the road. Armed men.','လမ်းပေါ်မှာ မီးတုတ်တွေ။ လက်နက်ကိုင်တွေပါလား။')],
      [15.3,19.1,'general',tr('Look at their formation. Those are Royal Guards.','သူတို့တန်းစီလာပုံကို ကြည့်။ ဒါ တော်ဝင်အစောင့်တွေပဲ။')],
      [19.1,22,'pyae',tr('Quick! We have to warn them!','မြန်မြန်။ ရွာထဲကို အမြန်သတိပေးရမယ်။')]
    ]},
    {id:'hut',title:tr('Inside the hut','တဲအိမ်အတွင်း'),duration:58.5,lines:[
      [1,3.7,'maya',tr('What’s happened?','ဘာဖြစ်လာကြတာလဲ။')],
      [3.7,6.8,'general',tr('The king’s men are in the village.','ဘုရင့်စစ်သည်တွေ ရွာထဲရောက်နေပြီ။')],
      [6.8,10,'mother',tr('Here? Already? General, will they find us?','ဒီကို ရောက်နေပြီလား။ စစ်သူကြီး၊ သူတို့ ကျွန်မတို့ကို ရှာတွေ့သွားမှာလား။')],
      [10,14.2,'general',tr('They’re searching every house. If we stay, they will. We have to leave now.','တစ်အိမ်တက်ဆင်း လိုက်ရှာနေတာ။ ဒီမှာ ဆက်နေရင် တွေ့သွားလိမ့်မယ်။ အခုထွက်မှ ဖြစ်မယ်။')],
      [14.2,18.7,'mother',tr('I can’t make that climb. Take my son.','ကျွန်မ ဒီတောင်ကို မတက်နိုင်ဘူး။ ကျွန်မသားလေးကို ခေါ်သွားပါ။')],
      [18.7,22.1,'maya',tr('I’ll carry him, my lady.','မင်းသမီး၊ သားတော်လေးကို ကျွန်မ ချီသွားပါမယ်။')],
      [22.1,25.3,'general',tr('Mg Kan. Get the two bags.','မောင်ကံ၊ အထုပ်နှစ်ထုပ် ယူခဲ့။')],
      [25.3,27.5,'kan',tr('Yes, Grandpa!','ဟုတ်ကဲ့၊ အဘိုး။')],
      [38,40.9,'tint',tr('Stay close to Grandma.','အဘွားနားက မခွာနဲ့နော်။')],
      [40.9,44.1,'kan',tr('Aren’t you coming, Pa?','အဖေက လိုက်မလာဘူးလား။')],
      [44.1,48.1,'tint',tr('I’m staying with Madam. Grandpa and your uncle are staying too.','အဖေက မင်းသမီးနဲ့ ဒီမှာ နေခဲ့မယ်။ အဘိုးနဲ့ ဦးလေးလည်း နေခဲ့မယ်။')],
      [48.1,50.8,'pyae',tr('I’ll watch the door.','တံခါးဝကို ကျွန်တော် ကြည့်ထားမယ်။')],
      [50.8,54.6,'mother',tr('Go while he’s asleep.','သားလေး အိပ်နေတုန်း သွားကြပါ။')]
    ]},
    {id:'trail',title:tr('The mountain path','တောင်ပေါ်လမ်း'),duration:24,lines:[
      [20.8,23.2,'kan',tr('Grandma, wait for me!','အဘွားရေ၊ ကျွန်တော့်ကို စောင့်ဦး။')]
    ]}
  ];
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,k)=>a+(b-a)*k;
  const progress=(t,a,b)=>clamp((t-a)/(b-a));
  const smooth=x=>x*x*(3-2*x);
  const approach=(t,a,b)=>smooth(progress(t,a,b));
  const imgs={}, poses=new Map();
  let assets,part=0,clock=0,paused=false,ready=false,frame=0,prior=0,complete=null,lastLine=null;

  function picture(key,url){
    const im=new Image(); im.src=url;
    return im.decode().then(()=>{imgs[key]=im;});
  }
  function load(){
    if(!assets) assets=Promise.allSettled([
      ...scenes.map(s=>picture(s.id,'assets/game/village-opening/'+s.id+'.webp')),
      picture('glance','assets/game/village-opening/kan-look-downhill.webp?v=eyes-down-trail'),
      ...hutKanSheets.map(key=>picture(key,'assets/game/village-opening/'+key+'.webp')),
      ...['general','tint','pyae'].map(id=>picture('wood-work-'+id,
        'assets/game/village-opening/wood-work-'+id+'-fallback.webp')),
      ...['general','tint','pyae','guard'].map(id=>picture(id,'assets/game/village/'+id+'.webp')),
      ...Object.entries({kan:'kan',mother:'mother',maya:'maya'}).map(([id,file])=>
        picture(id,'assets/game/village-opening/'+file+'-fallback.webp')),
      PalaceMotion.ready
    ]);
    return assets;
  }
  function shadow(x,y,w){
    ctx.fillStyle='rgba(28,17,25,.32)';ctx.beginPath();ctx.ellipse(x,y,w,w*.23,0,0,Math.PI*2);ctx.fill();
  }
  function imageAt(key,x,y,h,facing=1){
    const im=imgs[key]; if(!im)return;
    ctx.save();ctx.translate(x,y);ctx.scale(facing,1);const w=h*im.width/im.height;
    ctx.drawImage(im,-w/2,-h,w,h);ctx.restore();
  }
  // Sample each rig on demand. Bounded-phase caching lets six actors share the map
  // at phone frame rates, and keeps bone movement tied to distance travelled.
  function poseFor(model,action,cycles,amount,gather,throwProgress,slope=0,pack,bundle=0,yaw=0){
    const phase=Math.floor(((cycles%1)+1)%1*18), fold=Math.round(gather*16);
    // The illustrated GLBs have shallow depth: keep their faces and torsos
    // readable instead of rotating them edge-on like cardboard silhouettes.
    const turn=Math.round(clamp(yaw,-.42,.42)*24)/24;
    const toss=throwProgress===undefined?-1:Math.round(throwProgress*28);
    const incline=Math.round(slope*5)/5, reach=pack===undefined?-1:Math.round(pack*32);
    const key=[model,action,phase,amount,fold,toss,incline,reach,bundle,turn].join('/');
    if(poses.has(key))return poses.get(key);
    const tile=document.createElement('canvas');tile.width=288;tile.height=310;
    const g=tile.getContext('2d');g.translate(144,270);let hand;
    const pose={action,amount,slope:incline,pack:reach/32,bundle,yaw:turn,cycles:phase/18,seconds:phase/18*2,gather:fold/16,
      onGrip:(x,y)=>{hand=[x/215,y/215];}};
    if(toss>=0)pose.throwProgress=toss/28;
    if(!PalaceMotion.draw(g,model,215,pose))return null;
    const result={tile,hand}; if(poses.size>=420)poses.delete(poses.keys().next().value);
    poses.set(key,result);return result;
  }
  function ellipse(x,y,rx,ry,fill,stroke){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function logs(a){
    const h=a.h;ctx.save();ctx.translate(a.x,a.y);ctx.scale(a.face*h/155,h/155);
    ctx.translate(-23,-90+(a.speed?Math.sin(a.cycles*2*Math.PI)*1.4:0));ctx.rotate(-.27);
    for(const [dx,dy] of [[0,-12],[-4,0],[2,9]]){
      ctx.fillStyle='#704428';ctx.strokeStyle='#3d291f';ctx.lineWidth=1.7;
      ctx.beginPath();ctx.roundRect(-34+dx,dy-6,64,13,6);ctx.fill();ctx.stroke();
      ellipse(-29+dx,dy,5,6,'#d0a168','#643d22');ellipse(-28+dx,dy,2,3,null,'#996739');
    }
    ctx.strokeStyle='#c7aa72';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-4,-18);ctx.lineTo(-4,16);ctx.stroke();ctx.restore();
  }
  function actor(id,model,x,y,h,face=1,dist=0,speed=0,action='walk'){
    return {id,model,x,y,h,face,cycles:dist/(h*PalaceMotion.stride(model,action)),speed,action};
  }
  function drawActor(a){
    shadow(a.x,a.y+1,a.h*.18);
    if(a.logs)logs(a);
    if(a.glance && imgs.glance){imageAt('glance',a.x,a.y,a.h*1.12,a.turnWidth);return;}
    if(a.id==='kan' && part===1 && hutKanReady()){drawHutKan(a);return;}
    const kneel=a.gather||0;
    const folded=a.packing ? packPose(a.packing.lift,a.packing.bundle)
      : kneel ? poseFor('trail-kan-kneel','adjust-pasoe',clock*.64,0,0) : null;
    const blend=folded?smooth(clamp((kneel-.15)/.65)):0;
    // Small test steps for the shallow storybook rigs. Keep animation
    // distance phase in sync with the reduced foot excursion below.
    const pose=blend===1?folded:poseFor(a.model,a.action,a.cycles,a.speed?(a.strideScale||1):0,Math.min(.40,kneel),a.toss,a.slope,undefined,0,a.yaw||0);
    if(!pose){
      const fallback=a.id.startsWith('royal')?'guard':a.id;
      imageAt(imgs[a.model]?a.model:fallback,a.x,a.y,a.h,a.face*(a.turnWidth??1));
      return;
    }
    const scale=a.h/215;
    ctx.save();ctx.translate(a.x,a.y);ctx.scale(scale*a.face*(a.turnWidth??1),scale);
    if(blend<1){ctx.globalAlpha=1-blend;ctx.drawImage(pose.tile,-144,-270);}
    if(blend>0){ctx.globalAlpha=blend;ctx.scale(.72,.72);ctx.drawImage(folded.tile,-144,-270);}
    ctx.restore();
    // Keep the bag grip on the same pixel as the *drawn* skinned hand.
    // The previous .72 multiplier detached the pouch from Mg Kan's fingers.
    if(a.packing && folded?.hand) a.grip=[a.x+a.face*folded.hand[0]*a.h,a.y+folded.hand[1]*a.h];
    if(pose.hand)a.hand=[a.x+a.face*a.h*pose.hand[0],a.y+a.h*pose.hand[1]];
  }
  function world(){
    const bg=imgs[scenes[part].id];if(bg)ctx.drawImage(bg,0,0,1280,720);
    else{ctx.fillStyle='#343644';ctx.fillRect(0,0,1280,720);}
  }
  // Center of the dirt lane, plank deck and the turn between the two stilt huts.
  const bridgeRoad=[[-250,744],[20,636],[247,526],[460,429],[570,390],
                    [800,320],[1040,268],[1095,249],[1140,231],[1174,210]];
  const bridgeHeight=y=>42+(y-200)*.316;
  function roadAt(x){
    let strides=0;
    for(let i=1;i<bridgeRoad.length;i++){
      const [ax,ay]=bridgeRoad[i-1],[bx,by]=bridgeRoad[i];
      const delta=clamp(x-ax,0,bx-ax),slope=(by-ay)/(bx-ax),y=ay+delta*slope;
      // Integrate dx/height over the perspective change: planted feet keep
      // the same map speed as a character recedes across the bridge.
      const h0=bridgeHeight(ay),h1=bridgeHeight(y);
      strides+=delta && (Math.abs(h1-h0)<.01 ? delta/h0 : delta*Math.log(h1/h0)/(h1-h0));
      if(x<=bx||i===bridgeRoad.length-1)return {y,slope,strides,h:h1};
    }
  }
  function bridge(t){
    const units=[];
    for(const [i,id] of ['pyae','tint','general'].entries()){
      const walk=progress(t,0,8.8),run=progress(t,21.75+i*.09,26.68-i*.12);
      const start=32+i*76, stop=413+i*65, end=1134+i*17;
      const x=lerp(lerp(start,stop,walk),end,run),r=roadAt(x);
      const moving=t<8.8 || run>0&&run<1, face=t>9.2+i*.17&&t<21.75?-1:1;
      const lane=[.075,-.07,.01][i];
      const roadX=x>1110?1110+(x-1110)*.25:x;
      const unit=actor(id,'wood-work-'+id,roadX,r.y+lane*r.h,r.h,face,0,moving,run>0?'run':'walk');
      const origin=roadAt(run>0?stop:start);
      // Shorter, more frequent steps keep knee bends contained without
      // dragging the planted foot across the roadway.
      unit.strideScale=.62;
      unit.cycles=(r.strides-origin.strides)/(PalaceMotion.stride(unit.model,unit.action)*unit.strideScale)+i*.28;
      // A subtle three-quarter turn suggests the bridge direction without
      // collapsing these shallow illustrated meshes to paper-thin side views.
      // Ease to face the speaker when stopped, then back toward the village.
      const walkFacing=.34*(1-approach(t,8.15+i*.05,9.05+i*.05));
      const runFacing=.34*approach(t,21.52+i*.09,22.22+i*.09);
      unit.yaw=Math.max(walkFacing,runFacing);
      unit.slope=r.slope;unit.logs=t<21.75;units.push(unit);
    }
    if(t>8.4)for(let i=0;i<3;i++){
      const start=-85-i*43,end=230-i*66,p=progress(t,8.4+i*.4,16.9+i*.4);
      const x=lerp(start,end,p),r=roadAt(x);
      const guard=actor('royal'+i,'patrol',x,r.y+(i%2?.105:-.015)*r.h,r.h,1,0,p>0&&p<1);
      guard.strideScale=.52;
      guard.cycles=(r.strides-roadAt(start).strides)/(PalaceMotion.stride('patrol','walk')*guard.strideScale)+.31*i;
      // The approaching patrols face the direction they are walking as well.
      guard.yaw=.30*(1-approach(t,16.25+i*.40,17.35+i*.40));
      guard.slope=r.slope;units.push(guard);
    }
    return units;
  }
  const hutKanSheets=['kan8-style-walk','kan8-style-turn','kan8-style-pickup-a','kan8-style-pickup-b'];
  const hutKanReady=()=>hutKanSheets.every(key=>imgs[key]);
  // Pickup atlas coordinates of the skinned right hand, sampled with each pose.
  const hutKanHands=[[0.4309,0.6701],[0.4337,0.6706],[0.4412,0.679],[0.4521,0.6954],[0.4646,0.7187],[0.4768,0.7486],[0.487,0.7893],[0.4941,0.8279],[0.4981,0.8549],[0.499,0.8621],[0.4996,0.862],[0.5012,0.862],[0.5037,0.8616],[0.5069,0.8608],[0.5108,0.8593],[0.5149,0.8568],[0.5192,0.8532],[0.5234,0.8484],[0.5272,0.8424],[0.5305,0.8354],[0.5331,0.8276],[0.535,0.8193],[0.5361,0.8108],[0.5365,0.8027],[0.5364,0.7952],[0.5359,0.7888],[0.5353,0.7837],[0.5349,0.7803],[0.5346,0.7788],[0.5346,0.7788],[0.5346,0.7788],[0.5351,0.782],[0.5361,0.7907],[0.5365,0.8033],[0.5352,0.8179],[0.5317,0.8323],[0.526,0.8446],[0.5188,0.8536],[0.5113,0.859],[0.5048,0.8614],[0.5004,0.862],[0.499,0.8621],[0.499,0.8621],[0.4991,0.8621],[0.5001,0.862],[0.5021,0.8619],[0.5049,0.8614],[0.5084,0.8603],[0.5124,0.8584],[0.5167,0.8555],[0.5209,0.8514],[0.525,0.8461],[0.5286,0.8397],[0.5317,0.8323],[0.534,0.8243],[0.5355,0.8159],[0.5363,0.8075],[0.5365,0.7996],[0.5362,0.7925],[0.5357,0.7866],[0.5351,0.7821],[0.5347,0.7794],[0.5346,0.7788],[0.5346,0.7788],[0.5339,0.7743],[0.5304,0.7578],[0.5225,0.7347],[0.5089,0.7113],[0.4904,0.6971],[0.4695,0.6853],[0.4501,0.6755],[0.4362,0.6699],[0.4309,0.6701]];
  const hutKanSize=h=>h*1.22;
  const hutKanFloor=136/144;
  function hutPickupFrame(t){return Math.round(clamp(t-28.55,0,6)*12);}
  function hutKanGrip(frame,x,y,h){
    const [u,v]=hutKanHands[frame],size=hutKanSize(h);
    return [x+(u-.5)*size,y+(v-hutKanFloor)*size];
  }
  function drawHutKan(a){
    let sheet=0,frame=(a.face===1?13:0)+(a.speed?1+Math.floor(((a.cycles%1+1)%1)*12):0);
    if(a.pivot){
      sheet=1;
      frame=Math.round((a.pivot.reverse?1-a.pivot.phase:a.pivot.phase)*16);
    } else if(a.packing){
      const pickup=hutPickupFrame(clock);
      sheet=pickup<37?2:3;
      frame=pickup<37?pickup:pickup-37;
      a.grip=hutKanGrip(pickup,a.x,a.y,a.h);
    }
    const tile=216,size=hutKanSize(a.h);
    ctx.drawImage(imgs[hutKanSheets[sheet]],frame%8*tile,Math.floor(frame/8)*tile,tile,tile,
      a.x-size/2,a.y-size*hutKanFloor,size,size);
  }
  const wall={x:830,y:294,height:117};
  const bundleTimes=[[29.3,30.9],[32.1,33.7]];
  function packPose(lift,bundle){return poseFor('trail-kan-pack','pack',0,0,0,undefined,0,lift,bundle);}
  function packingAt(t){
    const bundle=t<31.05?0:1;
    const lift=bundle===0 ? approach(t,...bundleTimes[0])
      : t<32.1 ? 1-approach(t,31.05,31.95) : approach(t,...bundleTimes[1]);
    return {bundle,lift};
  }
  function hut(t){
    const door=progress(t,54.5,58.4),leave=progress(t,55.15,58.45);
    const toWall=approach(t,25.75,28.55),back=approach(t,34.6,37.8);
    const atWall=toWall-back,kx=lerp(862,wall.x,atWall),ky=lerp(548,wall.y,atWall);
    // Plant the feet before picking up the bags. A short pivot turns Mg Kan
    // toward them before the arm bends; don't snap-flip the body mid-reach.
    const facingBags=t>=28.20 && t<37.85, facingExit=t>=55.15;
    const kan=actor('kan','kan',lerp(kx,1183,leave),lerp(ky,316,leave),lerp(lerp(131,wall.height,atWall),93,leave),
      facingBags||facingExit?1:-1,237*(toWall+back)+460*leave,
      t>25.75&&t<28.55||t>34.6&&t<37.8||leave>0);
    const turnToBags=progress(t,27.75,28.55);
    const turnToFamily=progress(t,37.45,38.25);
    const turnToExit=progress(t,54.75,55.55);
    if(turnToBags>0 && turnToBags<1)kan.pivot={phase:turnToBags,reverse:false};
    else if(turnToFamily>0 && turnToFamily<1)kan.pivot={phase:turnToFamily,reverse:true};
    else if(turnToExit>0 && turnToExit<1)kan.pivot={phase:turnToExit,reverse:false};
    const bend=approach(t,28.55,29.18)*(1-approach(t,33.95,34.55));
    if(bend){kan.gather=bend;kan.packing=packingAt(t);kan.action='gather-pasoe';}
    const pyaeMove=approach(t,48.5,50.5);
    const positions=[actor('general','wood-general',378,481,172,1),actor('tint','wood-tint',255,536,180,1),
      actor('pyae','wood-pyae',lerp(1053,1135,pyaeMove),400,150,pyaeMove>0&&pyaeMove<1?1:-1,82*pyaeMove,pyaeMove>0&&pyaeMove<1),
      actor('mother','mother',543,418,155,1),
      actor('maya','maya',lerp(729,1180,door),lerp(470,318,door),lerp(167,118,door),door?1:-1,475*door,door>0),
      kan];
    return positions.filter(a=>(a.id==='maya'?door:a.id==='kan'?leave:0)<.996);
  }
  const trailFloor=x=>620-.304*x;
  const hiveAtGuard=13.52, guardFlees=15.7, kanCatchesUp=20.8;
  function trail(t){
    const up=progress(t,0,7.9),nextStep=progress(t,kanCatchesUp,24),gx=lerp(-75,248,progress(t,2.4,7.2))-405*progress(t,guardFlees,18.9);
    const kx=lerp(206,574,up)+657*nextStep;
    const mx=390+Math.min(t,9.3)*63+Math.max(0,t-9.3)*20,kh=141;
    const maya=actor('maya','maya',mx,trailFloor(mx)-11,clamp(184-mx*.051,110,170),1,mx-390,true);
    const lookingBack=t>=hiveAtGuard && t<kanCatchesUp;
    const kan=actor('kan','kan',kx,trailFloor(kx)+6,kh,lookingBack?-1:1,kx-206,t<7.9||nextStep>0,nextStep?'run':'walk');
    kan.gather=approach(t,8.44,8.94)*(1-approach(t,hiveAtGuard-.48,hiveAtGuard));
    if(kan.gather){kan.action='gather-pasoe';kan.speed=0;}
    kan.glance=lookingBack;
    // Turn about the planted feet as he looks downhill, then pivot uphill to follow Grandma.
    const turnAt=t<(hiveAtGuard+kanCatchesUp)/2?hiveAtGuard:kanCatchesUp;
    kan.turnWidth=1-.30*Math.sin(Math.PI*progress(t,turnAt-.14,turnAt+.14));
    const fleeing=t>=guardFlees;
    const guard=actor('royal',t>=hiveAtGuard?'trail-fright':'trail-guard',gx,trailFloor(gx)+5,159,fleeing?-1:1,
      (fleeing ? 248-gx : gx+75),(t>2.4&&t<7.2)||(fleeing&&t<18.9),fleeing?'run':'walk');
    guard.slope=fleeing?.304:-.304;
    if(t>7.05&&t<9.25){guard.action='throw';guard.toss=progress(t,7.05,9.25);}
    return [maya,kan,...(t>2.35&&t<18.95?[guard]:[])];
  }
  function pouch(x,y,h){
    ctx.save();ctx.translate(x,y);ctx.scale(h/29,h/29);ctx.lineWidth=1.6;ctx.strokeStyle='#66421d';
    ctx.beginPath();ctx.moveTo(-3,-22);ctx.bezierCurveTo(-22,-3,-13,3,0,2);
    ctx.bezierCurveTo(17,3,16,-8,4,-22);ctx.lineTo(7,-27);ctx.lineTo(-7,-27);ctx.closePath();
    const fill=ctx.createLinearGradient(-12,0,12,0);fill.addColorStop(0,'#97703b');fill.addColorStop(.45,'#edd6a1');fill.addColorStop(1,'#ad864c');
    ctx.fillStyle=fill;ctx.fill();ctx.stroke();ctx.strokeStyle='#795324';ctx.beginPath();ctx.moveTo(-5,-21);ctx.lineTo(5,-21);ctx.stroke();ctx.restore();
  }
  function drawHutKanBags(t,holder){
    for(const [i,[take,stored]] of bundleTimes.entries()){
      if(t>=stored || Boolean(holder)!==(t>=take))continue;
      const [x,top]=hutKanGrip(hutPickupFrame(take),wall.x,wall.y,wall.height);
      const shift=i*13;
      const drop=wall.y-top;
      if(!holder){
        shadow(x+shift,wall.y+1,drop*.6);
        pouch(x+shift,wall.y,drop*29/22);
      } else if(holder.grip){
        const [hx,hy]=holder.grip;
        ctx.save();ctx.globalAlpha=1-approach(t,stored-.22,stored);
        pouch(hx+shift*(1-approach(t,take,take+.22)),hy+drop,drop*29/22);
        ctx.restore();
      }
    }
  }
  function drawBundles(t,holder){
    if(hutKanReady()){drawHutKanBags(t,holder);return;}
    const scale=wall.height*.72;
    for(const [i,[take,stored]] of bundleTimes.entries()){
      if(t>=stored || Boolean(holder)!==(t>=take))continue;
      const floorGrip=packPose(0,i)?.hand;
      const x=wall.x+(floorGrip?.[0]??(.11+i*.15))*scale;
      const tieY=wall.y+(floorGrip?.[1]??-.13)*scale;
      const drop=wall.y-tieY;
      if(!holder) {shadow(x,wall.y+1,drop*.6);pouch(x,wall.y,drop*29/22);continue;}
      if(!holder.grip)continue;
      const [hx,hy]=holder.grip,lip=packPose(1,i)?.hand;
      ctx.save();
      if(holder.packing.lift>.68 && lip){
        const rim=holder.y+lip[1]*scale-2;
        ctx.beginPath();ctx.rect(0,0,1280,rim);ctx.clip();
      }
      pouch(hx,hy+drop,drop*29/22);
      ctx.restore();
      // Put the fingertips in front of the knot while their contact point
      // follows the very same forearm transform that moved the bag.
      const pose=packPose(holder.packing.lift,i);
      if(pose){
        ctx.save();ctx.beginPath();ctx.ellipse(hx,hy-1,scale*.030,scale*.022,0,0,Math.PI*2);ctx.clip();
        // Repaint just the fingertips with the same orientation and size as
        // the character underneath. Using the bag's .72 scale created a
        // second, misaligned arm that appeared to bend backwards.
        ctx.translate(holder.x,holder.y);ctx.scale(holder.face*holder.h/215,holder.h/215);
        ctx.drawImage(pose.tile,-144,-270);ctx.restore();
      }
    }
  }
  function blade(x,y,angle,size=1){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);
    ctx.lineWidth=1.4;ctx.strokeStyle='#2a2933';ctx.fillStyle='#d9e2e9';
    ctx.beginPath();ctx.moveTo(-3,-4);ctx.lineTo(29,-1);ctx.lineTo(36,-3);ctx.quadraticCurveTo(20,7,-3,4);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(2,-2);ctx.lineTo(26,0);ctx.stroke();
    ctx.fillStyle='#603d29';ctx.fillRect(-15,-2.5,14,5);ctx.fillStyle='#e5bc6a';ctx.fillRect(-4,-6,3,12);ctx.fillRect(-15,-3,2,6);ctx.restore();
  }
  // Fixed to an exposed bough in the backdrop, then free to fall and roll down the trail.
  const bough={x:800,y:185},hang={x:800,y:237},hitTime=9.45,release=8.16;
  function hivePosition(t){
    if(t<hitTime)return {...hang,angle:0};
    if(t<9.92){const k=progress(t,hitTime,9.92);return {x:hang.x+4*Math.sin(k*11),y:hang.y,angle:.16*Math.sin(k*11)};}
    if(t<10.78){const k=progress(t,9.92,10.78);return {x:lerp(800,781,k),y:lerp(hang.y,trailFloor(781)-25,k*k),angle:-.6*k};}
    const k=progress(t,10.78,hiveAtGuard),walk=k*(2-k),x=lerp(781,288,walk);
    return {x,y:trailFloor(x)-25-27*Math.abs(Math.sin(k*3*Math.PI))*(1-k),angle:-.6-15.3*walk};
  }
  function nest(t){
    const n=hivePosition(t);
    if(t<9.92){
      ctx.beginPath();ctx.moveTo(bough.x-2,bough.y-2);ctx.quadraticCurveTo(796,204,n.x,n.y-21);
      ctx.lineWidth=5;ctx.strokeStyle='#493928';ctx.stroke();ctx.strokeStyle='#b09b65';ctx.lineWidth=1.3;ctx.stroke();
    }
    if(t>=9.92)shadow(n.x,trailFloor(n.x),Math.max(8,24-(trailFloor(n.x)-n.y-25)*.08));
    ctx.save();ctx.translate(n.x,n.y);ctx.rotate(n.angle);ctx.lineWidth=1.6;
    for(let i=0;i<7;i++){
      const w=[11,18,23,25,24,20,12][i],y=-24+i*7;
      const grad=ctx.createLinearGradient(-w,0,w,0);
      grad.addColorStop(0,'#805023');grad.addColorStop(.38,'#e5b459');grad.addColorStop(.62,'#cb9343');grad.addColorStop(1,'#865123');
      ellipse(0,y,w,7.6,grad,'#735020');
    }
    ellipse(7,6,6,4,'#402917');ctx.restore();
    if(t>=hitTime&&t<9.92)blade(n.x-25,n.y+1,-.3,.7);
  }
  function sash(a,t){
    const loose=approach(t,6.9,8.35)*(1-approach(t,14.8,16.3));if(!loose)return;
    const length=11+29*loose, x=a.x+a.h*(.045+.12*a.gather),y=a.y-a.h*(.32-.10*a.gather);
    ctx.save();ctx.translate(x,y);ctx.rotate(-.16-.22*a.gather);
    ctx.beginPath();ctx.moveTo(-3,0);ctx.bezierCurveTo(10,12,-1,length*.7,13,length);
    ctx.lineTo(23,length-3);ctx.bezierCurveTo(6,length*.65,15,9,4,0);ctx.closePath();
    ctx.fillStyle='#71732f';ctx.fill();ctx.strokeStyle='#c0a258';ctx.lineWidth=1.4;ctx.stroke();ctx.restore();
  }
  function surprise(a,t){
    const x=a.x+a.h*.1,y=a.y-a.h*.86;
    ctx.save();ctx.translate(x,y);ctx.lineWidth=2.4;ctx.strokeStyle='#493120';ctx.fillStyle='#ffe099';
    for(const [dx,dy,r] of [[11,-12,-.3],[19,-3,.15],[20,7,.45]]){
      ctx.save();ctx.translate(dx,dy);ctx.rotate(r);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(12,-5);ctx.lineTo(11,-1);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    }
    ctx.font='bold 35px Georgia';ctx.lineWidth=4;ctx.strokeText('?',-3,-30);ctx.fillText('?',-3,-30);ctx.restore();
  }
  function swarm(t){
    const nest=hivePosition(14),k=approach(t,14.8,16.6);
    const retreat=progress(t,guardFlees,18.9);
    const guardX=248-405*retreat;
    const cx=lerp(nest.x,guardX+38,k),cy=lerp(nest.y,trailFloor(guardX)-117,k);
    if(t<=14.8||t>19.1)return;
    for(let i=0;i<30;i++){
      const born=progress(t,14.8+i*.018,15.7+i*.018);if(!born)continue;
      const r=(17+(i*19)%43)*born,a=t*(3+(i%4)*.44)+i*2.4;
      const x=cx+Math.cos(a)*r,y=cy+Math.sin(a*1.29)*r*.68;
      ctx.save();ctx.translate(x,y);ctx.rotate(.25*Math.cos(a));ctx.scale(.85,.85);
      ellipse(-1,-2.7,2.5,1.6+Math.abs(Math.sin(t*29+i))*2,'#e7f6ffe0');ellipse(1,0,4,2.4,'#f5c445','#392a19');
      ctx.fillStyle='#493119';ctx.fillRect(0,-2,1.6,4);ellipse(4,0,1.9,1.8,'#3b2d22');ctx.restore();
    }
  }
  function trailProps(t,cast){
    const g=cast.find(a=>a.id==='royal'),kan=cast.find(a=>a.id==='kan');
    if(kan && !kan.glance && kan.gather<.5)sash(kan,t);
    if(g&&t<release){
      const hand=g.hand||[g.x+18,g.y-g.h*.44];
      blade(hand[0],hand[1],t<7.05?-.8:-.8-1.2*Math.sin(Math.PI*progress(t,7.05,release)),.75);
    }
    if(t>=release&&t<hitTime){
      const k=progress(t,release,hitTime);
      // Evaluate the thrower's actual joint at release, including when the player skips ahead.
      const releasePose=poseFor('trail-guard','throw',0,0,0,progress(release,7.05,9.25));
      const hand=releasePose?.hand||[.14,-.48],x0=248+159*hand[0],y0=trailFloor(248)+5+159*hand[1];
      const x=lerp(x0,hang.x-17,k),y=lerp(y0,hang.y,k)-10*Math.sin(Math.PI*k);
      const angle=Math.atan2(hang.y-y0,hang.x-x0);
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      const streak=ctx.createLinearGradient(-51,0,-8,0);streak.addColorStop(0,'#ffe9a800');streak.addColorStop(1,'#fff0a8cb');
      ctx.fillStyle=streak;ctx.fillRect(-51,-1.5,43,3);ctx.restore();blade(x,y,angle,.87);
    }
    if(t>=hitTime&&t<hitTime+.22){
      const k=progress(t,hitTime,hitTime+.22);ctx.strokeStyle='rgba(255,231,145,'+(1-k)+')';ctx.lineWidth=3;
      for(let i=0;i<7;i++){const a=i*.897;ctx.beginPath();ctx.moveTo(hang.x+Math.cos(a)*(19+k*10),hang.y+Math.sin(a)*(19+k*10));
        ctx.lineTo(hang.x+Math.cos(a)*(31+k*12),hang.y+Math.sin(a)*(31+k*12));ctx.stroke();}
    }
    if(g && t>=hiveAtGuard && t<guardFlees){
      surprise(g,t);
      if(kan && !imgs.glance)surprise(kan,t);
    }
    swarm(t);
  }
  function dialogue(cue,cast){
    if(cue!==lastLine){
      lastLine=cue;line.hidden=!cue;
      if(cue){line.firstElementChild.textContent=names[cue[2]];line.lastElementChild.textContent=cue[3];}
    }
    if(!cue)return;
    const a=cast.find(a=>a.id===cue[2]);if(!a)return;
    const width=line.offsetWidth/(canvas.clientWidth||1)*100;
    const anchor=a.x/12.8, center=clamp(anchor,width/2+2,98-width/2);
    line.style.left=center+'%';line.style.top=clamp((a.y-a.h-20)/7.2,26,78)+'%';
    line.style.setProperty('--tail',clamp(50+(anchor-center)/Math.max(1,width)*100,8,90)+'%');
  }
  function render(){
    const t=clock,scene=scenes[part],cue=scene.lines.find(l=>t>=l[0]&&t<l[1])||null;
    ctx.save();
    if(part===1){
      const focus=approach(t,27.55,29.1)*(1-approach(t,34.2,37.6)), zoom=1+.46*focus;
      ctx.translate(-zoom*focus*(wall.x-640/1.46),-zoom*focus*(wall.y-360/1.46));
      ctx.scale(zoom,zoom);
    }
    world();
    const cast=[bridge,hut,trail][part](t);
    if(part===2)nest(t);
    if(part===1)drawBundles(t,null);
    for(const a of cast.sort((a,b)=>a.y-b.y)){
      if(cue?.[2]===a.id&&!a.speed&&!a.glance&&!a.packing){a.action='speak';a.cycles=t*.62;}
      drawActor(a);
      if(part===0&&a.id==='royal0'){
        const x=a.x+a.h*.20,y=a.y-a.h*.61;
        ctx.lineWidth=5;ctx.strokeStyle='#765032';ctx.beginPath();ctx.moveTo(x-8,y+26);ctx.lineTo(x,y);ctx.stroke();
        const flicker=2*Math.sin(t*13);ellipse(x,y-6,5,9+flicker,'#f5943b');ellipse(x+1,y-4,2.5,6,'#ffe897');
      }
      if(part===1&&a.packing)drawBundles(t,a);
    }
    if(part===2)trailProps(t,cast);
    ctx.restore();
    dialogue(cue,cast);
  }
  function select(index,time=0){
    part=index;clock=time;prior=0;picker.selectedIndex=index;title.textContent=scenes[index].title;
    canvas.setAttribute('aria-label',scenes[index].title);lastLine=undefined;render();
  }
  function finish(){
    if(!complete)return;
    const after=complete;complete=null;cancelAnimationFrame(frame);dialog.close();after();
  }
  function step(now){
    if(!complete||!ready)return;
    if(!paused&&!document.hidden){
      if(prior)clock+=(now-prior)/1000;
      if(clock>=scenes[part].duration){
        if(part===scenes.length-1){finish();return;}
        select(part+1);
      }
      render();
    }
    prior=now;frame=requestAnimationFrame(step);
  }
  function setPaused(value){
    paused=value;prior=0;pause.textContent=paused?tr('Resume','ဆက်ကြည့်ရန်'):tr('Pause','ခေတ္တရပ်');
  }
  function forward(){
    if(!ready)return;
    const stops=part===2?[2.4,7.05,release,hitTime,10.78,hiveAtGuard,14.8,guardFlees,18.9,kanCatchesUp]:scenes[part].lines.map(l=>l[0]);
    const to=stops.find(s=>s>clock+.12);
    if(to!==undefined){clock=to+.01;prior=0;render();}
    else if(part<2)select(part+1);else finish();
  }
  picker.onchange=()=>{if(ready)select(picker.selectedIndex);};next.onclick=forward;
  pause.onclick=()=>setPaused(!paused);skip.onclick=finish;
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
  document.addEventListener('visibilitychange',()=>{prior=0;});
  window.addEventListener('resize',()=>{if(complete&&ready)render();});
  if(my){document.querySelectorAll('.back-to-game').forEach(a=>a.textContent='← ဂိမ်းစာမျက်နှာသို့');dialog.lang='my';picker.previousElementSibling.textContent='ဇာတ်ဝင်ခန်း ရွေးချယ်ရန်';}
  [...picker.options].forEach((option,i)=>option.textContent=scenes[i].title);
  skip.textContent=tr('Skip to battle','တိုက်ပွဲသို့');next.textContent=tr('Next','ရှေ့သို့');
  const loading=dialog.querySelector('.opening-loading');
  function play(after){
    cancelAnimationFrame(frame);complete=after;ready=false;paused=false;clock=0;part=0;lastLine=null;
    title.textContent=scenes[0].title;picker.selectedIndex=0;line.hidden=true;
    loading.hidden=false;loading.textContent=tr('Entering the village…','ရွာထဲသို့ ဝင်နေသည်…');
    dialog.querySelector('.opening-stage').style.backgroundImage="url('assets/game/village-opening/bridge.webp')";
    picker.disabled=next.disabled=pause.disabled=true;setPaused(false);if(!dialog.open)dialog.showModal();
    Promise.all([load(), window.playGameSplash?.()]).then(()=>{
      if(complete!==after)return;
      ready=true;loading.hidden=true;picker.disabled=next.disabled=pause.disabled=false;
      select(0);frame=requestAnimationFrame(step);
    });
  }
  // Prepare the bridge while the preceding credits are on screen.
  if (new URLSearchParams(location.search).get('from') === 'palace') load();
  return {play};
})();
