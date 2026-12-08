// Negative rows continue the road up to the hut steps. Each pair bounds a walkable row.
const villageWidth = 16;
const villageHeight = 10;
const hutRows = [[6, 7], [5, 8], [4, 9], [3, 10]];
const firstVillageRow = -hutRows.length;
const ranks = { Legend: 9, Epic: 7, Master: 5, Elite: 4 };
const commandInterval = 5;
const valorDuration = 5;
const valorCooldown = 5;
const soldierLevel = 45;
const orderChance = .5;
const chopCriticalChance = .2;
const specialMove = { commander: 'Cross Slash', tint: 'Dar Ma Gyi Khote', pyae: '3 Sint Thoe', guard: '2 Sint Htoe' };
const brotherTechniques = {
  shoulderBreak: { owner: 'tint', name: 'Pa Khone Tite', hint: '+15% damage. Push a soldier back 1 tile. A collision dazes both enemies for 2 turns.' },
  piercingRush: { owner: 'pyae', name: 'Hlan Soot Htoe', hint: 'Rush 1 clear tile. Hit enemies in the next 3 tiles.' }
};
const rushRanks = {
  pyae: { name:'Advanced', dazeChance:.10 },
  guard: { name:'Normal', dazeChance:0 }
};
function villageSkillName(unit, technique = unit.nextHook) {
  if (brotherTechniques[technique]) return brotherTechniques[technique].name;
  if (technique==='backKick') return 'Jumping Back Kick';
  if (unit.id === 'general') {
    const hand=technique===true ? unit.nextHook : technique;
    return hand==='right' ? 'Right Hook' : 'Left Hook';
  }
  return specialMove[unit.model];
}
function strikeCount(unit, skill) {
  if (skill !== true) return 1;
  if (unit.id === 'pyae') return 3;
  return unit.model === 'guard' || unit.model === 'commander' ? 2 : 1;
}
const directions = [[1, 0], [0, -1], [0, 1], [-1, 0]];
const squareKey = (x, y) => x + ',' + y;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function onBoard(x, y) {
  if (y < firstVillageRow || y >= villageHeight || x < 0 || x >= villageWidth) return false;
  if (y >= 0) return true;
  const [left, right] = hutRows[y - firstVillageRow];
  return x >= left && x <= right;
}
const isGate = (x, y) => y === 0 && x >= villageWidth - 3 && x < villageWidth;
const standing = unit => unit.hp > 0 && !unit.escaped;

function villageUnit(id, name, model, level, rank, weapon, x, y, facing = 1) {
  const factor = level * ranks[rank];
  return { id, name, model, level, rank, weapon, x, y, facing,
    hp: 10 * factor, mp: 10 * factor,
    get maxHp() { return 10 * this.level * ranks[this.rank]; },
    get maxMp() { return 10 * this.level * ranks[this.rank]; },
    get str() { return Math.round(5 * this.level * ranks[this.rank] * (this.valor ? 1.1 : 1)); },
    get def() { return this.defending ? Math.round(this.str * 1.3) : this.str; },
    enemy: model === 'guard' || model === 'commander',
    moved: false, acted: false, defending: false, escaped: false, valor: false, dazeTurns: 0, slipped: false,
    get dazed() { return this.slipped || this.dazeTurns > 0; } };
}
function damageAtPower(attacker, target, multiplier) {
  const strength = attacker.str;
  return Math.max(1, Math.floor(multiplier * strength * strength / (strength + target.def)));
}
function villageDamage(attacker, target, skill = false) {
  if (skill==='shoulderBreak') return damageAtPower(attacker,target,1.15);
  if (skill==='piercingRush') return damageAtPower(attacker,target,1.4);
  if (skill==='backKick') return damageAtPower(attacker,target,2);
  const power = skill && attacker.id === 'tint' ? 2 : skill && attacker.id === 'general' ? 1.5 : 1;
  return damageAtPower(attacker, target, power);
}
function inReach(unit, target, skill = false) {
  const d = distance(unit, target);
  if (skill==='backKick' || (skill && unit.model==='commander')) return d>=1 && d<=2 && (unit.x===target.x || unit.y===target.y);
  return d === 1 || (unit.weapon === 'Spear' && d === 2 && (unit.x === target.x || unit.y === target.y));
}
const moveRange = unit => unit.enemy ? 2 : 3;
const skillCost = (unit, technique = true) => Math.ceil(unit.maxMp * (technique==='backKick' ? .2 : .15));

const wellTile = {x: 9, y: 5};
// Centers of the three painted pools, ordered from the foreground toward the gate.
const lanePuddles = new Set([squareKey(5,9), squareKey(6,5), squareKey(11,2)]);
const wetTile = (x, y) => distance({x,y}, wellTile) === 1 || lanePuddles.has(squareKey(x,y));

function endTurnOnSlip(unit) {
  unit.slipped=true;
  unit.moved=unit.acted=true;
}
function finishStatusTurn(unit) {
  unit.slipped=false;
  unit.dazeTurns=Math.max(0,unit.dazeTurns-1);
  if (!unit.dazeTurns) unit.knockedDown=false;
}

class VillageBattle {
  constructor(random = Math.random) {
    this.random = random;
    this.family = [
      villageUnit('general', 'General Min Sithu', 'general', 54, 'Legend', 'Fists', 5, 1),
      villageUnit('tint', 'Nga Tint', 'tint', 42, 'Epic', 'Sword', 4, 0),
      villageUnit('pyae', 'Nga Pyae Wa', 'pyae', 34, 'Master', 'Spear', 3, 2)
    ];
    this.family[0].nextHook = 'left';
    this.commander = villageUnit('commander', 'Royal Commander', 'commander', 60, 'Legend', 'Sword', 14, 1, -1);
    const soldiers = [[12,3],[13,6],[2,7],[0,5],[0,8]].map(([x,y], i) =>
      villageUnit('guard-' + (i + 1), 'Royal Guard ' + (i + 1), 'guard', soldierLevel, 'Elite', 'Spear', x, y, i < 2 ? -1 : 1));
    this.guards = [this.commander, ...soldiers];
    this.orderReady = 1;
    this.crossSlashNext = true;
    this.ordersGiven = 0;
    this.orderDelays = 0;
    this.potions = 3;
    this.valorReady = 1;
    this.valorUntil = 0;
    this.units = [...this.family, ...this.guards];
    this.turn = 1;
    this.phase = 'family';
    this.result = '';
    this.herbs = 2;
  }
  at(x, y) { return this.units.find(u => standing(u) && u.x === x && u.y === y); }
  routes(unit, limit = 3, canEnter = () => true) {
    const start = squareKey(unit.x, unit.y);
    const paths = new Map([[start, []]]);
    const queue = [[unit.x, unit.y]];
    for (const [x, y] of queue) {
      const steps = paths.get(squareKey(x, y));
      if (steps.length === limit) continue;
      for (const [dx, dy] of directions) {
        const nx = x + dx, ny = y + dy, key = squareKey(nx, ny);
        if ((nx === wellTile.x && ny === wellTile.y) || !onBoard(nx, ny) || !canEnter(nx, ny) || paths.has(key) || this.at(nx, ny)) continue;
        paths.set(key, [...steps, { x: nx, y: ny }]);
        queue.push([nx, ny]);
      }
    }
    return paths;
  }
  canAct(unit) { return !this.result && standing(unit) && !unit.dazed && unit.enemy === (this.phase === 'guards'); }
  checkResult() {
    if (this.family.some(u => u.escaped)) this.result = 'escaped';
    else if (this.guards.every(u => u.hp <= 0)) this.result = 'defeated-guards';
    else if (!this.family.some(standing)) this.result = 'lost';
    return this.result;
  }
  move(unit, x, y) {
    if (!this.canAct(unit) || unit.moved) return null;
    let path = this.routes(unit, moveRange(unit)).get(squareKey(x, y));
    if (!path?.length) return null;
    const from = { x: unit.x, y: unit.y };
    const slipIndex = path.findIndex(step => wetTile(step.x, step.y) && this.random() < 0.10);
    const slipped = slipIndex >= 0;
    if (slipped) {
      path = path.slice(0, slipIndex + 1);
      ({x, y} = path[slipIndex]);
      endTurnOnSlip(unit);
    }
    unit.facing = x === unit.x ? unit.facing : Math.sign(x - unit.x);
    Object.assign(unit, { x, y, moved: true });
    if (!unit.enemy && isGate(x,y)) unit.escaped = true;
    this.checkResult();
    return { from, path, slipped };
  }
  strike(unit, target, skill = false) {
    if (!this.canAct(unit) || unit.acted || !standing(target) || unit.enemy === target.enemy || !inReach(unit, target, skill)) return null;
    if (skill==='piercingRush' || (skill==='shoulderBreak' && unit.id!=='tint')) return null;
    if (skill==='backKick' && unit.id!=='general') return null;
    if (skill && unit.mp < skillCost(unit,skill)) return null;
    if (skill) unit.mp -= skillCost(unit,skill);
    unit.acted = true;
    unit.facing = target.x === unit.x ? (target.y > unit.y ? 1 : -1) : Math.sign(target.x - unit.x);
    const critical = skill===true && unit.id === 'tint' && this.random() < chopCriticalChance;
    const damage = critical ? damageAtPower(unit, target, 5) : villageDamage(unit, target, skill);
    const hookHand = skill===true && unit.id === 'general' ? unit.nextHook : null;
    if (hookHand) unit.nextHook = hookHand === 'left' ? 'right' : 'left';
    const count = strikeCount(unit, skill);
    const hits = [];
    for (let i = 0; i < count && target.hp > 0; i++) {
      hits.push(damage);
      target.hp = Math.max(0, target.hp - damage);
    }
    const bash = skill==='shoulderBreak' && target.model==='guard';
    const shoulder = bash && standing(target);
    const dazed = shoulder || skill===true && unit.weapon === 'Spear' && standing(target) &&
      this.random() < (unit.enemy ? 0.25 : 0.50);
    if (dazed) target.dazeTurns = Math.max(target.dazeTurns, shoulder ? 2 : 1);
    let pushedFrom = null;
    let collidedWith = null;
    if (bash) {
      target.knockedDown=shoulder;
      const x = target.x + target.x - unit.x, y = target.y + target.y - unit.y;
      const blocker = this.at(x,y);
      if (blocker && blocker.enemy===target.enemy) {
        collidedWith = blocker;
        blocker.dazeTurns = Math.max(blocker.dazeTurns,2);
        blocker.knockedDown = blocker.model==='guard';
      } else if (shoulder && this.clearTile(x,y)) {
        pushedFrom = { x:target.x, y:target.y };
        Object.assign(target,{x,y});
      }
    }
    this.checkResult();
    return { hits, critical, dazed, hookHand, shoulder, pushedFrom, collidedWith };
  }
  clearTile(x,y) {
    return onBoard(x,y) && (x!==wellTile.x || y!==wellTile.y) && !this.at(x,y);
  }
  rushLines(unit) {
    if (!rushRanks[unit.model]) return [];
    const lines = [];
    for (const [dx,dy] of directions) {
      const landing = { x:unit.x+dx, y:unit.y+dy };
      if (!this.clearTile(landing.x,landing.y)) continue;
      const tiles = [], targets = [];
      for (let step=1; step<=3; step++) {
        const x=landing.x+dx*step, y=landing.y+dy*step;
        if (!onBoard(x,y) || (x===wellTile.x && y===wellTile.y)) break;
        tiles.push({x,y});
        const occupant=this.at(x,y);
        if (occupant && occupant.enemy!==unit.enemy) targets.push(occupant);
      }
      if (tiles.length) lines.push({landing,tiles,targets});
    }
    return lines;
  }
  rushLineAt(unit,x,y) {
    return this.rushLines(unit).find(line => line.targets.length &&
      [line.landing,...line.tiles].some(tile => tile.x===x && tile.y===y));
  }
  rush(unit,x,y) {
    const cost=skillCost(unit,'piercingRush');
    if (!this.canAct(unit) || unit.acted || unit.mp<cost) return null;
    const line=this.rushLineAt(unit,x,y);
    if (!line) return null;
    const from={x:unit.x,y:unit.y}, {landing,tiles,targets}=line;
    unit.facing=Math.sign(landing.x-from.x || landing.y-from.y);
    Object.assign(unit,landing);
    unit.acted=true;
    unit.mp-=cost;
    const slipped=wetTile(unit.x,unit.y) && this.random()<.10;
    const hits=[];
    if (slipped) {
      endTurnOnSlip(unit);
    } else {
      for (const target of targets) {
        const damage=villageDamage(unit,target,'piercingRush');
        target.hp=Math.max(0,target.hp-damage);
        const chance=rushRanks[unit.model].dazeChance;
        const dazed=chance>0 && standing(target) && this.random()<chance;
        if (dazed) target.dazeTurns=Math.max(target.dazeTurns,1);
        hits.push({target,damage,dazed});
      }
    }
    if (!unit.enemy && isGate(unit.x,unit.y)) unit.escaped=true;
    this.checkResult();
    return {from,landing,tiles,hits,slipped};
  }
  defend(unit) {
    if (!this.canAct(unit) || unit.acted) return false;
    unit.acted = true;
    unit.defending = true;
    return true;
  }
  castValor(unit) {
    if (unit.id !== 'general' || !this.canAct(unit) || unit.acted || this.turn < this.valorReady) return false;
    const mana = skillCost(unit);
    if (unit.mp < mana) return false;
    unit.mp -= mana;
    unit.acted = true;
    this.valorUntil = this.turn + valorDuration;
    this.valorReady = this.turn + valorCooldown;
    this.family.filter(standing).forEach(ally => { ally.valor = true; });
    return true;
  }
  commanderAction() {
    const unit = this.commander;
    if (!this.canAct(unit) || unit.acted) return null;
    const soldiers = this.guards.filter(ally => ally !== unit && standing(ally) && ally.level < unit.level);
    const mana = skillCost(unit);
    const canOrder = soldiers.length > 0 && this.turn >= this.orderReady && unit.mp >= mana;
    if (canOrder && ((!this.ordersGiven && this.turn >= 3) || this.orderDelays >= 2 || this.random() < orderChance)) {
      unit.acted = true;
      unit.mp -= mana;
      this.orderReady = this.turn + commandInterval;
      this.ordersGiven++;
      this.orderDelays = 0;
      soldiers.forEach(ally => {
        const hpFraction = ally.hp / ally.maxHp, mpFraction = ally.mp / ally.maxMp;
        ally.level = Math.min(ally.level + 10, unit.level);
        ally.hp = Math.max(1, Math.round(ally.maxHp * hpFraction));
        ally.mp = Math.round(ally.maxMp * mpFraction);
      });
      return { kind: 'order', targets: soldiers };
    }
    if (canOrder) this.orderDelays++;
    if (this.targets(unit).length || !this.potions) return null;
    const injured = this.guards.filter(ally => standing(ally) && ally.hp < ally.maxHp);
    injured.sort((a,b) => a.hp / a.maxHp - b.hp / b.maxHp);
    const target = injured[0];
    if (!target) return null;
    const amount = Math.min(100, target.maxHp - target.hp);
    target.hp += amount;
    unit.acted = true;
    this.potions--;
    return { kind: 'potion', targets: [target], amount };
  }
  heal(unit) {
    if (!this.canAct(unit) || unit.enemy || unit.acted || !this.herbs || unit.hp === unit.maxHp) return 0;
    const amount = Math.min(unit.maxHp - unit.hp, Math.ceil(unit.maxHp * .35));
    unit.hp += amount;
    unit.acted = true;
    this.herbs--;
    return amount;
  }
  crossSlashReady(unit) {
    return unit===this.commander && this.crossSlashNext && unit.mp>=skillCost(unit);
  }
  targets(unit, technique = this.crossSlashReady(unit)) {
    if (technique==='piercingRush') return this.rushLines(unit).flatMap(line=>line.targets);
    return (unit.enemy ? this.family : this.guards).filter(target => standing(target) && inReach(unit, target, technique));
  }
  guardRush(guard) {
    if (guard.model!=='guard' || !this.canAct(guard) || guard.acted || guard.mp<skillCost(guard,'piercingRush')) return null;
    const gatePatrol=this.guards.indexOf(guard)<3;
    const lines=this.rushLines(guard).filter(line=>line.targets.length && (!gatePatrol || line.landing.x>=11));
    lines.sort((a,b)=>b.targets.length-a.targets.length);
    const best=lines[0];
    // Keep close-range thrusts for a lone target. Rush a formation or a distant enemy.
    return best && (best.targets.length>1 || !this.targets(guard).length) ? best : null;
  }
  guardDestination(guard) {
    if (this.targets(guard).length) return null;
    // Search for a reachable square from which a guard can threaten a remaining relative.
    const gateDetachment = guard !== this.commander && this.guards.indexOf(guard) < 3;
    const patrolArea = x => !gateDetachment || x >= 11;
    for (const path of this.routes(guard, villageWidth * villageHeight, patrolArea).values()) {
      if (!path.length) continue;
      const end = path[path.length - 1];
      const probe = { ...guard, ...end };
      if (this.family.some(target => standing(target) && inReach(probe, target, this.crossSlashReady(guard)))) return path[Math.min(path.length, moveRange(guard)) - 1];
    }
    return null;
  }
  startGuards() {
    if (this.result || this.phase !== 'family') return false;
    this.family.forEach(finishStatusTurn);
    this.phase = 'guards';
    this.guards.forEach(u => { u.moved = false; u.acted = false; u.defending = false; });
    return true;
  }
  nextRound() {
    if (this.result || this.phase !== 'guards') return;
    this.turn++;
    this.guards.forEach(finishStatusTurn);
    if (this.turn >= this.valorUntil) this.family.forEach(ally => { ally.valor = false; });
    this.phase = 'family';
    this.family.forEach(u => { u.moved = false; u.acted = false; u.defending = false; });
  }
}
