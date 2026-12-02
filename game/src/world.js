// The game's rules and state, with no drawing and no browser in it: the moth,
// the fireflies and their chain, the lanterns, the wasps, the wisps, the gusts
// and the three bosses. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns.
import {
  BANK_BASE, BASE_JOIN_RADIUS, BASE_MAX_CHAIN, BIG_HAUL_AT, BIG_HAUL_BONUS,
  BLINK, COLOUR_NAMES, DRIFT_MUL, FIELD, FLY, GRAZE_POINTS, GRAZE_RADIUS, LANTERN_NEED, LIVES,
  MAX_LIVES, MOTH, NIGHT_BONUS, WASP, WISP,
} from './config.js';
import { LANTERN_SPOTS, NIGHTS, UPGRADES } from './levels.js';

export const EVENT_JOIN = 1;
export const EVENT_BANK = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_GRAZE = 16;
export const EVENT_CUT = 32;
export const EVENT_LIT = 64;
export const EVENT_NIGHT = 128;
export const EVENT_BOSS_HIT = 256;
export const EVENT_WIN = 512;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * Bioluminescent flocking steering: an unchained firefly wanders on its own
 * phase and drifts at its kind's pace (ember slow, dew fast, moon even),
 * with a slow breathing sway across the field. Pure steering — no drawing,
 * no scoring, no allocation.
 */
export function bioluminescentFlockingSteering(f, dt, nightTime) {
  f.phase += dt * FLY.wander;
  const drift = FLY.drift * (f.driftMul ?? 1);
  f.x += Math.cos(f.phase) * drift * dt + Math.sin(nightTime * 0.7 + f.phase) * 8 * dt;
  f.y += Math.sin(f.phase * 1.3) * drift * 0.7 * dt;
  f.x = Math.min(FIELD.width - 20, Math.max(20, f.x));
  f.y = Math.min(FIELD.height - 90, Math.max(80, f.y));
}

export function createWorld(random) {
  const moth = { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, invulnerable: 0, trail: [] };
  const flies = [];
  for (let i = 0; i < FLY.pool; i += 1) {
    flies.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, colour: 0, phase: 0, chained: false });
  }
  const wasps = [];
  for (let i = 0; i < WASP.pool; i += 1) {
    wasps.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, state: 'chase', timer: 0, grazed: false });
  }
  const wisps = [];
  for (let i = 0; i < WISP.pool; i += 1) {
    wisps.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  }
  const lanterns = [
    { colour: 0, x: 0, y: 0, banked: 0, lit: false },
    { colour: 1, x: 0, y: 0, banked: 0, lit: false },
    { colour: 2, x: 0, y: 0, banked: 0, lit: false },
  ];
  const boss = { kind: null, name: '', hp: 0, max: 0, x: 0, y: 0, vx: 0, timer: 0, lit: false, strikeX: 0, striking: false };
  const state = {
    moth, flies, wasps, wisps, lanterns, boss,
    chain: [], score: 0, lives: LIVES, night: 1, nightTime: 0,
    longestChain: 0, grazes: 0, banks: 0, nightsCleared: 0,
    litCount: 0, bossHits: 0, wind: 0, windTimer: 4, windWarn: 0,
    flyTimer: 0, waspTimer: 2, wispTimer: 6,
    upgrades: [], joinMul: 1, speedMul: 1, bankMul: 1, chainBonus: 0, shield: 0,
    over: false, won: false, nightDone: false, banner: 0, bannerText: '',
  };

  function nightDef(n) {
    return NIGHTS[n - 1];
  }

  function reset() {
    moth.x = FIELD.width / 2;
    moth.y = FIELD.height - 140;
    moth.vx = 0;
    moth.vy = 0;
    moth.invulnerable = 0;
    moth.trail.length = 0;
    for (const f of flies) { f.active = false; f.chained = false; }
    for (const w of wasps) { w.active = false; w.state = 'chase'; w.grazed = false; }
    for (const w of wisps) w.active = false;
    state.chain.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.night = 1;
    state.longestChain = 0;
    state.grazes = 0;
    state.banks = 0;
    state.nightsCleared = 0;
    state.upgrades.length = 0;
    state.joinMul = 1;
    state.speedMul = 1;
    state.bankMul = 1;
    state.chainBonus = 0;
    state.shield = 0;
    state.over = false;
    state.won = false;
    state.nightDone = false;
    startNight(1);
  }

  function startNight(n) {
    const def = nightDef(n);
    state.night = n;
    state.nightTime = 0;
    state.nightDone = false;
    state.litCount = 0;
    state.bossHits = 0;
    state.chain.length = 0;
    for (const f of flies) { f.active = false; f.chained = false; }
    for (const w of wasps) { w.active = false; w.state = 'chase'; w.grazed = false; }
    for (const w of wisps) w.active = false;
    for (let i = 0; i < 3; i += 1) {
      lanterns[i].colour = COLOUR_NAMES.indexOf(def.lanterns[i] ?? def.lanterns[def.lanterns.length - 1]);
      lanterns[i].x = LANTERN_SPOTS[i].x;
      lanterns[i].y = LANTERN_SPOTS[i].y;
      lanterns[i].banked = 0;
      lanterns[i].lit = false;
    }
    boss.kind = def.boss;
    boss.hp = def.boss ? 3 : 0;
    boss.max = 3;
    boss.name = def.boss === 'heron' ? 'GLOOM HERON' : def.boss === 'hollow' ? 'THE HOLLOW MOTH' : def.boss === 'storm' ? 'STORM LANTERN' : '';
    boss.x = FIELD.width / 2;
    boss.y = def.boss === 'storm' ? 150 : 110;
    boss.vx = 120;
    boss.timer = 2;
    boss.lit = false;
    boss.striking = false;
    state.flyTimer = 0;
    state.waspTimer = 3;
    state.wispTimer = 7;
    state.wind = 0;
    state.windTimer = 5;
    state.windWarn = 0;
    state.banner = 2.6;
    state.bannerText = `NIGHT ${def.n} — ${def.name.toUpperCase()} · ${def.goalText.toUpperCase()}`;
    moth.x = FIELD.width / 2;
    moth.y = FIELD.height - 140;
    moth.vx = 0;
    moth.vy = 0;
  }

  function freeFly() {
    for (const f of flies) if (!f.active) return f;
    return null;
  }

  function spawnFly() {
    const f = freeFly();
    if (f === null) return;
    f.active = true;
    f.chained = false;
    f.x = 60 + random() * (FIELD.width - 120);
    f.y = 80 + random() * (FIELD.height - 260);
    f.vx = 0;
    f.vy = 0;
    f.colour = Math.floor(random() * 3);
    f.phase = random() * TAU;
    // Each kind keeps its own blink rhythm and drift pace from birth.
    f.blink = BLINK[COLOUR_NAMES[f.colour]];
    f.driftMul = DRIFT_MUL[COLOUR_NAMES[f.colour]];
  }

  function freeWasp() {
    for (const w of wasps) if (!w.active) return w;
    return null;
  }

  function spawnWasp() {
    const w = freeWasp();
    if (w === null) return;
    w.active = true;
    w.state = 'chase';
    w.timer = 0;
    w.grazed = false;
    const edge = Math.floor(random() * 4);
    if (edge === 0) { w.x = random() * FIELD.width; w.y = -20; }
    else if (edge === 1) { w.x = random() * FIELD.width; w.y = FIELD.height + 20; }
    else if (edge === 2) { w.x = -20; w.y = random() * FIELD.height; }
    else { w.x = FIELD.width + 20; w.y = random() * FIELD.height; }
    w.vx = 0;
    w.vy = 0;
  }

  function freeWisp() {
    for (const w of wisps) if (!w.active) return w;
    return null;
  }

  function spawnWisp() {
    const w = freeWisp();
    if (w === null) return;
    w.active = true;
    const left = random() < 0.5;
    w.x = left ? -20 : FIELD.width + 20;
    w.y = 120 + random() * (FIELD.height - 300);
    w.vx = (left ? 1 : -1) * WISP.speed;
    w.vy = 0;
  }

  function maxChain() {
    return BASE_MAX_CHAIN + state.chainBonus;
  }

  function joinRadius() {
    return BASE_JOIN_RADIUS * state.joinMul;
  }

  function breakChain() {
    for (const f of state.chain) { f.chained = false; f.active = false; }
    state.chain.length = 0;
  }

  /** Bank every chained firefly of `colour` into its lantern. Returns the count banked. */
  function bankChainAtLantern(colour) {
    let count = 0;
    const kept = [];
    for (const f of state.chain) {
      if (f.colour === colour) {
        count += 1;
        f.chained = false;
        f.active = false;
      } else kept.push(f);
    }
    if (count === 0) return 0;
    state.chain.length = 0;
    for (const f of kept) state.chain.push(f);
    const lantern = lanterns.find((l) => l.colour === colour);
    let events = EVENT_BANK;
    state.banks += 1;
    let gained = Math.round(count * count * BANK_BASE * state.bankMul);
    if (count >= BIG_HAUL_AT) gained += BIG_HAUL_BONUS;
    state.score += gained;
    if (lantern) {
      lantern.banked += count;
      if (!lantern.lit && lantern.banked >= LANTERN_NEED) {
        lantern.lit = true;
        state.litCount += 1;
        events |= EVENT_LIT;
      }
    }
    return { count, gained, events };
  }

  function damageMoth(events) {
    if (moth.invulnerable > 0 || state.over) return events;
    if (state.shield > 0) {
      state.shield -= 1;
      moth.invulnerable = MOTH.invulnerable;
      breakChain();
      return events | EVENT_HIT;
    }
    state.lives -= 1;
    moth.invulnerable = MOTH.invulnerable;
    breakChain();
    events |= EVENT_HIT;
    if (state.lives <= 0) {
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  function damageBoss(events) {
    if (!boss.kind || boss.hp <= 0) return events;
    boss.hp -= 1;
    state.bossHits += 1;
    events |= EVENT_BOSS_HIT;
    if (boss.hp <= 0) {
      state.score += NIGHT_BONUS * state.night;
      events |= EVENT_NIGHT;
      state.nightDone = true;
      state.nightsCleared += 1;
      if (state.night === 12) {
        state.won = true;
        events |= EVENT_WIN;
      }
    }
    return events;
  }

  function goalMet() {
    const def = nightDef(state.night);
    if (def.goal === 'lanterns') {
      const need = def.lanterns.length;
      let lit = 0;
      for (const l of lanterns) if (l.lit) lit += 1;
      return lit >= need;
    }
    if (def.goal === 'chain') return state.longestChain >= (def.chainTarget ?? 8) && state.banks > 0;
    if (def.goal === 'graze') return state.grazes >= (def.grazeTarget ?? 5);
    return false;
  }

  function chooseUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id && !state.upgrades.includes(u.id));
    if (!def) return false;
    state.upgrades.push(id);
    const a = def.apply;
    if (a.joinMul) state.joinMul *= a.joinMul;
    if (a.speedMul) state.speedMul *= a.speedMul;
    if (a.shield) state.shield += a.shield;
    if (a.chainBonus) state.chainBonus += a.chainBonus;
    if (a.bankMul) state.bankMul *= a.bankMul;
    if (a.life) state.lives = Math.min(MAX_LIVES, state.lives + a.life);
    return true;
  }

  function unpickedUpgrades() {
    return UPGRADES.filter((u) => !state.upgrades.includes(u.id));
  }

  function pickUpgrades() {
    const pool = unpickedUpgrades();
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const i = Math.floor(random() * pool.length);
      picks.push(pool.splice(i, 1)[0]);
    }
    return picks;
  }

  /**
   * One fixed step. `steer` is {x, y} in [-1, 1] (keyboard) or null when the
   * pointer steers; `pointer` is the pointer target {x, y} or null. With
   * `harmless` set (the title screen's backdrop) nothing scores and nothing
   * can hurt the moth.
   */
  function step(dt, steer, pointer, harmless) {
    let events = 0;
    state.nightTime += dt;
    if (state.banner > 0) state.banner = Math.max(0, state.banner - dt);
    const def = nightDef(state.night);

    // --- moth movement: accelerate toward the pointer, or along the keys ---
    let tx = 0;
    let ty = 0;
    if (pointer) {
      const dx = pointer.x - moth.x;
      const dy = pointer.y - moth.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) { tx = dx / d; ty = dy / d; }
    } else if (steer) {
      tx = steer.x;
      ty = steer.y;
    }
    const speed = MOTH.speed * state.speedMul;
    moth.vx += tx * MOTH.accel * dt;
    moth.vy += ty * MOTH.accel * dt;
    const sp = Math.hypot(moth.vx, moth.vy);
    if (sp > speed) { moth.vx = (moth.vx / sp) * speed; moth.vy = (moth.vy / sp) * speed; }
    if (!tx && !ty) { moth.vx *= 0.86; moth.vy *= 0.86; }
    moth.x = Math.min(FIELD.width - MOTH.radius, Math.max(MOTH.radius, moth.x + (moth.vx + state.wind) * dt));
    moth.y = Math.min(FIELD.height - MOTH.radius, Math.max(70, moth.y + moth.vy * dt));
    if (moth.invulnerable > 0) moth.invulnerable = Math.max(0, moth.invulnerable - dt);

    // Trail the moth keeps for the chain ribbon.
    moth.trail.unshift({ x: moth.x, y: moth.y });
    if (moth.trail.length > 90) moth.trail.length = 90;

    // --- wind gusts: warned, then blowing ---
    if (def.wind > 0) {
      state.windTimer -= dt;
      if (state.windTimer <= 0) {
        if (state.windWarn > 0) {
          state.windWarn = 0;
          state.wind = (random() < 0.5 ? -1 : 1) * (50 + def.wind * 30);
          state.windTimer = 1.6;
        } else if (state.wind !== 0) {
          state.wind = 0;
          state.windTimer = 4 + random() * 3;
        } else {
          state.windWarn = 1.2;
          state.windTimer = 1.2;
        }
      }
      if (state.windWarn > 0) state.windWarn = Math.max(0, state.windWarn - dt);
    }

    // --- fireflies drift, then join the chain inside the light ---
    let activeFlies = 0;
    for (const f of flies) {
      if (!f.active) continue;
      activeFlies += 1;
      if (!f.chained) bioluminescentFlockingSteering(f, dt, state.nightTime);
    }
    if (!harmless && state.chain.length < maxChain()) {
      for (const f of flies) {
        if (!f.active || f.chained) continue;
        if (dist2(f.x, f.y, moth.x, moth.y) < joinRadius() * joinRadius()) {
          f.chained = true;
          state.chain.push(f);
          state.longestChain = Math.max(state.longestChain, state.chain.length);
          events |= EVENT_JOIN;
          if (state.chain.length >= maxChain()) break;
        }
      }
    }
    // Chained fireflies ride the moth's trail, spaced along it.
    for (let i = 0; i < state.chain.length; i += 1) {
      const f = state.chain[i];
      const slot = Math.min(moth.trail.length - 1, 2 + i * 3);
      const p = moth.trail[slot] ?? { x: moth.x, y: moth.y };
      f.x = p.x;
      f.y = p.y;
    }

    // --- spawns ---
    state.flyTimer -= dt;
    if (state.flyTimer <= 0 && activeFlies < def.flies) {
      spawnFly();
      state.flyTimer = FLY.spawnInterval;
    }
    state.waspTimer -= dt;
    if (state.waspTimer <= 0) {
      let want = def.wasps + (boss.kind === 'storm' ? 2 : 0);
      let active = 0;
      for (const w of wasps) if (w.active) active += 1;
      if (active < want) spawnWasp();
      state.waspTimer = 1.6;
    }
    state.wispTimer -= dt;
    if (state.wispTimer <= 0 && def.wisps > 0) {
      let active = 0;
      for (const w of wisps) if (w.active) active += 1;
      if (active < def.wisps + (boss.kind === 'hollow' ? 1 : 0)) spawnWisp();
      state.wispTimer = 5;
    }

    // --- wasps: chase, wind up, lunge; graze pays, touch hurts ---
    for (const w of wasps) {
      if (!w.active) continue;
      const dx = moth.x - w.x;
      const dy = moth.y - w.y;
      const d = Math.hypot(dx, dy) || 1;
      if (w.state === 'chase') {
        w.vx = (dx / d) * WASP.cruise;
        w.vy = (dy / d) * WASP.cruise;
        if (d < WASP.trigger) { w.state = 'windup'; w.timer = WASP.windUp; }
      } else if (w.state === 'windup') {
        w.vx = 0;
        w.vy = 0;
        w.timer -= dt;
        if (w.timer <= 0) { w.state = 'lunge'; w.timer = 0.55; w.vx = (dx / d) * WASP.lunge; w.vy = (dy / d) * WASP.lunge; }
      } else {
        w.timer -= dt;
        if (w.timer <= 0) { w.state = 'chase'; w.grazed = false; }
      }
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      if (w.x < -60 || w.x > FIELD.width + 60 || w.y < -60 || w.y > FIELD.height + 60) { w.active = false; continue; }
      if (harmless) continue;
      const dd = Math.hypot(moth.x - w.x, moth.y - w.y);
      if (dd < GRAZE_RADIUS + WASP.radius && !w.grazed && w.state !== 'chase') {
        w.grazed = true;
        state.grazes += 1;
        state.score += GRAZE_POINTS * Math.max(1, state.chain.length);
        events |= EVENT_GRAZE;
      }
      if (dd < MOTH.radius + WASP.radius - 2) {
        w.active = false;
        events = damageMoth(events);
        if (state.over) return events;
      }
    }

    // --- wisps drift across and sever the chain where they cross it ---
    for (const w of wisps) {
      if (!w.active) continue;
      w.x += w.vx * dt;
      if (w.x < -40 || w.x > FIELD.width + 40) { w.active = false; continue; }
      if (harmless || state.chain.length === 0) continue;
      for (let i = 0; i < state.chain.length; i += 1) {
        const f = state.chain[i];
        if (dist2(f.x, f.y, w.x, w.y) < (WISP.radius + 6) * (WISP.radius + 6)) {
          for (let j = i; j < state.chain.length; j += 1) { state.chain[j].chained = false; state.chain[j].active = false; }
          state.chain.length = i;
          events |= EVENT_CUT;
          break;
        }
      }
    }

    // --- lanterns: bank the matching colour when the moth flies close ---
    if (!harmless) {
      for (const l of lanterns) {
        if (dist2(moth.x, moth.y, l.x, l.y) < 78 * 78) {
          const banked = bankChainAtLantern(l.colour);
          if (banked) {
            events |= banked.events;
            if (boss.kind === 'storm' && banked.count >= 6) {
              // A big haul into the storm lantern wounds it.
              if (boss.hp > 0) events = damageBoss(events);
            } else if (boss.kind === 'heron' && banked.count >= 4) {
              events = damageBoss(events);
            } else if (boss.kind === 'hollow' && boss.lit && banked.count >= 1) {
              events = damageBoss(events);
            }
            if (state.over) return events;
          }
        }
      }
    }

    // --- bosses (returns any hit the boss landed this step) ---
    if (boss.kind) events = stepBoss(dt, harmless, events);

    // --- night goal ---
    if (!harmless && !state.nightDone && !state.over && boss.kind === null && goalMet()) {
      state.nightDone = true;
      state.score += NIGHT_BONUS * state.night;
      state.nightsCleared += 1;
      events |= EVENT_NIGHT;
    }
    return events;
  }

  /** Boss movement and attacks. Returns the events the boss caused (a hit on the moth). */
  function stepBoss(dt, harmless, events) {
    boss.timer -= dt;
    if (boss.kind === 'heron') {
      // Sweeps side to side; every few seconds it telegraphs a strike line, then dives.
      boss.x += boss.vx * dt;
      if (boss.x < 120 || boss.x > FIELD.width - 120) boss.vx *= -1;
      boss.y = 110 + Math.sin(state.nightTime * 0.9) * 30;
      if (!boss.striking && boss.timer <= 0) {
        boss.striking = true;
        boss.strikeX = moth.x;
        boss.timer = 0.7;
      } else if (boss.striking && boss.timer <= 0) {
        boss.striking = false;
        boss.timer = 3.2 + random() * 1.5;
        // The dive lands on the telegraphed line: caught under it, the moth is hit.
        if (!harmless && Math.abs(moth.x - boss.strikeX) < 46) events = damageMoth(events);
      }
    } else if (boss.kind === 'hollow') {
      // Mirrors the moth across the field's centre and glows in windows.
      boss.x += ((FIELD.width - moth.x) - boss.x) * 0.9 * dt;
      boss.y += ((FIELD.height - 160 - moth.y * 0.4) - boss.y) * 0.9 * dt;
      if (boss.timer <= 0) {
        boss.lit = !boss.lit;
        boss.timer = boss.lit ? 3 : 2.4;
      }
    } else if (boss.kind === 'storm') {
      boss.x = FIELD.width / 2 + Math.sin(state.nightTime * 0.5) * 60;
      boss.y = 150;
      if (boss.timer <= 0) {
        boss.timer = 2.2;
        spawnWisp();
      }
    }
    return events;
  }

  reset();
  return {
    state, reset, step, startNight, chooseUpgrade, pickUpgrades,
    bankChainAtLantern, maxChain, goalMet,
  };
}
