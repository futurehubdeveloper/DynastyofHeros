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
  const scenes = [
    {
      room: 'prologue', title: 'Prologue', cast: [],
      lines: [
        { text: 'On the night Kyansittha was born, the earth shook. By morning, Prince Min Saw would send soldiers looking for a child he had never seen.' },
        { text: 'Mg Kan was three years old. He could not know that the little hand around his finger belonged to a future king. To him, Kyansittha would grow up to be his little brother.' }
      ]
    },
    {
      room: 'study', title: 'The reading room',
      props: [
        { sprite: 'scroll-table', label: 'Low reading table with manuscripts and a bundle of spare scrolls', x: 45.6, y: 76, h: 15.5 }
      ],
      cast: [
        { id: 'saw', sprite: 'saw-reading', x: 35, y: 74, h: 24 },
        { id: 'guard', sprite: 'palace-guard', portrait: 'palace-guard-portrait', x: 65, y: 71, h: 34, left: true, enters: 3 }
      ],
      lines: [
        { text: 'Long after the palace lamps were lit, Prince Min Saw sat reading.' },
        { text: 'The water trembled in its bowl. Then the whole room shook.', cue: 'quake' },
        { who: 'saw', text: 'Guard!', pose: 'saw-speaking' },
        { who: 'guard', text: 'Your Highness! The earth is shaking! Tiles are falling in the courtyard.' },
        { who: 'guard', text: 'People are fleeing into the streets. Please, Your Highness, the open courtyard is safer.' },
        { who: 'saw', text: 'Send help at once. Mobilise the army if necessary. Save as many people as you can.' }
      ]
    },
    {
      room: 'sitting', title: 'The next morning · The prince’s living room',
      props: [
        { sprite: 'fruit-table', label: 'Side table with a fruit dish, jug and cup', x: 73.5, y: 74, h: 16 }
      ],
      cast: [
        { id: 'saw', sprite: 'saw-throne', portrait: 'saw-seated', x: 61, y: 75, h: 34, left: true },
        { id: 'seer', sprite: 'pone-nar', x: 37, y: 78, h: 31 },
        { id: 'guard', sprite: 'palace-guard', portrait: 'palace-guard-portrait', x: 86, y: 68, h: 30, left: true, enters: 3 }
      ],
      lines: [
        { who: 'seer', text: 'A boy was born last night. One day he will sit on Bagan’s throne.' },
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
        { id: 'escort', sprite: 'escort', x: 72, y: 69, h: 30, left: true, enters: 3 }
      ],
      lines: [
        { who: 'maya', text: 'Pyin Sa, listen. They’re knocking on doors. Come with me. I’ll carry the baby.' },
        { who: 'mother', text: 'Give me your arm, A May Mya. I can walk.' },
        { who: 'maya', text: 'Mg Kan, stay beside me. We’re going together.' },
        { who: 'escort', text: 'Please follow me closely, Princess. The carriage is waiting.' }
      ]
    }
  ];

  const spriteUrl = key => ASSETS[key] || art + key + '.webp';
  const actors = new Map();
  const talk = el('storyTalk');
  const next = el('storyNext');
  const pause = el('storyPause');
  let sceneIndex = 0, lineIndex = 0, timer = null, due = 0, remaining = 0;
  let paused = false, finished = false;
  // Keep the next room ready while the player reads this one.
  const preload = url => { const image = new Image(); image.src = url; };
  function buildScene() {
    const scene = scenes[sceneIndex];
    stage.dataset.room = scene.room;
    el('storySet').style.backgroundImage = 'url("' + art + scene.room + '.webp")';
    el('storyLocation').textContent = scene.title;
    el('storyActors').replaceChildren();
    actors.clear();
    for (const item of scene.cast.concat(scene.props || [])) {
      const node = document.createElement('div');
      node.className = 'story-actor';
      node.style.left = item.x + '%';
      node.style.top = item.y + '%';
      node.style.height = item.h + '%';
      node.style.zIndex = String(Math.round(item.y));
      node.style.setProperty('--face', item.left ? '-1' : '1');
      const model = document.createElement('img');
      model.alt = item.label || names[item.id];
      if (item.id) model.addEventListener('load', positionTalk);
      model.src = spriteUrl(item.sprite);
      node.append(model);
      node.hidden = item.enters !== undefined;
      el('storyActors').append(node);
      if (item.id) actors.set(item.id, { ...item, node, model });
    }
    const upcoming = scenes[sceneIndex + 1];
    if (upcoming) {
      preload(art + upcoming.room + '.webp');
      upcoming.cast.concat(upcoming.props || []).forEach(item => preload(spriteUrl(item.sprite)));
    }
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
    if (paused || finished || document.hidden) return;
    due = performance.now() + remaining;
    timer = setTimeout(advance, remaining);
  }
  function holdTimer() {
    if (timer !== null) remaining = Math.max(0, due - performance.now());
    cancelTimer();
  }
  function showLine() {
    const scene = scenes[sceneIndex], line = scene.lines[lineIndex];
    const prologue = scene.room === 'prologue';
    const who = actors.get(line.who);
    stage.dataset.beat = lineIndex % 2 ? 'odd' : 'even';
    if (scene.room === 'chamber' && line.who === 'maya' && lineIndex === 2) {
      who.node.style.setProperty('--face', '1');
    }
    for (const actor of actors.values()) {
      if (actor.node.hidden && lineIndex >= actor.enters) {
        actor.node.hidden = false;
        if (!paused) actor.node.classList.add('arriving');
      }
    }
    if (who && line.pose) {
      who.model.src = spriteUrl(line.pose);
      who.node.style.height = '33%';
    }
    el('storyWorld').classList.toggle('quake', !paused && line.cue === 'quake');
    el('storyPage').hidden = !prologue;
    el('storyLocation').hidden = prologue;
    el('storyNarration').hidden = prologue || !!who;
    talk.hidden = !who;
    if (prologue) {
      el('storyPassage').textContent = line.text;
    } else if (who) {
      el('storyName').textContent = names[who.id];
      el('storySpeech').textContent = line.text;
      el('storyFace').src = who.portrait ? spriteUrl(who.portrait) : who.model.src;
      talk.classList.toggle('portrait-right', who.left === true);
      positionTalk();
    } else {
      el('storyNarration').textContent = line.text;
    }
    el('storySkipPage').hidden = !prologue;
    next.textContent = sceneIndex === scenes.length - 1 && lineIndex === scene.lines.length - 1
      ? 'Enter courtyard' : 'Next';
    remaining = Math.max(who ? 3600 : 4800, 1600 + line.text.split(/\s+/).length * 365);
    schedule();
  }
  function enterMission() {
    if (finished) return;
    finished = true;
    cancelTimer();
    layout.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    document.removeEventListener('keydown', keyboard);
    stage.hidden = true;
    frame.classList.remove('story-active');
    // The helper has already delivered the handoff in the princess's chamber.
    begin(false);
  }
  function advance() {
    if (finished) return;
    if (++lineIndex >= scenes[sceneIndex].lines.length) {
      lineIndex = 0;
      if (++sceneIndex >= scenes.length) { enterMission(); return; }
      buildScene();
    }
    showLine();
  }
  function visibility() {
    if (document.hidden) holdTimer();
    else schedule();
  }
  function keyboard(event) {
    if (event.key === 'Escape' && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      enterMission();
    }
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Resume' : 'Pause';
    stage.classList.toggle('story-paused', paused);
    if (paused) {
      holdTimer();
      el('storyWorld').classList.remove('quake');
      actors.forEach(actor => actor.node.classList.remove('arriving'));
    } else schedule();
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
  buildScene();
  showLine();
})();
