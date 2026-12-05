(() => {
  const width = 14;
  const height = 8;
  const obstacles = new Set(['4,0', '4,1', '4,6', '7,1', '7,6', '9,0', '9,7', '10,6']);
  const skills = {
    attack: { name: 'Attack', range: unit => unit.id === 'nyo' ? 8 : 1, power: () => 1 },
    chop: { name: 'Dhar Khote · Big Chop', range: () => 1, power: () => 2 },
    poke: { name: 'Dhar Htoe · Light Poke', range: () => 1, power: () => 1.25 },
    stab: { name: 'Stab', range: () => 1, power: (unit, target) => {
      const approach = (unit.x - target.x) * target.heading[0] + (unit.y - target.y) * target.heading[1];
      return approach < 0 ? 2 : approach === 0 ? 1.5 : 1;
    } },
    power: { name: 'Power Shot', range: () => 10, power: (unit, target) => distance(unit, target) <= 5 ? 2 : 1.5 },
  };
  const get = id => document.getElementById(id);
  const field = get('battlefield');
  const tiles = [];
  let units, selected, action, turn, intro, result, status;

  function makeUnit(id, name, level, rank, weapon, x, y, art, techniques = [], enemy = false) {
    return Object.assign(villageUnit(id, name, id, level, rank, weapon, x, y), {
      art, techniques, enemy, heading: [enemy ? -1 : 1, 0],
    });
  }

  function setup() {
    units = [
      makeUnit('kan', 'Nga Kan', 24, 'Epic', 'Sword', 2, 2, 'mg-kan', ['chop', 'poke']),
      makeUnit('kyan', 'Nga Kyan', 21, 'Epic', 'Sword', 2, 4, 'mg-kyan', ['chop', 'poke']),
      makeUnit('htoo', 'Nga Htoo', 24, 'Epic', 'Short sword', 1, 1, 'nga-htoo', ['stab']),
      makeUnit('nyo', 'Nga Nyo', 23, 'Epic', 'Bow', 0, 4, 'nga-nyo', ['power']),
      makeUnit('than', 'Nga Than', 24, 'Epic', 'Unarmed', 3, 3, 'nga-than'),
      makeUnit('poe', 'Mae Poe', 24, 'Master', 'Normal attack', 1, 5, 'mae-pan'),
      makeUnit('bro', 'Brother Bear', 28, 'Legend', 'Paws', 10, 3, '🐻', [], true),
      makeUnit('ms', 'Ms Bear', 23, 'Epic', 'Paws', 11, 4, '🐻', [], true),
      ...[[9, 1], [12, 2], [9, 5], [11, 6]].map(([x, y], index) =>
        makeUnit('sambar' + index, 'Brother Sambar ' + (index + 1), 21, 'Master', 'Antlers', x, y, '🦌', [], true)),
    ];
    selected = units.find(unit => unit.id === 'than');
    action = 'move';
    turn = 1;
    intro = true;
    result = '';
    status = 'Brother Bear rises and points at Nga Than. “You! Remember me?” Nga Than recoils.';
    render();
  }

  const at = (x, y) => units.find(unit => standing(unit) && unit.x === x && unit.y === y);
  const active = enemy => units.filter(unit => unit.enemy === enemy && standing(unit));
  const cost = (unit, key) => key === 'attack' ? 0 : skillCost(unit);
  const damage = (unit, target, key) => damageAtPower(unit, target, skills[key].power(unit, target));
  const canAttack = (unit, target, key) => unit && target && unit.enemy !== target.enemy &&
    !unit.acted && unit.mp >= cost(unit, key) && distance(unit, target) <= skills[key].range(unit);

  function steps(unit, limit) {
    const reachable = new Map();
    const queue = [{ x: unit.x, y: unit.y, length: 0 }];
    for (const current of queue) {
      if (current.length >= limit) continue;
      for (const [dx, dy] of directions) {
        const x = current.x + dx;
        const y = current.y + dy;
        const key = squareKey(x, y);
        if (x < 0 || x >= width || y < 0 || y >= height || obstacles.has(key) || at(x, y) || reachable.has(key)) continue;
        const step = { x, y, length: current.length + 1, heading: [dx, dy] };
        reachable.set(key, step);
        queue.push(step);
      }
    }
    return reachable;
  }

  function strike(unit, target, key) {
    const amount = damage(unit, target, key);
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    unit.heading = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    unit.mp -= cost(unit, key);
    unit.acted = true;
    target.hp = Math.max(0, target.hp - amount);
    if (!active(target.enemy).length) result = target.enemy ? 'Victory! The animals retreat.' : 'Defeat. The forest belongs to Brother Bear.';
    return unit.name + ' hits ' + target.name + ' for ' + amount + (target.hp ? '.' : ' and defeats them.');
  }

  function move(unit, step) {
    unit.x = step.x;
    unit.y = step.y;
    unit.heading = step.heading;
    unit.moved = true;
  }

  function select(unit) {
    selected = unit;
    action = unit.moved ? 'attack' : 'move';
    status = unit.name + ' selected.';
    render();
  }

  function clickTile(x, y) {
    if (intro || result) return;
    const unit = at(x, y);
    if (unit && !unit.enemy) return select(unit);
    if (action !== 'move' && canAttack(selected, unit, action)) {
      status = strike(selected, unit, action);
    } else if (action === 'move' && !selected.moved) {
      const step = steps(selected, 3).get(squareKey(x, y));
      if (!step) return;
      move(selected, step);
      action = 'attack';
      status = selected.name + ' moved. Choose an attack or select another ally.';
    } else return;
    render();
  }

  function enemyTurn() {
    const notes = [];
    for (const enemy of active(true)) {
      if (result) break;
      enemy.acted = false;
      const allies = active(false);
      const nearest = tile => allies.reduce((best, ally) => Math.min(best, distance(tile, ally)), Infinity);
      if (nearest(enemy) > 1) {
        const step = [...steps(enemy, enemy.id === 'bro' ? 3 : 2).values()].sort((a, b) => nearest(a) - nearest(b))[0];
        if (step && nearest(step) < nearest(enemy)) move(enemy, step);
      }
      const target = allies.find(ally => canAttack(enemy, ally, 'attack'));
      if (target) notes.push(strike(enemy, target, 'attack'));
    }
    turn++;
    for (const ally of active(false)) {
      ally.defending = false;
      ally.acted = false;
      ally.moved = false;
    }
    if (!standing(selected)) selected = active(false)[0];
    action = 'move';
    status = notes.join(' ') || 'The animals close in.';
    render();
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

  function paintTile(tile, unit) {
    tile.replaceChildren();
    if (!unit) return;
    if (unit.enemy) {
      const figure = document.createElement('span');
      figure.className = 'animal' + (intro && unit.id === 'bro' ? ' challenge' : '');
      figure.textContent = unit.art;
      if (unit.id === 'bro' || unit.id === 'ms') {
        const body = document.createElement('span');
        body.className = 'bear-body';
        figure.append(body);
      }
      tile.append(figure);
      if (unit.id === 'bro') {
        const heart = document.createElement('span');
        heart.className = 'heart';
        heart.textContent = '♥';
        figure.append(heart);
        if (intro) {
          const gesture = document.createElement('span');
          gesture.className = 'gesture';
          gesture.textContent = '👈';
          tile.append(gesture);
        }
      }
      if (!intro) {
        const heading = document.createElement('span');
        heading.className = 'heading';
        const [dx, dy] = unit.heading;
        heading.textContent = dx < 0 ? '←' : dx > 0 ? '→' : dy < 0 ? '↑' : '↓';
        tile.append(heading);
      }
    } else {
      const portrait = document.createElement('img');
      portrait.src = 'assets/fullbody/' + unit.art + '.webp';
      portrait.alt = '';
      tile.append(portrait);
      if (intro) {
        const reaction = document.createElement('span');
        reaction.className = 'reaction';
        reaction.textContent = unit.id === 'than' ? '😨' : '!';
        tile.append(reaction);
      }
    }
    const hp = document.createElement('meter');
    hp.max = unit.maxHp;
    hp.value = unit.hp;
    hp.setAttribute('aria-label', unit.name + ' health');
    tile.append(hp);
  }

  function render() {
    const playable = !intro && !result;
    const available = playable && action === 'move' && !selected.moved ? steps(selected, 3) : new Map();
    for (const { tile, x, y } of tiles) {
      const unit = at(x, y);
      const rock = obstacles.has(squareKey(x, y));
      const target = playable && action !== 'move' && canAttack(selected, unit, action);
      const movable = available.has(squareKey(x, y));
      tile.classList.toggle('move', movable);
      tile.classList.toggle('target', target);
      tile.classList.toggle('rock', rock);
      tile.classList.toggle('selected', Boolean(unit && unit === selected));
      tile.classList.toggle('boss', unit?.id === 'bro');
      tile.title = unit ? unit.name + ' · ' + unit.hp + ' HP' + (target ? ' · ' + damage(selected, unit, action) + ' forecast damage' : '') : rock ? 'Blocked terrain' : 'Square ' + (x + 1) + ', ' + (y + 1);
      tile.setAttribute('aria-label', tile.title);
      tile.tabIndex = target || movable || (playable && unit && !unit.enemy) ? 0 : -1;
      paintTile(tile, unit);
    }
    get('battle-status').textContent = result || (intro ? status : 'Round ' + turn + ' · ' + status);
    get('start').hidden = !intro;
    get('end-turn').hidden = !playable;
    get('restart').hidden = !result;
    get('roster').replaceChildren(...active(false).map(unit =>
      button(unit.name + (unit.acted ? ' ✓' : ''), () => select(unit), !playable, unit === selected)));
    get('unit-stats').textContent = selected ? selected.name + ' · ' + selected.rank + ' Lv. ' + selected.level +
      ' · HP ' + selected.hp + '/' + selected.maxHp + ' · MP ' + selected.mp + '/' + selected.maxMp +
      ' · ATK ' + selected.str + ' · DEF ' + selected.def : '';
    const actions = get('actions');
    actions.replaceChildren();
    if (!playable) return;
    actions.append(button('Move', () => { action = 'move'; render(); }, selected.moved, action === 'move'));
    for (const key of ['attack', ...selected.techniques]) {
      const label = skills[key].name + ' · ' + skills[key].range(selected) + ' tile range' + (cost(selected, key) ? ' · ' + cost(selected, key) + ' MP' : '');
      actions.append(button(label, () => { action = key; render(); }, selected.acted || selected.mp < cost(selected, key), action === key));
    }
    actions.append(button('Defend', () => {
      selected.defending = selected.acted = true;
      status = selected.name + ' takes a defensive stance.';
      render();
    }, selected.acted));
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = button('', () => clickTile(x, y));
      tile.className = 'tile';
      field.append(tile);
      tiles.push({ tile, x, y });
    }
  }
  get('start').addEventListener('click', () => {
    intro = false;
    status = 'Select an ally and choose a highlighted square.';
    render();
    get('roster').firstElementChild.focus();
  });
  get('end-turn').addEventListener('click', enemyTurn);
  get('restart').addEventListener('click', setup);
  setup();
})();
