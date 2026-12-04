(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const stage = el('palaceStory');
  const frame = el('frame');
  const art = 'assets/game/palace-opening/';
  const names = {
    saw: 'Prince Min Saw', seer: 'Pone Nar', guard: 'Palace Guard',
    mother: 'Princess Pyin Sa', maya: 'A May Mya', kan: 'Mg Kan', escort: 'Loyal Helper'
  };
  // Floor marks lead out between the outward-open leaf and the terrace.
  // Both actors line up on the interior boards before crossing the sill.
  const guardWait = [90.5,57.2];
  const terracePath = [guardWait,[95.97,54.8],[96.10,49],[96.90,42.8],[105.8,45.2]];
  const backdropUrl = room => art + room + '.webp' + (room === 'study' ? '?v=terrace-door' : '');
  const scenes = [
    {
      room: 'prologue', title: 'Prologue', cast: [],
      lines: [
        { text: 'On the night Little Mg Kyan was born, the earth shook. By morning, Prince Min Saw would send soldiers looking for a child he had never seen.' },
        { text: 'Mg Kan was three years old. He could not know that the little hand around his finger belonged to a future king. To him, Little Mg Kyan would grow up to be his little brother.' }
      ]
    },
    {
      room: 'study', title: 'The reading room', depthScale: .012,
      props: [
        { sprite: 'scroll-table', label: 'Low reading table with manuscripts and a bundle of spare scrolls', x: 35.6, y: 81, h: 16.5, bowl: true }
      ],
      cast: [
        { id: 'saw', sprite: 'saw-reading', x: 35, y: 74, h: 24 },
        { id: 'guard', sprite: 'palace-guard', portrait: 'palace-guard-portrait', x: 65, y: 71, h: 34, left: true, enters: 3, entrance: [...terracePath.slice().reverse(),[80,63],[65,71]] }
      ],
      lines: [
        { text: 'Long after the palace lamps were lit, Prince Min Saw sat reading.' },
        { text: 'The water trembled in its bowl. Then the whole room shook.', cue: 'quake' },
        { who: 'saw', text: 'Guard!', action: 'call' },
        { who: 'guard', text: 'Your Highness! The earth is shaking! Tiles are falling in the courtyard.' },
        { who: 'guard', text: 'People are fleeing into the streets. Please, Your Highness, the open courtyard is safer.' },
        { who: 'saw', text: 'Send help at once. Mobilise the army if necessary. Save as many people as you can.', action: 'command', cue: 'to-door' },
        { text: '', cue: 'outside' }
      ]
    },
    {
      room: 'sitting', title: 'The next morning · The prince’s living room',
      cast: [
        { id: 'saw', sprite: 'saw-throne', portrait: 'saw-seated', x: 80.5, y: 72, h: 38, left: true },
        { id: 'seer', sprite: 'pone-nar', portrait: 'pone-nar-portrait', x: 58, y: 70, h: 31, enters: 0, entry: [[-4,0],[-2,0],[0,0]] },
        { id: 'guard', sprite: 'palace-guard', portrait: 'palace-guard-portrait', x: 41, y: 65, h: 29, enters: 3, entry: [[-4,0],[-2,0],[0,0]] }
      ],
      lines: [
        { who: 'seer', text: 'A boy was born last night. One day he will sit on Bagan’s throne.', action: 'bow' },
        { who: 'saw', text: 'What is his name?' },
        { who: 'seer', text: 'I do not know.' },
        { who: 'saw', text: 'Find the boys born last night. Begin in the northern quarter. Search the palace too.' }
      ]
    },
    {
      room: 'chamber', title: 'The princess’s chamber',
      cast: [
        { id: 'mother', sprite: 'mother', x: 28, y: 71, h: 30 },
        { id: 'maya', sprite: 'maya', x: 44, y: 78, h: 29, left: true },
        { id: 'kan', sprite: 'kan', x: 53, y: 84, h: 20 },
        { id: 'escort', sprite: 'escort', x: 72, y: 69, h: 30, left: true, enters: 3, entry: [[4,-0.3],[2,-0.3],[0,0]] }
      ],
      lines: [
        { who: 'maya', text: 'Pyin Sa, listen. They’re knocking on doors. Come with me. I’ll carry the baby.', action: 'plead' },
        { who: 'mother', step: ['mother',36,73], text: 'Give me your arm, A May Mya. I can walk.' },
        { who: 'maya', step: ['kan',49,80], text: 'Mg Kan, stay beside me. We’re going together.' },
        { who: 'escort', text: 'Please follow me closely, Princess. The carriage is waiting.', action: 'guide' },
        { cue: 'follow', text: '' }
      ]
    }
  ];

  const spriteUrl = key => ASSETS[key] || art + key + '.webp' + (key === 'saw-throne' ? '?v=audience-seat' : key === 'saw-speaking' ? '?v=relaxed-arm' : '');
  // Floor cells project onto the palace artwork. Each room owns its cast and
  // scripted routes. The courtyard uses the same route sampler with player-selected tiles.
  const roomFloor = {
    project: tile => ({x:50+5.6*tile.x+4.8*tile.y, y:70-3.4*tile.x+3.5*tile.y}),
    at(x,y) {
      const dx=x-50,dy=y-70,det=5.6*3.5+4.8*3.4;
      return {x:(3.5*dx-4.8*dy)/det,y:(3.4*dx+5.6*dy)/det};
    }
  };
  const actors = new Map();
  const talk = el('storyTalk');
  const next = el('storyNext');
  const pause = el('storyPause');
  let sceneIndex = 0, lineIndex = 0, timer = null, due = 0, remaining = 0;
  let paused = false, finished = false;
  const narration = typeof PalaceNarration !== 'undefined' && typeof Audio !== 'undefined'
    ? PalaceNarration(el('storyPassage'),el('storyVoice'),{fallback:schedule,ended:()=>advance(true)}) : null;
  const sounds=typeof PalaceRoomSound==='undefined' ? null : PalaceRoomSound(stage);
  const motion = typeof PalaceMotion !== 'undefined' ? PalaceMotion : null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let creditWindow, creditRoll, creditMotion;
  function scrollPrologue(duration) {
    if(reduced.matches)return;
    if(!creditWindow){
      creditWindow=document.createElement('div');
      creditWindow.className='prologue-credit-window';
      creditRoll=document.createElement('div');
      scenes[0].lines.forEach(line=>{
        const paragraph=document.createElement('p');
        paragraph.textContent=palaceText(line.text);
        creditRoll.append(paragraph);
      });
      creditWindow.append(creditRoll);
      el('storyPage').append(creditWindow);
      el('storyPassage').classList.add('narrated-offscreen');
    }
    creditMotion?.cancel();
    const h=creditWindow.clientHeight, first=creditRoll.firstElementChild.offsetHeight;
    const middle=(h-first)/2-first*.55;
    const y0=lineIndex===0?h*.80:middle;
    const y1=lineIndex===0?middle:-creditRoll.lastElementChild.offsetTop-creditRoll.lastElementChild.offsetHeight*.30;
    creditMotion=creditRoll.animate([{transform:'translateY('+y0+'px)'},{transform:'translateY('+y1+'px)'}],{duration,fill:'both'});
    if(paused||document.hidden)creditMotion.pause();
  }
  let animationFrame = 0, previousFrame = null, sceneTime = 0, beatTime = 0, manualMotion = false;
  // Keep the next room ready while the player reads this one.
  const preload = url => { const image = new Image(); image.src = url; };
  function waterSurface(position) {
    const water = document.createElement('span');
    water.className = 'water-surface ' + position;
    water.setAttribute('aria-hidden','true');
    for (let i = 0; i < 3; i++) water.append(document.createElement('i'));
    return water;
  }
  function buildScene() {
    const scene = scenes[sceneIndex];
    sceneTime = 0;
    stage.dataset.room = scene.room;
    el('storySet').style.backgroundImage = 'url("' + backdropUrl(scene.room) + '")';
    el('storyLocation').textContent = palaceText(scene.title);
    el('storyActors').replaceChildren();
    actors.clear();
    for (const item of scene.cast.concat(scene.props || [])) {
      const node = document.createElement('div');
      node.className = 'story-actor';
      node.style.left = item.x + '%';
      node.style.top = item.y + '%';
      node.style.height = item.h + '%';
      node.style.zIndex = String(Math.round(item.y*10));
      node.style.setProperty('--face', item.left ? '-1' : '1');
      const model = document.createElement('img');
      model.alt = palaceText(item.label || names[item.id]);
      if (item.id) model.addEventListener('load', positionTalk);
      model.src = spriteUrl(item.sprite);
      node.append(model);
      if (item.bowl) {
        const bowl = document.createElement('span');
        bowl.className = 'study-bowl';
        bowl.setAttribute('role','img');
        bowl.setAttribute('aria-label',palaceText('Bronze water bowl on the reading desk'));
        bowl.append(waterSurface('desk-water'));
        node.append(bowl);
      }
      node.hidden = item.enters !== undefined;
      el('storyActors').append(node);
      if (item.id) actors.set(item.id, { ...item, node, model, baseY:item.y, mark:roomFloor.at(item.x,item.y) });
    }
    if (scene.room === 'study') el('storyActors').append(waterSurface('wall-water'));
    const upcoming = scenes[sceneIndex + 1];
    if (upcoming) {
      preload(backdropUrl(upcoming.room));
      upcoming.cast.concat(upcoming.props || []).forEach(item => preload(spriteUrl(item.sprite)));
    }
  }

  // One surface per actor lets the stage keep its existing floor-depth order,
  // portrait bubbles and responsive layout while the same joints drive the game.
  function drawModel(actor, line) {
    const size = motion?.size(actor.sprite);
    if (!size || actor.node.hidden) return;
    // While the audience model loads, its full-resolution scene art is visible.
    if (actor.sprite === 'saw-throne' && !motion.hasModel(actor.sprite)) return;
    if (!actor.surface) {
      const canvas = document.createElement('canvas');
      canvas.width = size[0]*2;
      canvas.height = Math.ceil(size[1]*1.4);
      canvas.setAttribute('aria-hidden','true');
      actor.node.append(canvas);
      actor.surface = canvas;
      actor.brush = canvas.getContext('2d');
      actor.node.classList.add('jointed');
    }
    let action = 'listen', cycles = 0, amount = 0, rise = 0;
    if (actor.id === 'saw' && sceneIndex === 1 && lineIndex === 0) action = 'read';
    if (line.cue === 'quake') action = 'react';
    if (actor.id === line.who) action = line.action || 'speak';
    if (actor.id === 'kan' && line.who === 'maya') action = 'look';
    if (actor.journey) {
      const {route,start,faceAfter} = actor.journey;
      const elapsed=(sceneTime-start)*1000;
      if(actor.rising && elapsed<0) rise=Math.min(1,-elapsed/580);
      const pose=samplePalaceRoute(route,elapsed);
      const floor=roomFloor.project(pose);
      placeOnMap(actor,floor,elapsed<0?null:pose.facing);
      cycles=pose.motion.cycles; amount=pose.motion.amount;
      const contact=Math.floor(cycles*2);
      if (contact>actor.journey.contact && amount>.12 && !paused && !document.hidden) sounds?.step();
      actor.journey.contact=contact;
      if (elapsed<route.duration) action=actor.journey.gait;
      else {
        actor.journey=null;
        actor.rising=false;
        actor.node.style.setProperty('--face',String(faceAfter ?? pose.facing));
        if (line.who===actor.id) { talk.hidden=false; positionTalk(); }
      }
    }
    if (actor.id==='guard' && !amount && actor.lastAction===action && action!=='speak') return;
    actor.lastAction=action;
    const ctx=actor.brush, canvas=actor.surface;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.translate(canvas.width/2,canvas.height/2+size[1]/2);
    motion.draw(ctx,actor.sprite,size[1],{action,seconds:sceneTime-beatTime,acting:!reduced.matches,cycles,amount,rise});
    ctx.restore();
  }
  function updateQuake(line) {
    const shaking=line.cue==='quake' && sceneTime-beatTime<2.6 && !reduced.matches && !paused && !document.hidden;
    const world=el('storyWorld');
    if (shaking && !world.classList.contains('quake')) sounds?.quake();
    world.classList.toggle('quake',shaking);
  }
  function paintCast() {
    if (finished) return;
    const line=scenes[sceneIndex].lines[lineIndex];
    updateQuake(line);
    actors.forEach(actor=>drawModel(actor,line));
  }
  function refreshAnimation() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame=0; previousFrame=null;
    paintCast();
    if (finished || (paused && !manualMotion) || document.hidden || reduced.matches || !actors.size || !motion?.size(scenes[sceneIndex].cast[0].sprite)) return;
    function tick(now) {
      if (previousFrame===null || now-previousFrame>=30) {
        if (previousFrame!==null) sceneTime+=Math.max(0,now-previousFrame)/1000;
        previousFrame=now;
        paintCast();
      }
      if (paused && !Array.from(actors.values()).some(actor=>actor.journey)) {
        manualMotion=false; animationFrame=0; return;
      }
      animationFrame=requestAnimationFrame(tick);
    }
    animationFrame=requestAnimationFrame(tick);
  }
  function placeOnMap(actor,floor,facing) {
    actor.node.style.left=floor.x+'%';actor.node.style.top=floor.y+'%';
    actor.node.style.height=actor.h*depthAt(actor,floor.y)+'%';
    actor.node.style.zIndex=String(Math.round(floor.y*10));
    if (facing) actor.node.style.setProperty('--face',String(facing));
  }
  const depthAt = (actor,y) => Math.max(.68,1+(y-actor.baseY)*(scenes[sceneIndex].depthScale ?? .009));
  function stageRoute(actor,tiles,delay=0,faceAfter,gait='walk') {
    const place=tile=>{
      const floor=roomFloor.project(tile);
      return {x:floor.x*16,y:floor.y*9,height:actor.h*9*depthAt(actor,floor.y)};
    };
    const route=makePalaceRoute(tiles[0],tiles.slice(1),place,gait==='run' ? 530 : 660,motion.stride(actor.sprite,gait));
    actor.journey={route,contact:0,start:sceneTime+delay,faceAfter,gait};
    placeOnMap(actor,roomFloor.project(tiles[0]),null);
    return delay*1000+route.duration;
  }
  function land(actor) {
    if (!actor.journey) return;
    const {route,faceAfter}=actor.journey;
    const pose=samplePalaceRoute(route,route.duration);
    placeOnMap(actor,roomFloor.project(pose),faceAfter ?? pose.facing);
    actor.journey=null;
  }

  function positionTalk() {
    if (finished || talk.hidden) return;
    const actor = actors.get(scenes[sceneIndex].lines[lineIndex].who);
    if (!actor) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const x = w * actor.x / 100;
    const width = talk.offsetWidth, height = talk.offsetHeight;
    const inset = Math.max(6, w * .021);
    const left = Math.max(inset, Math.min(w - width - inset, x - width * (actor.left ? .72 : .28)));
    // Lift the bubble above anyone sharing its horizontal span.
    let head = h * actor.y / 100 - actor.node.offsetHeight;
    for (const other of actors.values()) {
      if (other.node.hidden) continue;
      const center = w * other.x / 100, half = other.node.offsetWidth / 2;
      if (center + half > left && center - half < left + width) {
        head = Math.min(head, h * other.y / 100 - other.node.offsetHeight);
      }
    }
    const top = Math.max(h * .113, head - height - h * .023);
    talk.style.left = left + 'px';
    talk.style.top = top + 'px';
    talk.style.setProperty('--tail', Math.max(17, Math.min(width - 17, x - left)) + 'px');
  }

  function cancelTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }
  function schedule() {
    cancelTimer();
    if (paused || finished || document.hidden || narration?.active) return;
    due = performance.now() + remaining;
    timer = setTimeout(() => { timer=null; if (!narration?.active) advance(true); }, remaining);
  }
  function holdTimer() {
    if (timer !== null) remaining = Math.max(0, due - performance.now());
    cancelTimer();
  }
  function showLine() {
    sounds?.stop();
    narration?.stop();
    const scene = scenes[sceneIndex], line = scene.lines[lineIndex];
    const prologue = scene.room === 'prologue';
    const who = actors.get(line.who);
    stage.dataset.beat = lineIndex % 2 ? 'odd' : 'even';
    if (scene.room === 'chamber' && line.who === 'maya' && lineIndex === 2) {
      who.node.style.setProperty('--face', '1');
    }
    beatTime=sceneTime;
    let travelTime=0;
    for (const actor of actors.values()) {
      land(actor);
      if (actor.node.hidden && lineIndex>=actor.enters) {
        actor.node.hidden=false;
        if ((!paused || manualMotion) && !reduced.matches && motion?.size(actor.sprite)) {
          const tiles=actor.entrance ? actor.entrance.map(([x,y])=>roomFloor.at(x,y)) : actor.entry.map(([x,y])=>({x:actor.mark.x+x,y:actor.mark.y+y}));
          const duration=stageRoute(actor,tiles,0,actor.left?-1:1,actor.entrance ? 'run' : 'walk');
          travelTime=Math.max(travelTime,duration);
        }
      }
    }
    if (line.cue==='to-door' || line.cue==='outside') {
      const prince=actors.get('saw'), guard=actors.get('guard');
      const leaving=line.cue==='outside';
      if (!leaving) {
        prince.sprite='saw-speaking';
        prince.model.src=spriteUrl(prince.sprite);
        prince.h=31;
        prince.node.style.height=prince.h+'%';
        prince.surface?.remove();
        prince.surface=null;
        prince.rising=true;
      }
      const routes=leaving
        ? [[guard,terracePath,0],[prince,[[84,61],...terracePath],.55]]
        : [[guard,[[65,71],[81,62],guardWait],0],[prince,[[35,74],[46,70],[70,66],[84,61]],.58]];
      for (const [actor,marks,delay] of routes) {
        const [x,y]=marks.at(-1);
        if (!reduced.matches && motion?.size(actor.sprite)) {
          travelTime=Math.max(travelTime,stageRoute(actor,marks.map(([a,b])=>roomFloor.at(a,b)),delay,1));
        } else placeOnMap(actor,{x,y},1);
        actor.x=x; actor.y=y; actor.mark=roomFloor.at(x,y);
      }
    }
    if (line.step) {
      const [id,x,y]=line.step, actor=actors.get(id), target=roomFloor.at(x,y);
      if (motion?.size(actor.sprite) && !reduced.matches) {
        travelTime=Math.max(travelTime,stageRoute(actor,[actor.mark,target],0,1));
      } else placeOnMap(actor,{x,y},1);
      actor.mark=target;
      actor.x=x;
      actor.y=y;
    }
    if (line.cue==='follow') {
      // The helper leads. The family follows across their own floor marks.
      const gate=roomFloor.at(95,51);
      ['escort','kan','maya','mother'].forEach((id,index)=>{
        const member=actors.get(id);
        if (motion?.size(member.sprite) && (!paused || manualMotion) && !reduced.matches) {
          const ahead={x:gate.x-index*.74, y:gate.y+index*.14};
          const via={x:(member.mark.x+ahead.x)/2, y:member.mark.y};
          travelTime=Math.max(travelTime,stageRoute(member,[member.mark,via,ahead],index*.16,1));
        } else placeOnMap(member,{x:95-index*4.2,y:51+index*2.4},1);
      });
    }
    el('storyPage').hidden = !prologue;
    el('storyLocation').hidden = prologue;
    el('storyNarration').hidden = prologue || !!who || !line.text;
    talk.hidden = !who || !!who.journey;
    if (prologue) {
      el('storyPassage').textContent = palaceText(line.text);
    } else if (who) {
      el('storyName').textContent = palaceText(names[who.id]);
      el('storySpeech').textContent = palaceText(line.text);
      el('storyFace').src = who.portrait ? spriteUrl(who.portrait) : who.model.src;
      talk.classList.toggle('portrait-right', who.left === true);
      positionTalk();
    } else {
      el('storyNarration').textContent = palaceText(line.text);
    }
    el('storySkipPage').hidden = !prologue;
    next.textContent = sceneIndex === scenes.length - 1 && lineIndex === scene.lines.length - 1
      ? palaceText('Enter courtyard') : palaceText('Next');
    const words = line.text.split(/\s+/).length;
    remaining = prologue
      ? Math.max(4000, 1200 + words * 275)
      : Math.max(who ? 3600 : 4800, 1600 + words * 365);
    if (line.cue==='follow' || line.cue==='outside') remaining=Math.max(450,travelTime+250);
    else if (who?.journey) remaining+=travelTime;
    if(prologue){
      narration?.start(lineIndex,line.text,paused || document.hidden);
      const spoken=palaceLocale?.myanmar?[10680,12550]:[8780,10540];
      scrollPrologue(narration?.active?spoken[lineIndex]:remaining);
    }else{creditMotion?.cancel();creditMotion=null;}
    refreshAnimation();
    schedule();
  }
  function enterMission() {
    if (finished) return;
    finished = true;
    sounds?.close();
    narration?.stop();
    if (animationFrame) cancelAnimationFrame(animationFrame);
    cancelTimer();
    layout.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    document.removeEventListener('keydown', keyboard);
    stage.hidden = true;
    frame.classList.remove('story-active');
    // The helper has already delivered the handoff in the princess's chamber.
    begin(false);
  }
  function advance(fromTimer = false) {
    if (finished) return;
    // In manual playback, finish the arrival before stepping past its dialogue.
    const speaker=actors.get(scenes[sceneIndex].lines[lineIndex].who);
    if (fromTimer === true && speaker?.journey && !paused) {
      remaining=180; schedule(); return;
    }
    if (paused && speaker?.journey) {
      land(speaker); talk.hidden=false; positionTalk(); refreshAnimation(); return;
    }
    manualMotion=paused;
    if (++lineIndex >= scenes[sceneIndex].lines.length) {
      lineIndex = 0;
      if (++sceneIndex >= scenes.length) { enterMission(); return; }
      buildScene();
    }
    showLine();
  }
  let openingStarted = false;
  function visibility() {
    if (!openingStarted) return;
    if(creditMotion)(paused||document.hidden)?creditMotion.pause():creditMotion.play();
    narration?.hold(document.hidden || paused);
    if (document.hidden) { holdTimer(); sounds?.stop(); }
    else schedule();
    refreshAnimation();
  }
  function keyboard(event) {
    if (openingStarted && event.key === 'Escape' && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      if(sceneIndex===0){lineIndex=scenes[0].lines.length-1;advance();}
      else enterMission();
    }
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    if(creditMotion)(paused||document.hidden)?creditMotion.pause():creditMotion.play();
    narration?.hold(paused || document.hidden);
    manualMotion=false;
    pause.textContent = palaceText(paused ? 'Resume' : 'Pause');
    stage.classList.toggle('story-paused', paused);
    if (paused) {
      sounds?.stop();
      holdTimer();
      el('storyWorld').classList.remove('quake');
    } else schedule();
    refreshAnimation();
  });
  next.addEventListener('click', advance);
  el('storySkipPage').addEventListener('click', () => {
    if (finished || sceneIndex !== 0) return;
    lineIndex = scenes[0].lines.length - 1;
    advance();
    next.focus({preventScroll:true});
  });
  el('storySkip').addEventListener('click', enterMission);
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('keydown', keyboard);
  const layout = new ResizeObserver(positionTalk);
  layout.observe(stage); layout.observe(talk);
  frame.classList.add('story-active');
  stage.hidden = false;
  (window.playGameSplash?.() ?? Promise.resolve()).then(() => {
    if (finished) return;
    openingStarted = true;
    buildScene();
    showLine();
  });
  motion?.ready.then(loaded => { if (loaded && !finished) refreshAnimation(); });
})();
