(() => {
  const width = 18;
  const height = 10;
  const trees = new Set(['0,0', '1,0', '7,0', '14,0', '16,0', '17,0', '17,1']);
  const rocks = new Set(['15,3']);
  const stream = new Set(Array.from({ length: width }, (_, x) => squareKey(x, height - 1)));
  const banks = new Set(['4,8', '5,8', '13,8']);
  const puddles = new Set(['9,2', '6,4', '6,5', '12,5', '9,6']);
  const blocked = new Set([...trees, ...rocks, ...stream, ...banks]);
  const support = {
    valor: { name: 'Valor', duration: valorDuration, cooldown: valorCooldown, manaRate: .15, bonus: 'Team ATK and DEF +10%' },
    brave: { name: 'Cheer', duration: 5, cooldown: 5, manaRate: .15, bonus: 'Team DEF +50% and 50% chance of 2× damage' },
    patch: { name: 'Patch', range: 5, healing: 150, mana: 75 },
    sidestep: { name: 'Sidestep', duration: 3, cooldown: 5, dodge: .3, manaRate: .1, selfOnly: true, bonus: 'Personal dodge 30%; attacking ends Sidestep' },
    pray: { name: 'Pray', duration: 3, cooldown: 5, bonus: 'Team heals 100 HP each turn and gains 20% dodge', healing: 100, dodge: .2, manaRate: .1 },
  };
  const rapidVolley = { range: () => 6, power: () => 1, mana: .25, strikes: 3, criticalChance: .2, criticalPower: 1.5 };
  const skills = {
    attack: { name: 'Attack', range: unit => unit.id === 'nyo' ? 8 : 1, power: () => 1 },
    chop: { name: 'Dhar Khote · Big Chop', range: () => 1, power: () => 2 },
    poke: { name: 'Dhar Htoe · Light Poke', range: () => 1, power: () => 1.25 },
    stab: { name: 'Multi Stab', range: () => 1, power: (unit, target) => {
      const approach = (unit.x - target.x) * target.heading[0] + (unit.y - target.y) * target.heading[1];
      return approach < 0 ? 2 : approach === 0 ? 1.5 : 1;
    } },
    multiShots: { ...rapidVolley, name: 'Multi Shots' },
    rapidShot: { ...rapidVolley, name: 'Rapid Shot' },
    heavyChop: { name: 'Heavy Chop', range: () => 1, power: () => 2, mana: .35 },
    hurricaneChop: { name: 'Hurricane Chop', range: () => 1, power: () => 2, mana: .7, strikes: 3 },
    shoulderBreak: { name: 'Body Rush · ' + brotherTechniques.shoulderBreak.name, range: () => 1, power: () => 1.15 },
    rollingStone: { name: 'Rolling Stone', range: () => 3, power: () => 2 },
    splash: { name:'Medicine Splash', range: () => 3, power: () => .5 },
    buttStomp: { name: 'Butt Stomp', range: () => 1, power: () => 2 },
    bigSlap: { name: 'Big Slap', range: () => 1, power: () => 2 },
    slap: { name: 'Slap', range: () => 1, power: () => 1.5 },
    madRush: { name: 'Mad Rush', range: () => 3, power: () => 1.25 },
    arrowRain: { name: 'Arrow Rain', range: () => 7, power: () => 1, mana: .3 },
    power: { name: 'Power Shot', range: () => 10, power: (unit, target) => distance(unit, target) <= 5 ? 2 : 1.5 },
  };
  const get = id => document.getElementById(id);
  const field = get('battlefield');
  const briefing = get('briefing');
  const talk = get('battle-talk');
  const conversations = {
    opening: [['than','Brothers! Run! Run!'], ['htoo','Yeah, yeah!'], ['kyan','……'],
      ['bro','Fatty! Don’t run!'], ['bro','Fatty, let me teach you how to be humble.'],
      ['than','Mom…'], ['kyan','Haha, let’s fight!']],
    victory: [['than','Haha, let’s go, brother!'], ['kyan','....'], ['htoo','Whatever.'], ['nyo','Idiots… but not bad.']],
    defeat: [['bro','Fatty, apologise.'], ['than','Sorryyyy!'], ['nyo','Idiots… troublesome!!!']],
  };
  const tiles = [];
  let units, selected, action, turn, intro, result, status, fallen, dialogueStep, briefingMode, busy, inspecting, animals, skillsOpen;

  const standardStats = [10, 10, 5, 5];
  const animalStats = [10, 10, 10, 10];
  const animalGuard = new Set(['bro', 'ms', 'sambar0', 'sambar1', 'sambar2', 'sambar3']);

  function makeUnit(id, name, level, rank, x, y, art, techniques, base = standardStats, enemy = false) {
    const [hp, mp, attack, defense] = base.map(value => value * level * ranks[rank]);
    return { id, name, level, rank, x, y, art, techniques, enemy, hp, mp, maxHp: hp, maxMp: mp,
      buffs: { valor: 0, brave: 0, pray: 0, sidestep: 0 }, readyOn: {},
      frenzyUntil: 0,
      get frenzyMultiplier() { return this.frenzyUntil > turn ? 1.1 : 1; },
      get str() { return Math.round(attack * this.frenzyMultiplier * (this.buffs.valor > turn ? 1.1 : 1)); },
      get def() {
        const valor = this.buffs.valor > turn ? 1.1 : 1;
        const brave = this.buffs.brave > turn ? 1.5 : 1;
        return Math.round(defense * this.frenzyMultiplier * valor * brave * (this.defending ? 1.3 : 1));
      },
      get dazed() { return this.slipped || this.dazeTurns>0; },
      heading: [enemy ? -1 : 1, 0], slipped:false, dazeTurns: 0, moved: false, acted: false, defending: false };
  }

  const chapter = get('chapter-intro');
  // Formation at the ambush, also used when the opening is skipped.
  const ambush = {kan:[8,3],kyan:[8,5],htoo:[7,3],nyo:[7,4],than:[9,4],pan:[7,5],
    bro:[5,4],ms:[5,5],sambar0:[9,1],sambar1:[11,3],sambar2:[11,6],sambar3:[8,7]};
  let chaseRun=0, chasing=false, bearsVisible=false, stagsVisible=false;

  let supplies;
  function setup() {
    supplies = new VillageBattle();
    units = [
      makeUnit('kan', 'Nga Kan', 12, 'Epic', 2, 2, 'mg-kan', ['chop', 'shoulderBreak', 'valor']),
      makeUnit('kyan', 'Nga Kyan', 9, 'Epic', 2, 4, 'mg-kyan', ['chop', 'poke', 'brave']),
      makeUnit('htoo', 'Nga Htoo', 10, 'Master', 1, 1, 'nga-htoo', ['stab', 'multiShots', 'sidestep'], [10, 10, 6, 4]),
      makeUnit('nyo', 'Nga Nyo', 10, 'Master', 0, 4, 'nga-nyo', ['power', 'rapidShot', 'arrowRain'], [10, 10, 6, 4]),
      makeUnit('than', 'Nga Than', 10, 'Master', 3, 3, 'nga-than', ['heavyChop', 'hurricaneChop', 'shoulderBreak'], [15, 8, 7, 7]),
      makeUnit('pan', 'Mae Pan', 10, 'Master', 1, 5, 'mae-pan', ['patch', 'pray', 'splash'], [6, 15, 3, 4]),
      makeUnit('bro', 'Brother Bear', 15, 'Epic', 14, 3, 'bro-bear', ['madRush', 'buttStomp', 'bigSlap'], [15, 5, 5, 10], true),
      makeUnit('ms', 'Ms Bear', 12, 'Elite', 15, 4, 'ms-bear', ['slap'], animalStats, true),
      ...[[13, 1], [16, 2], [13, 5], [15, 6]].map(([x, y], index) =>
        makeUnit('sambar' + index, 'Brother Sambar ' + (index + 1), 11 + index % 2, 'Elite', x, y, 'sambar-' + (index + 1), ['madRush'], animalStats, true)),
    ];
    selected = units.find(unit => unit.id === 'than');
    action = 'idle';
    turn = 1;
    fallen = null;
    intro = true;
    result = '';
    dialogueStep = 0;
    busy = animals = skillsOpen = false;
    inspecting = null;
    status = 'Brother Bear rises and points at Nga Than. “Fatty, I found you!!!” Nga Than recoils.';
    chaseRun++; chasing=bearsVisible=stagsVisible=false;
    status='';
    chapter.showModal();
    render();
  }

  const at = (x, y) => units.find(unit => standing(unit) && unit.x === x && unit.y === y);
  const active = enemy => units.filter(unit => unit.enemy === enemy && standing(unit));
  const clearTile = (x, y) => x >= 0 && x < width && y >= 0 && y < height &&
    !blocked.has(squareKey(x, y)) && !at(x, y);
  const cost = (unit, key) => {
    if (key === 'attack' || key === 'rollingStone') return 0;
    return skills[key].mana ? Math.ceil(unit.maxMp * skills[key].mana) : skillCost(unit);
  };
  const damage = (unit, target, key) => damageAtPower(unit, target, skills[key].power(unit, target));

  const supportCost = (unit, key) => support[key].manaRate ? Math.ceil(unit.maxMp * support[key].manaRate) : support[key].mana || 0;

  function canSupport(unit, key) {
    return !unit.acted && !unit.dazeTurns && unit.mp >= supportCost(unit, key) &&
      (unit.readyOn[key] || 0) <= turn;
  }

  function canPatch(unit, target) {
    return unit && target && target !== unit && !target.enemy && target.hp < target.maxHp &&
      distance(unit, target) <= support.patch.range && canSupport(unit, 'patch');
  }

  function healPrayingTeam() {
    const heals = [];
    for (const ally of active(false)) {
      if (ally.buffs.pray <= turn) continue;
      const amount = Math.min(support.pray.healing, ally.maxHp - ally.hp);
      if (!amount) continue;
      ally.hp += amount;
      heals.push({ ally, amount });
    }
    return heals;
  }

  const totalHealed = heals => heals.reduce((sum, {amount}) => sum + amount, 0);
  const healingCues = heals => Promise.all(heals.map(({ally, amount}) =>
    impactCue(ally, 'pray', '+' + amount + ' HP')));

  const battleCries = { valor: 'BATTLE!', brave: 'STAND STRONG!' };

  function rally(unit, key) {
    if (!canSupport(unit, key)) return;
    return duringMotion(async () => {
      const skill = support[key];
      await castMotion(unit, key);
      const recipients = skill.selfOnly ? [unit] : active(false);
      recipients.forEach(ally => { ally.buffs[key] = turn + skill.duration; });
      unit.acted = true;
      unit.mp -= supportCost(unit, key);
      unit.readyOn[key] = turn + skill.cooldown;
      const cry = battleCries[key];
      status = (cry ? '“' + cry + '” ' : '') + unit.name + ' uses ' + skill.name + '. ' + skill.bonus + ' for ' + skill.duration + ' turns.';
      const heals = key === 'pray' ? healPrayingTeam() : [];
      if (heals.length) status += ' Pray restores ' + totalHealed(heals) + ' HP across the team.';
      render();
      const healing = new Map(heals.map(({ally, amount}) => [ally, amount]));
      await Promise.all(recipients.map(ally => {
        const amount = healing.get(ally);
        return cry ? shieldCue(ally, key) : impactCue(ally, key, amount ? '+' + amount + ' HP' : skill.name);
      }));
    });
  }

  function patch(unit, target) {
    return duringMotion(async () => {
      await castMotion(unit, 'patch', target);
      const amount = Math.min(target.maxHp - target.hp, support.patch.healing);
      target.hp += amount;
      unit.mp -= support.patch.mana;
      unit.acted = true;
      action = 'idle';
      status = unit.name + ' patches ' + target.name + ' and restores ' + amount + ' HP.';
      render();
      await impactCue(target, 'patch', '+' + amount + ' HP');
    });
  }

  function rushLanding(unit, target) {
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    if (distance(unit, target) !== 3 || (dx && dy)) return null;
    const heading = [Math.sign(dx), Math.sign(dy)];
    const [stepX, stepY] = heading;
    const x = unit.x + stepX * 2;
    const y = unit.y + stepY * 2;
    return clearTile(unit.x + stepX, unit.y + stepY) && clearTile(x, y) ? { path: [{ x: unit.x + stepX, y: unit.y + stepY, heading }, { x, y, heading }] } : null;
  }

  const canAttack = (unit, target, key) => unit && target && unit.enemy !== target.enemy &&
    !unit.acted && !unit.dazeTurns && unit.mp >= cost(unit, key) &&
    (key === 'madRush' ? Boolean(rushLanding(unit, target)) : distance(unit, target) <= skills[key].range(unit));

  function steps(unit, limit) {
    const reachable = new Map();
    const queue = [{ x: unit.x, y: unit.y, length: 0, path: [] }];
    for (const current of queue) {
      if (current.length >= limit) continue;
      for (const [dx, dy] of directions) {
        const x = current.x + dx;
        const y = current.y + dy;
        const key = squareKey(x, y);
        if (!clearTile(x, y) || reachable.has(key)) continue;
        const step = { x, y, length: current.length + 1, path: [...current.path, { x, y, heading: [dx, dy] }] };
        reachable.set(key, step);
        queue.push(step);
      }
    }
    return reachable;
  }

  const tileFor = unit => tiles[unit.y * width + unit.x].tile;
  const spriteFor = unit => tileFor(unit).querySelector('.unit-sprite');
  function offset(from, to) {
    const a = tileFor(from).getBoundingClientRect();
    const b = tileFor(to).getBoundingClientRect();
    return [b.left - a.left, b.top - a.top];
  }
  const translate = (x, y) => 'translate(' + x + 'px,' + y + 'px)';

  async function animate(element, frames, duration) {
    if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    await element.animate(frames, {duration, easing: 'ease-in-out'}).finished;
  }

  function cue(unit, className, text = '') {
    const marker = document.createElement('span');
    marker.className = className;
    marker.textContent = text;
    marker.setAttribute('aria-hidden', 'true');
    tileFor(unit).append(marker);
    return marker;
  }

  function cueAnimation(element, frames, duration) {
    if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return new Promise(resolve => setTimeout(resolve, Math.min(duration, 420)));
    }
    return animate(element, frames, duration);
  }

  async function impactCue(unit, kind, text = '') {
    const effect = cue(unit, 'skill-impact effect-' + kind);
    const label = text ? cue(unit, 'skill-impact-label', text) : null;
    await cueAnimation(effect, [
      { opacity:.45, transform:'translate(-50%, 30%) scale(.35)' },
      { opacity:1, offset:.32 },
      { opacity:.12, transform:'translate(-50%, 30%) scale(1.4)' },
    ], 480);
    effect.remove();
    label?.remove();
  }

  async function shieldCue(unit, key) {
    const shield = cue(unit, 'war-cry-shield shield-' + key);
    await Promise.all([
      cueAnimation(shield, [
        {opacity:.25, transform:'translate(-50%, 8px) scale(.65)'},
        {opacity:1, offset:.3},
        {opacity:0, transform:'translate(-50%, -22px) scale(1.1)'},
      ], 500),
      impactCue(unit, key),
    ]);
    shield.remove();
  }

  const kyanRigWalk = 'kyan-rig-walk_forward_enemy_facing';
  const kyanRigBackstep = 'kyan-rig-walk_backward_enemy_facing';
  const kyanRigDepth = 'kyan-rig-sidestep_enemy_facing';
  const kyanRigLayout = 'height:175%;width:auto;aspect-ratio:1;left:50%;bottom:2%;translate:-50% 0;';
  const kyanCheerClip = 'kyan-rig-full-cheer';
  const kyanChopClip = 'kyan-rig-full-big-chop';
  const kyanPokeClip = 'kyan-rig-full-light-poke';

  async function warCry(unit, key) {
    const sprite = spriteFor(unit);
    const original = sprite?.src;
    const isCheer = key === 'brave';
    const duration = isCheer ? 1050 : 840;
    const name = isCheer ? null : cue(unit, 'skill-caption', support[key].name);
    const shout = isCheer ? null : cue(unit, 'war-cry-shout', battleCries[key]);
    if (unit.id === 'kan' && key === 'valor') {
      name?.classList.add('above-kyan');
      if (shout) shout.style.bottom = '184%';
    }
    const wave = cue(unit, 'war-cry-wave wave-' + key);
    if (sprite && !isCheer && unit.id !== 'kan') sprite.src = 'assets/game/bear-revenge/' + unit.art + '-war-cry.webp';
    try {
      const gesture = isCheer ? [
        {transform:'none'}, {transform:'scale(.99,.97)', offset:.22},
        {transform:'scale(1.01,1.025)', offset:.46}, {transform:'none'},
      ] : [
        {transform:'none'}, {transform:'translateY(2px) scale(.96)', offset:.19},
        {transform:'translateY(-6px) scale(1.08,1.13)', offset:.44}, {transform:'none'},
      ];
      await Promise.all([
        (async () => {
          if (unit.id === 'kan' && key === 'valor' && await playModelFrames(unit, 'kan-full-valor', gesture, duration)) return;
          if (isCheer && unit.id === 'kyan' && await playModelFrames(unit, kyanCheerClip,
              [{transform:'none'}, {transform:'none'}], duration)) return;
          await animate(sprite, gesture, duration);
        })(),
        cueAnimation(wave, [
          {opacity:.9, transform:'translateX(-50%) scale(.3)'}, {opacity:.75, offset:.42},
          {opacity:0, transform:'translateX(-50%) scale(2.45)'},
        ], duration),
      ]);
    } finally {
      if (sprite) sprite.src = original;
      name?.remove();
      shout?.remove();
      wave.remove();
    }
  }

  async function castMotion(unit, key, target) {
    if (key === 'sidestep') {
      if (await playModelFrames(unit, 'htoo-full-stance', [{transform:'none'},{transform:'translateY(-3px)',offset:.5},{transform:'none'}], 480)) return;
      const sprite = spriteFor(unit);
      const sign = sprite.classList.contains('mirrored') ? -1 : 1;
      return animate(sprite, [
        {transform:'none'},
        {transform:'translateY(3px) scaleY(.96)', offset:.2},
        {transform:translate(-sign * 19, -6) + ' rotate(' + (-sign * 7) + 'deg)', offset:.48},
        {transform:'none'}
      ], 430);
    }
    if (battleCries[key]) return warCry(unit, key);
    const name = cue(unit, 'skill-caption', support[key].name);
    const gestures = {
      pray: [{transform:'none'}, {transform:'translateY(7px) rotate(-14deg) scale(1,.82)', offset:.53}, {transform:'none'}],
      patch: [{transform:'translateY(-10px) rotate(-12deg)'}, {transform:'translateY(5px) rotate(13deg)', offset:.6}, {transform:'none'}],
    };
    const motion = async () => {
      const [x,y] = target ? offset(unit,target) : [0,0];
      const reach=target ? Math.max(0,1-tileFor(unit).clientWidth*.67/(Math.hypot(x,y)||1)) : 0;
      const gesture=key==='patch' ? [{transform:'none'},{transform:translate(x*reach,y*reach-7),offset:.32},{transform:translate(x*reach,y*reach+4),offset:.68},{transform:'none'}] : gestures.pray;
      if (target && x) spriteFor(unit).classList.toggle('mirrored',x<0);
      if (!await paintedMotion(unit,key==='pray' ? [3,3] : [5,2,2,5],gesture,760)) {
        await animate(spriteFor(unit), gestures[key], 540);
      }
    };
    await Promise.all([motion(), impactCue(unit, key)]);
    name.remove();
  }

  const modelFrameCounts = {
    [kyanCheerClip]: 6, [kyanChopClip]: 8, [kyanPokeClip]: 6,
    slap: 12, rush: 8, impact: 10, stomp: 12,
    'kan-full-chop': 8, 'kan-full-shoulder': 5, 'kan-full-valor': 7, 'htoo-full-stab': 8, 'htoo-full-shot': 6, 'htoo-full-stance': 4, 'htoo-full-evade': 4,
    'nyo-full-shot': 4, 'nyo-full-charge': 7, 'nyo-full-release': 4, 'nyo-full-rain': 4,
    'than-full-hurricane': 5,
  };
  const heroStrikeClips = {
    kan: { attack:'kan-full-chop', chop:'kan-full-chop', shoulderBreak:'kan-full-shoulder' },
    kyan: { attack:kyanPokeClip, chop:kyanChopClip, poke:kyanPokeClip },
    htoo: { stab:'htoo-full-stab', multiShots:'htoo-full-shot' },
    nyo: { attack:'nyo-full-shot', power:'nyo-full-charge', rapidShot:'nyo-full-shot' },
    than: { hurricaneChop:'than-full-hurricane' },
  };
  const walkFrameCounts = {
    [kyanRigWalk]: 13, [kyanRigBackstep]: 13, [kyanRigDepth]: 13, 'htoo-full-walk': 6, 'nyo-full-walk': 6,

  };
  const modelFrameLoads = new Map();
  function modelFrameUrl(clip) {
    return 'assets/game/bear-revenge/model-' + clip + '.webp';
  }

  function loadModelFrames(clip, url = modelFrameUrl(clip)) {
    if (!modelFrameLoads.has(clip)) {
      const image = new Image();
      image.src = url;
      modelFrameLoads.set(clip, image.decode().then(() => true, () => false));
    }
    return modelFrameLoads.get(clip);
  }

  // Use the same inked artwork at rest, during the chase and on the board.
  const cutouts = {kan: ['mg-kan', .79], than: ['nga-than', .81], pan: ['mae-pan', .90]};
  async function illustratedWalk(unit, travel, duration) {
    const sprite = spriteFor(unit);
    if (!sprite || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const [art, seam] = cutouts[unit.id];
    const source = new Image();
    source.src = 'assets/game/bear-revenge/' + art + '.webp';
    try { await source.decode(); } catch { return false; }
    const tile = tileFor(unit), layer = tile.style.zIndex;
    const actor = document.createElement('span');
    actor.className = 'unit-sprite';
    actor.setAttribute('aria-hidden','true');
    actor.style.scale = sprite.classList.contains('mirrored') ? '-1 1' : '1 1';
    const body = document.createElement('span');
    const h = Math.min(sprite.clientHeight, sprite.clientWidth*source.naturalHeight/source.naturalWidth);
    body.style.cssText = 'position:absolute;bottom:0;left:50%;translate:-50% 0;height:'+h+'px;width:'+h*source.naturalWidth/source.naturalHeight+'px';
    actor.append(body);
    const cycles = Math.max(1,Math.round(duration/350));
    const opts = {duration:duration/cycles,iterations:cycles,easing:'linear'};
    const joint = seam*100;
    for(const side of [-1,1,0]) {
      const part = source.cloneNode();
      part.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;';
      part.style.clipPath = side ? 'inset('+(joint-1)+'% '+(side<0?50:0)+'% 0 '+(side>0?50:0)+'%)' : 'inset(0 0 '+(100-joint)+'% 0)';
      body.append(part);
      if (!side) continue;
      part.style.transformOrigin = (side<0?27:73)+'% '+joint+'%';
      const stride = unit.id==='pan'?24:32;
      part.animate(Array.from({length:13},(_,i)=>{
        const phase = i*Math.PI/6;
        const lift = Math.max(0,side*Math.sin(phase));
        return {transform:'translateY('+(-4*lift)+'%) rotate('+(side*stride*(1-Math.cos(phase))/2+'deg)')};
      }),opts);
    }
    body.animate([{transform:'none'},{transform:'translateY(-3%) rotate(2deg)'},{transform:'none'},
      {transform:'translateY(-3%) rotate(-2deg)'},{transform:'none'}],opts);
    tile.style.zIndex='18';
    tile.append(actor);
    sprite.style.visibility='hidden';
    try { await actor.animate(travel,{duration,easing:'linear'}).finished; }
    finally { actor.remove(); sprite.style.visibility=''; tile.style.zIndex=layer; }
    return true;
  }

  async function playModelFrames(unit, clip, movement, duration) {
    const sprite = spriteFor(unit);
    if (unit.id in cutouts && clip === unit.id+'-walk') return illustratedWalk(unit,movement,duration);
    const walkFrames = walkFrameCounts[clip];
    const count = walkFrames || modelFrameCounts[clip];
    if (!count || !sprite?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const url = modelFrameUrl(clip);
    const tile = tileFor(unit);
    const actor = document.createElement('span');
    actor.setAttribute('aria-hidden', 'true');
    actor.className = 'unit-sprite';
    actor.style.cssText = 'height:216%;width:auto;aspect-ratio:1;left:50%;bottom:-12%;translate:-50% 0;';
    const flipModel = (unit.id === 'bro') !== sprite.classList.contains('mirrored');
    actor.style.scale = flipModel ? '-1 1' : '1 1';
    if (unit.id !== 'bro') {
      actor.style.height = '175%';
      actor.style.bottom = '2%';
    }
    if (clip.startsWith('nyo-full-')) {
      actor.style.height = '231%';
      actor.style.aspectRatio = '320 / 260';
      actor.style.bottom = '7%';
    } else if (clip === 'than-full-hurricane' || clip.startsWith('kan-full-') || clip.startsWith('htoo-full-')) {
      actor.style.height = '199%';
      actor.style.aspectRatio = '320 / 224';
      actor.style.bottom = '7%';
    } else if (clip.startsWith('kyan-rig-')) {
      actor.style.cssText = kyanRigLayout;
      if (clip.startsWith('kyan-rig-full-')) {
        actor.style.height = '218.75%';
        actor.style.aspectRatio = '384 / 240';
      }
      actor.style.scale = flipModel ? '-1 1' : '1 1';
    } else if (walkFrames) {
      actor.style.bottom = unit.id === 'bro' ? '-5%' : '-3%';
    }
    const layer = tile.style.zIndex;
    tile.style.zIndex = '18';
    tile.append(actor);
    const frames = Array.from({length:count}, (_, i) => {
      const position = i / (count - 1);
      return { backgroundPositionX: position * 100 + '%', offset: position, easing:'steps(1,end)' };
    });
    try {
      if (!await loadModelFrames(clip, url)) return false;
      sprite.style.visibility = 'hidden';
      actor.style.background = 'no-repeat 0% 0% / ' + count * 100 + '% 100% url("' + url + '")';
      await Promise.all([
        actor.animate(frames, {duration:duration/(walkFrames ? Math.max(1,Math.round(duration/420)):1),iterations:walkFrames ? Math.max(1,Math.round(duration/420)):1, easing:'linear'}).finished,
        animate(actor, movement, duration),
      ]);
    } finally {
      actor.remove();
      sprite.style.visibility = '';
      tile.style.zIndex = layer;
    }
    return true;
  }

  const paintedUrl = 'assets/game/bear-revenge/painted-actions.webp';
  const paintedRows = {bro:0, ms:1, sambar0:2, sambar1:3, sambar2:4, sambar3:5, pan:6};
  async function paintedMotion(unit, sequence, travel, duration, squashTarget = null) {
    const sprite = spriteFor(unit);
    if (!sprite || !sprite.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (!await loadModelFrames('painted-actions', paintedUrl)) return false;
    await sprite.decode().catch(() => {});
    const tile = tileFor(unit);
    const row = paintedRows[unit.id];
    const visibleHeight = Math.min(sprite.clientHeight, sprite.clientWidth * sprite.naturalHeight / sprite.naturalWidth) || tile.clientHeight;
    const referenceHeight = row === 0 ? 180 : row === 1 ? 152 : row === 6 ? 176 : 169;
    const height = visibleHeight * 192 / referenceHeight;
    const carrier = document.createElement('span');
    carrier.style.cssText = 'position:absolute;pointer-events:none;left:50%;translate:-50% 0;bottom:7%;height:' + height + 'px;width:' + height*256/192 + 'px';
    const art = document.createElement('span');
    art.style.cssText = 'display:block;width:100%;height:100%;background:no-repeat url("' + paintedUrl + '") 0% 0% / 800% 700%';
    art.style.backgroundPositionY = row/6*100 + '%';
    art.style.scale = sprite.classList.contains('mirrored') ? '-1 1' : '1 1';
    carrier.append(art);
    const layer = tile.style.zIndex;
    tile.style.zIndex = '18';
    tile.append(carrier);
    sprite.style.visibility = 'hidden';
    try {
      const frames = sequence.map((column,i) => ({backgroundPositionX:column/7*100+'%', offset:i/(sequence.length-1), easing:'steps(1,end)'}));
      const motions = [art.animate(frames,{duration}).finished, animate(carrier,travel,duration)];
      if (squashTarget) motions.push(animate(spriteFor(squashTarget), [
        {transform:'none'}, {transform:'none',offset:.54}, {transform:'scale(1.32,.22)',offset:.63},
        {transform:'scale(1.32,.22)',offset:.81}, {transform:'scale(.96,1.08)',offset:.94}, {transform:'none'}
      ],duration));
      await Promise.all(motions);
    } finally {
      carrier.remove();sprite.style.visibility='';tile.style.zIndex=layer;
    }
    return true;
  }

  async function fightMotion(unit, target, key, damage, firstHit = true) {
    const [x, y] = offset(unit, target);
    const name = key === 'attack' ? null : cue(unit, 'skill-caption', skills[key].name);
    if (['kan','kyan','htoo','nyo'].includes(unit.id) && name) name.classList.add('above-kyan');
    const spin = key === 'hurricaneChop';
    if (unit.id==='than') {
      name?.classList.add('above-kyan');
      const body = spriteFor(unit);
      body.src = 'assets/game/bear-revenge/than-two-hand-hold.webp';
      body.style.cssText = 'height:199%;width:auto;aspect-ratio:320 / 224;left:50%;bottom:7%;translate:-50% 0;';
    }
    const stomp = key === 'buttStomp';
    const heavy = stomp || ['chop', 'heavyChop', 'hurricaneChop', 'bigSlap'].includes(key);
    const charged = key === 'power';
    if (charged) await loadModelFrames('nyo-full-release');
    const ranged = unit.id === 'nyo' || key === 'multiShots';
    const sign = x < 0 ? -1 : 1;
    const thrust = ['stab', 'poke'].includes(key);
    const rush = ['madRush', 'shoulderBreak'].includes(key);
    const reach = (ranged ? -9 : rush ? 41 : thrust ? 30 : heavy ? 34 : 25) / (Math.hypot(x, y) || 1);
    const bearMotion = stomp ? [
      {transform:'none'}, {transform:translate(x * .5, y * .5 - tileFor(unit).clientHeight), offset:.35},
      {transform:translate(x, y), offset:.59}, {transform:translate(x, y), offset:.81},
      {transform:'none'},
    ] : [
      {transform:'none'}, {transform:translate(x * .42, y * .42), offset:.58}, {transform:'none'},
    ];
    const heroClip = heroStrikeClips[unit.id]?.[key];
    const row = paintedRows[unit.id];
    let poses;
    if (row === 0) poses = stomp ? [6,7,7,7,7] : key === 'bigSlap' ? [4,4,5,5] : key === 'madRush' ? [6,6] : [0,5,0];
    else if (row === 1) poses = key === 'slap' ? [5,5,6,6] : [0,4,0];
    else if (row >= 2 && row <= 5) poses = [2,2,3,3,0];
    else if (unit.id === 'pan') poses = key === 'splash' ? [5,5,6,6] : [0,0,1,1,0];
    const paintedTravel = unit.id === 'pan' && key === 'splash' ? [{transform:'none'},{transform:'none'}] : bearMotion;
    const played = (poses && await paintedMotion(unit,poses,paintedTravel,stomp ? 920 : unit.enemy ? 470 : 650,stomp && damage !== null ? target : null)) ||
      (heroClip && await playModelFrames(unit, heroClip,
        ranged || spin ? [{transform:'none'}, {transform:'none'}] : bearMotion,
        spin ? 360 : key === 'stab' ? 670 : charged ? 820 : key === 'rapidShot' ? 240 : ranged ? 390 : 650));
    if (!played && stomp) {
      const tile = tileFor(unit);
      const height = Math.max(55, tile.getBoundingClientRect().height);
      tile.style.zIndex = '18';
      try {
        await animate(spriteFor(unit), [
          {transform:'none'},
          {transform:translate(0, 5) + ' scale(1.1,.83)', offset:.16},
          {transform:translate(x * .6, y * .6 - height) + ' rotate(-18deg)', offset:.45},
          {transform:translate(x, y - 3) + ' scale(1.2,.75)', offset:.67},
          {transform:translate(x, y - 3) + ' scale(1.14,.83)', offset:.79},
          {transform:'none'},
        ], 630);
      } finally {
        tile.style.zIndex = '';
      }
    } else if (!played) await animate(spriteFor(unit), [
      {transform:'none'},
      {filter:charged ? 'brightness(1.65) drop-shadow(0 0 7px #ffc367)' : '', transform:translate(-sign * 6, heavy ? -13 : -5) + ' rotate(' + (-sign * (thrust ? 0 : heavy ? 22 : 9)) + 'deg)', offset:.36},
      {transform:translate(x * reach, y * reach) + ' rotate(' + (sign * (thrust ? 0 : heavy ? 22 : 9)) + 'deg)', offset:.73},
      {transform:'none'},
    ], charged ? 580 : unit.enemy ? 470 : 650);
    if (key === 'splash') {
      const drop=cue(unit,'medicine-drop','');
      drop.style.cssText='position:absolute;left:55%;bottom:85%;width:12px;height:8px;border-radius:60%;background:#8fe1ee;box-shadow:4px 2px 0 #d4f5ef';
      try { await animate(drop,[{transform:'none'},{transform:translate(x/2,y/2-30)},{transform:translate(x,y)}],250); }
      finally { drop.remove(); }
    }
    if (ranged) {
      const arrow = document.createElement('span');
      arrow.className = 'battle-arrow';
      const tile = tileFor(unit);
      const bowX = charged ? sign * tile.clientHeight * .84 : 0;
      const rotation = ' rotate(' + Math.atan2(y, x - bowX) + 'rad)';
      tile.append(arrow);
      const effects = [];
      if (charged) {
        const burst = document.createElement('span');
        burst.className = 'power-release-burst';
        burst.setAttribute('aria-hidden','true');
        // Leave a visible gap beyond the bow even as the ring expands.
        burst.style.left = 'calc(50% + ' + (bowX + sign * tile.clientHeight * .29) + 'px)';
        burst.style.transform = rotation.trim();
        const ring = document.createElement('i');
        ring.className = 'power-release-ring';
        const outerRing = ring.cloneNode();
        ring.classList.add('near-ring');
        outerRing.classList.add('far-ring');
        burst.append(ring, outerRing);
        tile.append(burst);
        effects.push(Promise.all([ring, outerRing].map(element => animate(element, [
          {opacity:1, transform:'translate(-50%,-50%) scale(.35)'},
          {opacity:.92, transform:'translate(-50%,-50%) scale(.85)',offset:.4},
          {opacity:0, transform:'translate(-50%,-50%) scale(1.15)'}
        ],320))).finally(()=>burst.remove()));
        effects.push(playModelFrames(unit,'nyo-full-release',[{transform:'none'},{transform:translate(-sign*4,1),offset:.3},{transform:'none'}],320));
      }
      effects.push(animate(arrow,[{transform:translate(bowX,0)+rotation},{transform:translate(x,y)+rotation}],charged ? 170 : 210)
        .finally(()=>arrow.remove()));
      await Promise.all(effects);


    }
    const kind = damage === null ? 'dodge' : stomp || rush ? 'shock' : charged ? 'power' :
      ranged ? 'arrow' : thrust ? 'thrust' : heavy ? 'chop' : 'strike';
    const hit = document.createElement('span');
    hit.className = 'battle-hit' + (heavy ? ' heavy' : '');
    hit.textContent = damage === null ? 'DODGE' : '−' + damage;
    tileFor(target).append(hit);
    await Promise.all([
      impactCue(target, kind),
      cueAnimation(hit, [{opacity:0}, {opacity:1, offset:.2}, {opacity:0, transform:'translate(-50%, -20px)'}], 320),
      (damage === null && target.id === 'htoo' && target.buffs.sidestep > turn
        ? playModelFrames(target, 'htoo-full-evade', [{transform:'none'}, {transform:translate(sign*22,-8), offset:.45}, {transform:'none'}], 330)
        : animate(spriteFor(target), [{transform:'none'}, {transform:translate(sign * (damage === null ? 18 : 8), damage === null ? -9 : -3), offset:.35}, {transform:'none'}], 220)),
    ]);
    hit.remove();
    name?.remove();
  }

  async function rainArrow(point, from, to, rotation, duration) {
    const arrow = document.createElement('span');
    arrow.className = 'battle-arrow';
    arrow.style.top = '18%';
    tileFor(point).append(arrow);
    await animate(arrow, [
      {transform:translate(...from) + ' rotate(' + rotation + 'deg)'},
      {transform:translate(...to) + ' rotate(' + rotation + 'deg)'},
    ], duration);
    arrow.remove();
  }

  async function arrowRain(unit, center, critical) {
    const targets = active(!unit.enemy).filter(target => distance(center, target) <= 1);
    const name = cue(unit, 'skill-caption', 'Arrow Rain');
    const sprite = spriteFor(unit);
    name.style.bottom = '250%';
    for (let i = 0; i < 3; i++) {
      await Promise.all([
        playModelFrames(unit, 'nyo-full-rain', [{transform:'none'}, {transform:'none'}], 320),
        (async () => {
          await new Promise(resolve => setTimeout(resolve,160));
          await rainArrow(unit, [0,-24], [(i - 1) * 20,-140], -78 + i * 9, 145);
        })(),
      ]);
    }
    await Promise.all([-17, 0, 17].map((x, i) =>
      rainArrow(center, [x + 25, -145 - i * 18], [x, 10], 100, 240 + i * 35)));
    const impacts = targets.map(target => {
      const amount = damage(unit, target, 'arrowRain') * (critical ? 2 : 1);
      applyDamage(target, amount);
      const hit = document.createElement('span');
      hit.className = 'battle-hit';
      hit.textContent = '−' + amount;
      tileFor(target).append(hit);
      return { hit, label: target.name + ' −' + amount + ' HP' };
    });
    await Promise.all(impacts.map(async ({hit}) => {
      await cueAnimation(hit, [{opacity:1}, {opacity:0, transform:'translate(-50%, -20px)'}], 350);
      hit.remove();
    }));
    await impactCue(center, 'rain');
    name.remove();
    if (!active(!unit.enemy).length) {
      result = unit.enemy ? 'defeat' : 'victory';
      dialogueStep = 0;
    }
    return unit.name + ' uses Arrow Rain. ' + impacts.map(({label}) => label).join(', ') + (critical ? ' (critical hit).' : '.');
  }

  async function strike(unit, target, key) {
    if (unit.id === 'htoo' && unit.buffs.sidestep > turn) {
      unit.buffs.sidestep = 0;
      render();
    }
    unit.mp -= cost(unit, key);
    unit.acted = true;
    if (key === 'madRush') {
      const slip = await move(unit, rushLanding(unit, target), true);
      if (slip) return slip;
    }
    const critical = unit.buffs.brave > turn && Math.random() < .5;
    const skill = skills[key];
    const base = damage(unit, target, key);
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    unit.heading = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    if (unit.id in paintedRows && dx) spriteFor(unit).classList.toggle('mirrored',unit.enemy ? dx>0 : dx<0);
    if (['htoo','kyan','nyo'].includes(unit.id) && dx) unit.enemyFacing = Math.sign(dx);
    if (key === 'arrowRain') { render(); return arrowRain(unit, target, critical); }
    const dodge = Math.max(target.buffs.pray > turn ? support.pray.dodge : 0,
      target.buffs.sidestep > turn ? support.sidestep.dodge : 0);
    if (unit.blindUntil > turn || (dodge && Math.random() < dodge)) {
      render();
      await fightMotion(unit, target, key, null);
      return target.name + ' dodges ' + unit.name + '’s ' + (key === 'attack' ? 'attack' : skills[key].name) + '.';
    }
    const hits = [];
    let anyCritical = critical;
    while (hits.length < (skill.strikes || 1) && standing(target)) {
      const arrowCritical = Boolean(skill.criticalChance && Math.random() < skill.criticalChance);
      const amount = Math.floor(base * (critical ? 2 : arrowCritical ? skill.criticalPower : 1));
      anyCritical ||= arrowCritical;
      render();
      await fightMotion(unit, target, key, amount, hits.length === 0);
      applyDamage(target, amount);
      hits.push(amount);
    }
    const effects = [];
    if (key==='splash' && standing(target) && Math.random()<.30) {
      target.blindUntil=turn+1;
      effects.push(target.name+' is blinded for one turn.');
    }
    if (standing(target) && (key === 'buttStomp' || (key === 'madRush' && unit.id === 'bro'))) {
      target.dazeTurns = Math.max(target.dazeTurns, 1);
      effects.push(target.name + ' is dazed for one turn.');
    }
    if (standing(target) && key === 'shoulderBreak') {
      target.knockedDown = true;
      target.dazeTurns = Math.max(target.dazeTurns, 2);
      const x = target.x + dx;
      const y = target.y + dy;
      const blocker = at(x, y);
      if (blocker && blocker.enemy === target.enemy) {
        blocker.knockedDown = true;
        blocker.dazeTurns = Math.max(blocker.dazeTurns, 2);
        effects.push('Both enemies are dazed for two turns.');
      } else if (clearTile(x, y)) {
        const [dx, dy] = offset(target, { x, y });
        await animate(spriteFor(target), [{transform:'none'}, {transform:translate(dx, dy)}], 125);
        Object.assign(target, { x, y });
        effects.push(target.name + ' is pushed back and dazed for two turns.');
      } else {
        effects.push(target.name + ' is dazed for two turns.');
      }
    }
    if (!active(target.enemy).length) {
      result = target.enemy ? 'victory' : 'defeat';
      dialogueStep = 0;
    }
    const actionName = key === 'attack' ? ' attacks' : ' uses ' + skills[key].name + ' on';
    return unit.name + actionName + ' ' + target.name + ' for ' + hits.join(' + ') +
      (anyCritical ? ' (critical hit)' : '') + (target.hp ? '.' : ' and defeats them.') + (effects.length ? ' ' + effects.join(' ') : '');
  }

  function kyanFacingEnemy(unit) {
    const foe = active(true).reduce((nearest, enemy) =>
      !nearest || distance(unit, enemy) < distance(unit, nearest) ? enemy : nearest, null);
    return (foe && Math.sign(foe.x - unit.x)) || unit.enemyFacing || 1;
  }

  function frameFighter(point, start = false) {
    tileFor(point).dispatchEvent(new CustomEvent('fighter-camera', {bubbles:true, detail:{start}}));
  }

  const slipLines={en:'Oh no, I slipped!', my:'ဟဲ့ ဟဲ့၊ ချော်ပြီ!'};
  async function playSlip(unit) {
    fallen = unit;
    status = unit.name + ' slipped and can act again next turn.';
    render();
    const bubble = document.createElement('div');
    bubble.className = 'slip-speech';
    bubble.setAttribute('role','status');
    bubble.lang = /^(my|mm)$/.test(new URLSearchParams(location.search).get('lang')) ? 'my' : 'en';
    bubble.textContent = slipLines[bubble.lang];
    field.append(bubble);
    const x = (unit.x + .5) * field.clientWidth / width;
    const view = field.parentElement;
    const start = Math.max(0,view.scrollLeft);
    const left = Math.max(start+3, Math.min(start+view.clientWidth-bubble.offsetWidth-3, x-bubble.offsetWidth/2));
    bubble.style.left = left + 'px';
    bubble.style.top = Math.max(view.scrollTop+3,(unit.y - .85)*field.clientHeight/height - bubble.offsetHeight) + 'px';
    bubble.style.setProperty('--tail',Math.max(6,Math.min(bubble.offsetWidth-12,x-left-4))+'px');
    await new Promise(resolve => setTimeout(resolve,1450));
    bubble.remove();
    if (fallen === unit) {
      fallen = null;
      render();
    }
  }

  async function move(unit, route, rush = false) {
    unit.moved = true;
    const isKyan = unit.id === 'kyan';
    if (isKyan || ['htoo','nyo'].includes(unit.id)) unit.enemyFacing = kyanFacingEnemy(unit);
    const slipAt = route.path.findIndex((step,i) => (!rush || i===route.path.length-1) &&
      puddles.has(squareKey(step.x,step.y)) && Math.random()<.10);
    const path = slipAt<0 ? route.path : route.path.slice(0,slipAt+1);
    const stepMs = (rush ? 250 : Math.min(650,(path.length+1)*125))/path.length;
    for (const step of path) {
      frameFighter(step);
      const [x, y] = offset(unit, step);
      const sprite = spriteFor(unit);
      if (sprite && (isKyan || ['htoo','nyo'].includes(unit.id))) sprite.classList.toggle('mirrored', unit.enemyFacing < 0);
      else if (sprite && x) sprite.classList.toggle('mirrored', unit.enemy ? x > 0 : x < 0);
      const travel = [
        {transform:'none'}, {transform:translate(x / 2, y / 2 - (rush ? 3 : 7)) + ' rotate(-3deg)'},
        {transform:translate(x, y)},
      ];
      const columnStep = step.x - unit.x;
      const backstep = isKyan && columnStep * unit.enemyFacing < 0;
      const kyanClip = columnStep === 0 ? kyanRigDepth : backstep ? kyanRigBackstep : kyanRigWalk;
      const walkClip = ['htoo','nyo'].includes(unit.id) ? unit.id + '-full-walk' : isKyan ? kyanClip : unit.id + '-walk';
      const walk = [{transform:'none'}, {transform:translate(x, y)}];
      const animal = unit.enemy && unit.id in paintedRows;
      const gait = rush ? (unit.id==='bro' ? [6,6] : [2,3]) : unit.id.startsWith('sambar') ? [0,1,0] : [0,1,2,3,0];
      const played = animal ? await paintedMotion(unit,gait,walk,stepMs) :
        await playModelFrames(unit, walkClip, walk, stepMs);
      if (!played) {
        await animate(sprite, travel, stepMs);
      }
      Object.assign(unit, step);
      render();
      if (slipAt>=0 && step===path[slipAt]) {
        endTurnOnSlip(unit);
        await playSlip(unit);
        return unit.name + ' slips in a puddle and loses the rest of this turn.';
      }
    }
    return '';
  }

  function select(unit) {
    selected = unit;
    frameFighter(unit);
    skillsOpen = false;
    inspecting = null;
    action = 'idle';
    status = unit.name + ' selected.';
    render();
  }

  async function clickTile(x, y) {
    if (intro || result || busy) return;
    const unit = at(x, y);
    if (action === 'patch') {
      if (canPatch(selected, unit)) return patch(selected, unit);
      if (unit) {
        status = unit === selected ? 'Patch targets another ally.' :
          unit.enemy ? 'Patch only heals teammates.' :
          unit.hp >= unit.maxHp ? unit.name + ' already has full HP.' :
          'That teammate is outside Patch’s five-square range.';
        render();
      }
      return;
    }
    if (unit && !unit.enemy) return select(unit);
    const hit = skills[action] && canAttack(selected, unit, action);
    const route = action === 'move' && !selected.moved && !selected.dazeTurns && steps(selected, moveRange(selected)).get(squareKey(x, y));
    if (!hit && !route) {
      if (unit?.enemy) {
        inspecting = unit;
        renderInfo();
      }
      return;
    }
    await duringMotion(async () => {
      if (hit) {
        status = await strike(selected, unit, action);
      } else {
        const slip = await move(selected, route);
        action = 'idle';
        status = slip || selected.name + ' moved. Choose an attack or select another ally.';
      }
    });
  }

  async function duringMotion(run, enemyPhase = false) {
    busy = true;
    animals = enemyPhase;
    inspecting = null;
    render();
    try {
      await run();
    } finally {
      busy = animals = false;
      render();
    }
  }

  function rollingLane(unit, dx, dy) {
    const lane = [];
    for (let step = 1; step <= 3; step++) {
      const x = unit.x + dx * step, y = unit.y + dy * step;
      if (x < 0 || y < 0 || x >= width || y >= height || blocked.has(squareKey(x, y))) break;
      lane.push({x, y});
    }
    return lane;
  }

  function applyDamage(target, amount) {
    const before = target.hp;
    target.hp = Math.max(0, before - amount);
    const crossesThreshold = target.id === 'bro' && target.hp > 0 &&
      before * 10 >= target.maxHp && target.hp * 10 < target.maxHp;
    const losesPartner = target.id === 'ms' && before > 0 && target.hp === 0;
    if (crossesThreshold || losesPartner) {
      const bear = units.find(unit => unit.id === 'bro');
      if (bear && standing(bear)) bear.frenzyUntil = turn + 3;
    }
  }

  const rollUnlocked = unit => unit.id === 'bro' && standing(unit) && unit.frenzyUntil > turn;

  async function rollingStone(unit, lane) {
    const tile = tileFor(unit), sprite = spriteFor(unit);
    const label = cue(unit, 'skill-caption', 'Rolling Stone');
    const original = sprite.src, layer = tile.style.zIndex;
    const notes = [], cues = [];
    unit.acted = true;
    try {
      sprite.src = 'assets/game/bear-revenge/bro-bear-roll.webp';
      await sprite.decode().catch(() => {});
      tile.style.zIndex = '20';
      const direction = Math.sign(lane[0].x - unit.x || lane[0].y - unit.y);
      const pose = (point, step) => {
        const [x, y] = offset(unit, point);
        return {transform: translate(x, y) + ' rotate(' + direction * step * 180 + 'deg) scale(.82)'};
      };
      let previous = pose(unit, 0);
      const path = [unit, ...lane];
      for (let tick = 1; tick <= 2 * lane.length; tick++) {
        const step = tick <= lane.length ? tick : 2 * lane.length - tick;
        const point = path[step];
        const next = pose(point, step);
        await animate(sprite, [previous, next], tick <= lane.length ? 185 : 145);
        previous = next;
        const target = at(point.x, point.y);
        if (!target || target.enemy === unit.enemy) continue;
        const dodge = Math.max(target.buffs.pray > turn ? support.pray.dodge : 0,
          target.buffs.sidestep > turn ? support.sidestep.dodge : 0);
        const amount = unit.blindUntil > turn || Math.random() < dodge ? 0 : damage(unit, target, 'rollingStone');
        applyDamage(target, amount);
        notes.push(target.name + (amount ? ' −' + amount + ' HP' : ' dodged'));
        cues.push(impactCue(target, 'impact', amount ? '−' + amount : 'Dodge'));
      }
      await Promise.all(cues);
    } finally {
      sprite.src = original;
      tile.style.zIndex = layer;
      label.remove();
    }
    if (!active(!unit.enemy).length) {
      result = unit.enemy ? 'defeat' : 'victory';
      dialogueStep = 0;
    }
    return unit.name + ' uses Rolling Stone. ' + notes.join(', ') + '.';
  }

  async function animalAttack(enemy, allies) {
    if (rollUnlocked(enemy)) {
      let best = [], most = 0;
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        const lane = rollingLane(enemy, dx, dy);
        const count = lane.filter(p => allies.some(a => a.x === p.x && a.y === p.y)).length;
        if (count > most) { most = count; best = lane; }
      }
      if (most) return rollingStone(enemy, best);
    }
    const techniques = enemy.id === 'bro' && turn % 2 === 0 ?
      ['madRush', 'bigSlap', 'buttStomp'] : enemy.techniques;
    for (const key of [...techniques, 'attack']) {
      const target = allies.find(ally => canAttack(enemy, ally, key));
      if (target) return strike(enemy, target, key);
    }
    return '';
  }

  function enemyTurn() {
    if (!busy && !intro && !result) return duringMotion(resolveAnimals, true);
  }

  async function resolveAnimals() {
    fallen = null;
    const notes = [];
    for (const ally of active(false)) {
      finishStatusTurn(ally);
    }
    for (const enemy of active(true)) {
      if (result) break;
      if (enemy.defending) {
        enemy.defending = false;
        render();
      }
      if (enemy.dazeTurns) {
        await animate(spriteFor(enemy),[{transform:'none'},{transform:'rotate(-9deg)'},{transform:'rotate(9deg)'},{transform:'none'}],500);
        finishStatusTurn(enemy);
        notes.push(enemy.name + ' loses its turn to daze.');
        continue;
      }
      enemy.acted = false;
      const allies = active(false);
      let attack = await animalAttack(enemy, allies);
      if (!attack && enemy.id==='bro' && supplies.potions) {
        const ally = active(true).filter(u=>u.hp<u.maxHp).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
        if (ally) {
          const amount=Math.min(100,ally.maxHp-ally.hp);
          ally.hp+=amount;
          supplies.potions--;
          enemy.acted=true;
          render();
          await healingCues([{ally,amount}]);
          attack=enemy.name+' uses a potion. '+ally.name+' recovers '+amount+' HP.';
        }
      }
      if (!attack) {
        const nearest = tile => allies.reduce((best, ally) => Math.min(best, distance(tile, ally)), Infinity);
        const step = [...steps(enemy, moveRange(enemy)).values()].sort((a, b) => nearest(a) - nearest(b))[0];
        if (step && nearest(step) < nearest(enemy)) attack = await move(enemy, step);
        if (!attack) attack = await animalAttack(enemy, allies);
      }

      finishStatusTurn(enemy);
      if (attack) notes.push(attack);
      else if (animalGuard.has(enemy.id)) {
        enemy.defending = enemy.acted = true;
        notes.push(enemy.name + ' defends.');
        render();
      }
    }
    turn++;
    const heals = result ? [] : healPrayingTeam();
    if (heals.length) notes.push('Pray restores ' + totalHealed(heals) + ' HP across the team.');
    for (const ally of active(false)) {
      ally.defending = false;
      ally.acted = false;
      ally.moved = false;
    }
    selected = active(false).find(u=>!u.dazed) || active(false)[0];
    action = 'idle';
    skillsOpen = false;
    status = notes.join(' ') || 'The animals close in.';
    render();
    if (heals.length) await healingCues(heals);
  }

  function button(label, listener, disabled = false, pressed = null) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.disabled = disabled;
    if (pressed !== null) element.setAttribute('aria-pressed', pressed);
    element.addEventListener('click', listener);
    return element;
  }

  function paintTile(tile, unit, escaping, bodies) {
    tile.replaceChildren();
    tile.classList.remove('occupied');
    for (const [index, body] of bodies.entries()) {
      const marker = document.createElement('img');
      marker.src = 'assets/game/defeated-marker.svg';
      marker.alt = body.name + ' · Defeated';
      marker.style.cssText = 'position:absolute;width:80%;height:95%;object-fit:contain;left:10%;bottom:5%;pointer-events:none;transform:translateX(' + Math.min(index,3)*4 + 'px)';
      tile.append(marker);
    }
    if (!unit || (intro && unit.enemy && !(unit.id.startsWith('sambar') ? stagsVisible : bearsVisible))) return;
    const sprite = document.createElement('img');
    sprite.className = intro && unit.id === 'bro' ? 'unit-sprite challenge' : 'unit-sprite';
    let art = unit.id === 'kyan' ? 'kyan-reference-idle' : unit.art;
    if (unit.id === 'than' && (intro || result === 'defeat' || fallen)) art = 'nga-than-startled';
    if (unit.id === 'bro' && !intro) art = 'bro-bear-ready';
    if (unit.id === 'htoo' && unit.buffs.sidestep > turn && !unit.defending && !escaping && unit !== fallen) {
      art = 'htoo-toe-stance';
      sprite.style.cssText = 'height:199%;width:auto;aspect-ratio:320 / 224;left:50%;bottom:7%;translate:-50% 0;';
    }
    if (unit.defending && !escaping && unit !== fallen && (!unit.enemy || animalGuard.has(unit.id))) {
      art = unit.id === 'bro' ? 'bro-bear-grin' : unit.id === 'kyan' ? 'kyan-approved-def' : unit.art + '-defend';
      if (unit.id === 'ms') art='ms-paw-guard';
      if (unit.id === 'pan') art='pan-pouch-guard';
      sprite.classList.add('guarding');
    }
    if (unit.id === 'kyan') sprite.style.cssText = kyanRigLayout;
    sprite.src = 'assets/game/bear-revenge/' + art + '.webp';
    sprite.alt = '';
    sprite.draggable = false;
    tile.classList.add('occupied');
    const [dx, dy] = unit.heading;
    const mirrored = ['htoo','kyan','nyo'].includes(unit.id) ? (unit.enemyFacing || kyanFacingEnemy(unit)) < 0 :
      dx && (unit.enemy ? dx > 0 : dx < 0);
    const lookAtSlip = fallen && fallen!==unit && fallen.x!==unit.x;
    const faceLeft = lookAtSlip ? (unit.enemy ? fallen.x>unit.x : fallen.x<unit.x) : mirrored;
    if (escaping || faceLeft) sprite.classList.add('mirrored');
    if (unit.knockedDown && !fallen) sprite.classList.add('knocked-down');
    tile.append(sprite);
    if (unit.frenzyUntil > turn) {
      const badge = cue(unit, 'skill-caption', 'Frenzy');
      badge.style.bottom = '205%';
    }
    for (const key of ['pray', 'valor', 'brave', 'sidestep']) {
      if (unit.buffs[key] > turn) cue(unit, 'skill-aura aura-' + key);
    }
    if (unit.blindUntil > turn && standing(unit)) {
      const band = document.createElement('span');
      band.setAttribute('aria-label','Blind');
      const eyeX = unit.id==='bro' ? 40 : 23;
      band.style.cssText='position:absolute;pointer-events:none;z-index:2;width:24%;height:10%;border-radius:40%;background:#211c1e;transform:translateX(-50%) rotate(-6deg);left:'+(mirrored?100-eyeX:eyeX)+'%;bottom:'+(unit.id==='bro'?160:unit.id==='ms'?95:112)+'%';
      tile.append(band);
    }
    if (unit.dazeTurns && standing(unit)) {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      for (let i=0; i<3; i++) {
        const star = document.createElement('span');
        star.textContent = '★';
        star.setAttribute('aria-hidden', 'true');
        star.style.cssText = 'position:absolute;z-index:2;pointer-events:none;color:#ffe473;text-shadow:0 1px 2px #563817;bottom:' + (unit.id==='bro' ? 198 : 155) + '%;left:50%';
        const orbit = Array.from({length:13}, (_,k) => {
          const angle = Math.PI*2*(i/3+k/12);
          return {transform:'translate(-50%,50%) translate(' + 1.1*Math.cos(angle) + 'em,' + .35*Math.sin(angle) + 'em)'};
        });
        star.style.transform = orbit[0].transform;
        tile.append(star);
        if (!still) star.animate?.(orbit,{duration:1450,iterations:Infinity});
      }
    }
    if (unit.defending && !escaping && unit !== fallen) {
      const guard = document.createElement('span');
      guard.textContent = 'DEF';
      guard.setAttribute('aria-hidden', 'true');
      guard.style.cssText = 'position:absolute;z-index:2;left:50%;bottom:20%;transform:translateX(-50%);' +
        'pointer-events:none;background:#183449;color:#deefff;border:1px solid #9ec9e6;' +
        'border-radius:3px;padding:1px 3px;font:bold .65rem system-ui;';
      if (unit.id === 'kyan') {
        guard.style.bottom = '0';
        guard.style.left = '82%';
      }
      tile.append(guard);
    }

    if (unit.enemy && !intro) {
      const heading = document.createElement('span');
      heading.className = 'heading';
      heading.textContent = dx < 0 ? '←' : dx > 0 ? '→' : dy < 0 ? '↑' : '↓';
      tile.append(heading);
    } else if (!unit.enemy && intro && stagsVisible) {
      const reaction = document.createElement('span');
      reaction.className = 'reaction';
      reaction.textContent = unit.id === 'than' ? '😨' : '!';
      tile.append(reaction);
    }
    if (fallen) {
      const reaction = document.createElement('span');
      reaction.className = 'reaction slip-reaction';
      reaction.textContent = fallen === unit ? '✦' : '?';
      reaction.setAttribute('aria-hidden', 'true');
      tile.append(reaction);
    }
    const hp = document.createElement('meter');
    hp.max = unit.maxHp;
    hp.value = unit.hp;
    hp.setAttribute('aria-label', unit.name + ' health');
    tile.append(hp);
  }

  function openBriefing(mode) {
    briefingMode = mode;
    get('start').textContent = mode === 'mission' ? 'Begin Mission' : 'Return to Mission';
    if (!briefing.open) briefing.showModal();
  }

  function currentDialogue() {
    return (intro ? conversations.opening : conversations[result]) || [];
  }

  function dialoguePosition(unit) {
    const occupant = at(unit.x, unit.y);
    if (!occupant || occupant === unit) return unit;
    return tiles.filter(({ x, y }) => clearTile(x, y)).sort((a, b) => distance(a, unit) - distance(b, unit))[0];
  }

  function renderDialogue() {
    const line = currentDialogue()[dialogueStep];
    const peek = Boolean(result && line?.[0] === 'nyo');
    const aside = get('nyo-aside');
    aside.hidden = !peek || briefing.open;
    if (!aside.hidden) get('nyo-line').textContent = line[1];
    talk.hidden = chapter.open || chasing || briefing.open || !line || peek;
    if (talk.hidden) return;
    const [id, words] = line;
    const speaker = units.find(unit => unit.id === id);
    const position = dialoguePosition(speaker) || speaker;
    const below = position.y < 2;
    const art = id === 'than' && result === 'defeat' ? 'nga-than-startled' :
      id === 'bro' && !intro ? 'bro-bear-ready' : speaker.art;
    talk.style.setProperty('--speaker-x', (position.x + .5) * 100 / width + '%');
    talk.style.setProperty('--speaker-y', (position.y + (below ? .9 : id === 'bro' ? -1.1 : -.8)) * 100 / height + '%');
    talk.classList.toggle('below-speaker', below);
    talk.classList.toggle('left-speaker', position.x < width / 3);
    talk.classList.toggle('right-speaker', position.x >= width * 2 / 3);
    get('talk-face').src = 'assets/game/bear-revenge/' + art + '.webp';
    get('talk-speaker').textContent = speaker.name;
    get('talk-line').textContent = words;
    const viewport = field.parentElement;
    const speakerX = (position.x + .5) * field.clientWidth / width;
    if (viewport.scrollWidth > viewport.clientWidth) viewport.scrollLeft = speakerX - viewport.clientWidth / 2;
  }

  function renderInfo() {
    const unit = inspecting || selected;
    get('unit-info').hidden = !unit;
    if (!unit) return;
    get('unit-face').src = 'assets/game/bear-revenge/' + unit.art + '.webp';
    get('unit-name').textContent = unit.name;
    get('unit-rank').textContent = unit.rank + ' · Lv. ' + unit.level;
    for (const [key, value, max] of [['hp', unit.hp, unit.maxHp], ['mp', unit.mp, unit.maxMp]]) {
      const meter = get('unit-' + key);
      meter.max = max;
      meter.value = value;
      get('unit-' + key + '-text').textContent = value + ' / ' + max;
    }
    get('unit-atk').textContent = unit.str;
    get('unit-def').textContent = unit.def;
    const effects = Object.entries(unit.buffs).filter(([, expiry]) => expiry > turn)
      .map(([key, expiry]) => support[key].name + ' (' + (expiry - turn) + ' turns)');
    if (unit.slipped) effects.push('Slipped · recovers next turn');
    if (unit.dazeTurns) effects.push('Dazed');
    if (unit.blindUntil > turn) effects.push('Blind');
    if (unit.frenzyUntil > turn) effects.push('Frenzy · +10% ATK and DEF · ' + (unit.frenzyUntil - turn) + ' turns');
    if (rollUnlocked(unit)) effects.push('Rolling Stone · ready');
    if (unit.defending) effects.push('Defending (+30% DEF)');
    get('unit-effects').textContent = effects.join(' · ');
  }

  function render() {
    const playable = !intro && !result && !busy;
    field.classList.toggle('is-cinematic', !playable && dialogueStep < currentDialogue().length);
    const than = units.find(unit => unit.id === 'than');
    const victoryPosition = result === 'victory' ? dialoguePosition(than) : null;
    const endingLine = result && currentDialogue()[dialogueStep];
    const endingSpeaker = endingLine && endingLine[0] !== "nyo" ? units.find(unit => unit.id === endingLine[0]) : null;
    const speakerPosition = endingSpeaker ? dialoguePosition(endingSpeaker) : null;
    const available = playable && action === 'move' && !selected.moved && !selected.dazeTurns ? steps(selected, moveRange(selected)) : new Map();
    for (const { tile, x, y } of tiles) {
      const victoryTile = victoryPosition?.x === x && victoryPosition.y === y;
      const endingTile = speakerPosition?.x === x && speakerPosition.y === y;
      const escaping = victoryTile && !endingLine;
      const unit = victoryTile ? than : endingTile ? endingSpeaker : at(x, y);
      const key = squareKey(x, y);
      const terrain = stream.has(key) ? 'stream' : banks.has(key) ? 'bank' : puddles.has(key) ? 'puddle' :
        trees.has(key) ? 'tree' : rocks.has(key) ? 'rock' : 'ground';
      const terrainLabel = {
        stream: 'Stream · blocked',
        bank: 'Reedy stream bank · blocked',
        puddle: 'Puddle · 10% chance to slip and lose the rest of the turn',
        tree: 'Tree · blocked',
        rock: 'Rock · blocked',
        ground: 'Square ' + (x + 1) + ', ' + (y + 1),
      }[terrain];
      const healTarget = Boolean(playable && action === 'patch' && canPatch(selected, unit));
      const target = Boolean(playable && skills[action] && canAttack(selected, unit, action));
      const movable = available.has(squareKey(x, y));
      tile.classList.toggle('move', movable || healTarget);
      tile.classList.toggle('target', target);
      tile.dataset.terrain = terrain;
      if (terrain === 'puddle') tile.dataset.terrainVariant = (x + 2 * y) % 3;
      tile.classList.toggle('selected', Boolean(playable && unit && unit === selected));
      tile.classList.toggle('boss', unit?.id === 'bro');
      tile.classList.toggle('has-valor', Boolean(unit && unit.buffs.valor > turn));
      tile.classList.toggle('has-brave', Boolean(unit && unit.buffs.brave > turn));
      tile.style.setProperty('--unit-layer', y + 1);
      tile.classList.toggle('fallen', Boolean(unit && unit === fallen));
      tile.title = unit ? unit.name + ' · ' + unit.hp + ' HP' + (unit.dazeTurns ? ' · Dazed' : '') + (target ? ' · ' + damage(selected, unit, action) * (skills[action].strikes || 1) + ' forecast damage' : '') + (healTarget ? ' · Patch +' + Math.min(unit.maxHp - unit.hp, support.patch.healing) + ' HP' : '') + (terrain === 'puddle' ? ' · ' + terrainLabel : '') + (fallen ? unit === fallen ? ' · Slipped' : ' · Surprised' : '') : terrainLabel;
      tile.setAttribute('aria-label', tile.title);
      tile.tabIndex = target || movable || (playable && unit) ? 0 : -1;
      const bodies = units.filter(body => body.hp <= 0 && body.x === x && body.y === y);
      if (!unit && bodies.length) tile.setAttribute('aria-label', tile.title = bodies.map(body => body.name + ' · Defeated').join(', '));
      paintTile(tile, unit && standing(unit) ? unit : null, escaping, bodies);
      tile.classList.toggle('victory-run', escaping);
      if (escaping) tile.style.setProperty('--escape-distance', -(x + 2) * 103 + '%');
    }
    const message = get('battle-status');
    const endings = {
      victory: 'Victory! The animals retreat.',
      defeat: 'Defeat. The forest belongs to Brother Bear.',
    };
    message.textContent = endings[result] || (intro ? status : 'Round ' + turn + ' · ' + status);
    get('turn-label').textContent = 'Turn ' + turn + (animals ? ' · Animals' : ' · Family');
    get('skip-chase').hidden = !intro || chapter.open;
    get('guide').disabled = busy || intro;
    get('restart').disabled = busy;
    renderDialogue();
    get('end-turn').hidden = intro || Boolean(result);
    get('end-turn').disabled = busy;
    get('roster').replaceChildren(...active(false).map(unit =>
      button(unit.name + (unit.slipped ? ' · Slipped' : unit.dazeTurns ? ' · Dazed' : unit.acted ? ' ✓' : ''), () => select(unit), !playable, unit === selected)));
    renderInfo();
    const actions = get('actions');
    actions.replaceChildren();
    if (!playable) return;
    if (!skillsOpen) {
      renderCommands(actions);
      return;
    }
    for (const key of selected.techniques) {
      const skill = support[key];
      if (skill) {
        const disabled = !canSupport(selected, key);
        if (key === 'patch') {
          actions.append(button('Patch · 150 HP · 5 tile range · 75 MP', () => {
            action = key;
            status = active(false).some(ally => canPatch(selected, ally)) ?
              'Select a highlighted injured teammate within five squares.' :
              'Patch needs another teammate with missing HP within five squares. No eligible teammate is in range.';
            render();
          }, disabled, action === key));
        } else {
          const remaining = Math.max(0, (selected.readyOn[key] || 0) - turn);
          const label = skill.name + ' · ' + skill.bonus + ' · ' + supportCost(selected, key) + ' MP' +
            (remaining ? ' · Ready T' + selected.readyOn[key] : ' · ' + skill.duration + ' turns · ' + skill.cooldown + ' turn cooldown');
          actions.append(button(label, () => rally(selected, key), disabled));
        }
        continue;
      }
      const label = skills[key].name + ' · ' + skills[key].range(selected) + ' tile range' + (cost(selected, key) ? ' · ' + cost(selected, key) + ' MP' : '');
      actions.append(button(label, () => { inspecting = null; action = key; if (key === 'arrowRain') status = 'Select an enemy within seven squares. Arrow Rain also hits enemies on adjacent squares.'; render(); }, selected.acted || Boolean(selected.dazeTurns) || selected.mp < cost(selected, key), action === key));
    }
    actions.append(button('Back', () => {
      skillsOpen = false;
      action = 'idle';
      render();
    }));
  }

  function renderCommands(actions) {
    const dazed = Boolean(selected.dazeTurns || selected.slipped);
    const spent = dazed || selected.acted;
    actions.append(
      button('Move', () => {
        inspecting = null;
        action = 'move';
        status = 'Choose a highlighted square for ' + selected.name + '.';
        render();
      }, dazed || selected.moved, action === 'move'),
      button('Attack', () => {
        inspecting = null;
        action = 'attack';
        status = 'Choose a highlighted enemy to attack.';
        render();
      }, spent, action === 'attack'),
      button('Skills', () => {
        inspecting = null;
        skillsOpen = true;
        action = 'idle';
        render();
      }, spent || !selected.techniques.length),
      button('Herb ×'+supplies.herbs, () => {
        const ally = selected;
        const amount = supplies.heal(ally);
        if (!amount) return;
        inspecting = null;
        action = 'idle';
        status = ally.name+' recovers '+amount+' HP.';
        return duringMotion(()=>healingCues([{ally,amount}]));
      }, spent || !supplies.herbs || selected.hp>=selected.maxHp),
      button('Def', () => {
        inspecting = null;
        action = 'idle';
        if (selected.id === 'kyan') selected.enemyFacing = kyanFacingEnemy(selected);
        if (!supplies.defend(selected)) return;
        status = selected.name + ' takes a defensive stance.';
        render();
      }, spent)
    );
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = button('', () => clickTile(x, y));
      tile.className = 'tile';
      field.append(tile);
      tiles.push({ tile, x, y });
    }
  }
  function beginBattle() {
    chaseRun++;
    if (chapter.open) chapter.close();
    for (const unit of units) {
      const [x,y]=ambush[unit.id];
      Object.assign(unit,{x,y,heading:[unit.enemy && x>7 ? -1 : 1,0]});
    }
    intro=chasing=false;
    dialogueStep=0;
    status='Select an ally, then choose Move, Attack, or a skill.';
    render();frameFighter(selected,true);
    get('roster').firstElementChild.focus({preventScroll:true});
  }

  async function runBeat(next) {
    if (chasing) return;
    if (next>=conversations.opening.length) return beginBattle();
    const token=chaseRun;
    chasing=true;
    dialogueStep=next;
    if(next===3) bearsVisible=true;
    if(next===4) stagsVisible=true;
    render();
    async function runAcross(u,toX,toY,entry=0) {
      const sprite=spriteFor(u);
      const [dx,dy]=offset(u,{x:toX,y:toY});
      const start=entry*tileFor(u).clientWidth;
      sprite.classList.toggle('mirrored',u.enemy && (dx-start)>0);
      const frames=[{transform:translate(start,0)},{transform:translate(dx,dy)}];
      const seconds=Math.max(1,Math.abs(toX-u.x-entry),Math.abs(toY-u.y));
      const duration=seconds*210;
      if(u.enemy){
        const gait=u.id.startsWith('sambar')?[0,1]:[0,1,2,3];
        await paintedMotion(u,Array.from({length:seconds*4+1},(_,i)=>gait[i%gait.length]),frames,duration);
      } else {
        const clip=u.id==='kyan'?kyanRigWalk:['nyo','htoo'].includes(u.id)?u.id+'-full-walk':u.id+'-walk';
        await playModelFrames(u,clip,frames,duration);
      }
      if(token===chaseRun) Object.assign(u,{x:toX,y:toY});
    }
    const moves=[];
    if(next===1 || next===2 || next===4) {
      for(const u of active(false)){
        const [x,y]=ambush[u.id];
        moves.push(runAcross(u,x-(next===1?4:next===2?2:0),y));
      }
    }
    if(next===3 || next===4){
      for(const u of units.filter(u=>u.id==='bro'||u.id==='ms')){
        const [x,y]=ambush[u.id];
        moves.push(runAcross(u,next===3?2:x,y,next===3?-2:0));
      }
    }
    if(next===4){
      for(const u of units.filter(u=>u.id.startsWith('sambar'))){
        const [x,y]=ambush[u.id];moves.push(runAcross(u,x,y));
      }
    }
    await Promise.all(moves);
    if(token!==chaseRun)return;
    chasing=false;render();get('talk-next').focus({preventScroll:true});
  }
  get('chapter-continue').addEventListener('click',()=>{
    chapter.close();
    for (const u of units) {
      const [x,y]=ambush[u.id];
      u.x=u.enemy?(u.id.startsWith('sambar')?Math.min(17,x+3):0):x-6;
      u.y=y;
      u.heading=[u.id.startsWith('sambar')?-1:1,0];
    }
    runBeat(0);
  });
  chapter.addEventListener('cancel',e=>{e.preventDefault();beginBattle()});
  get('chapter-skip').addEventListener('click',beginBattle);
  get('skip-chase').addEventListener('click',beginBattle);
  get('start').addEventListener('click', () => {
    briefing.close();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const clip of Object.keys(walkFrameCounts)) loadModelFrames(clip);
      for (const clip of [kyanCheerClip, kyanChopClip, kyanPokeClip]) loadModelFrames(clip);
    }
    renderDialogue();
    if (!talk.hidden) get('talk-next').focus({ preventScroll: true });
  });
  get('guide').addEventListener('click', () => {
    openBriefing('guide');
    renderDialogue();
  });
  briefing.addEventListener('cancel', event => {
    if (briefingMode === 'mission') {
      event.preventDefault();
      return;
    }
    briefing.close();
    renderDialogue();
    event.preventDefault();
  });
  get('talk-next').addEventListener('click', () => {
    if(intro) return runBeat(dialogueStep+1);
    dialogueStep++;
    render();
    if (!get('nyo-aside').hidden) get('nyo-finish').focus({preventScroll:true});
    else if (talk.hidden) get('restart').focus({ preventScroll: true });
  });
  get('nyo-finish').addEventListener('click', () => {
    dialogueStep++;
    render();
    get('restart').focus({preventScroll:true});
  });
  get('end-turn').addEventListener('click', enemyTurn);
  get('restart').addEventListener('click', setup);
  setup();
})();
