// R4 thin-iteration playtest (Node, no browser): step the real world with a
// test-harness autopilot and assert the rules still work + the new species
// fields exist and differ by colour. Run: node playtest-r4.mjs
//
// NOTE: the scene-staging below (stageScene + autopilotTarget) lives ONLY in
// this test file. The shipped game (game/src/) has no scene-select hook at
// all: it always boots at the title from a fresh random night, and the
// screenshot driver plays it live with the mouse. Nothing here is shipped.
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_BANK, EVENT_NIGHT, EVENT_OVER, bioluminescentFlockingSteering } from './game/src/world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, harmonicPulseSynchronization, paintDynamicRadialLightmap, paintAdditiveIlluminationBuffer, paintProceduralPollenParticleField, paintDewSpecularGlints } from './game/src/render.js';
import { COLOURS, COLOUR_NAMES, PALETTE } from './game/src/config.js';
import { STEP } from './game/src/config.js';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) failures += 1;
}

// ---- Test-harness autopilot (same policy the live driver uses) ----
const START_SECONDS = 5;
const PLAY_SECONDS = 45;
const BOSS_SECONDS = 40;
const END_LIMIT_SECONDS = 300;

function bankLantern(state) {
  // The lantern whose colour matches the most chained fireflies — among the
  // lanterns actually on the field. (Night 1 has three amber lanterns and no
  // teal/magenta ones, so a majority-colour lookup can return nothing and
  // strand the moth with a full chain. This picks a real lantern.)
  const counts = [0, 0, 0];
  for (const f of state.chain) counts[f.colour] += 1;
  let best = null;
  for (const l of state.lanterns) {
    if (!best || counts[l.colour] > counts[best.colour]) best = l;
  }
  return best;
}

function nearestFly(state) {
  let best = null;
  let bestD = Infinity;
  for (const f of state.flies) {
    if (!f.active || f.chained) continue;
    const d = (f.x - state.moth.x) ** 2 + (f.y - state.moth.y) ** 2;
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

function nearestWasp(state) {
  let best = null;
  let bestD = Infinity;
  for (const w of state.wasps) {
    if (!w.active) continue;
    const d = (w.x - state.moth.x) ** 2 + (w.y - state.moth.y) ** 2;
    if (d < bestD) { bestD = d; best = w; }
  }
  return { wasp: best, dist: Math.sqrt(bestD) };
}

function autopilotTarget(state, bankAt) {
  const { wasp, dist } = nearestWasp(state);
  if (wasp && dist < 110 && state.chain.length < bankAt) {
    const dx = state.moth.x - wasp.x;
    const dy = state.moth.y - wasp.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: state.moth.x + (dx / d) * 260, y: state.moth.y + (dy / d) * 260 };
  }
  if (state.chain.length >= bankAt) {
    const lantern = bankLantern(state);
    if (lantern) return { x: lantern.x, y: lantern.y - 30 };
  }
  const fly = nearestFly(state);
  if (fly) return { x: fly.x, y: fly.y };
  return { x: 640, y: 360 };
}

/**
 * Set `world` to the named scene (start, play, boss or end) by playing the
 * real rules forward from a fresh world with the harness autopilot, and
 * return the screen to draw over it and the best score to show.
 */
function stageScene(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'boss' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, null, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'boss') {
    world.startNight(8);
    for (let i = 0; i < BOSS_SECONDS / STEP; i += 1) {
      const target = autopilotTarget(world.state, 5);
      world.step(STEP, null, target, false);
      const s = world.state;
      const waspsOut = s.wasps.some((w) => w.active);
      if (s.bossHits >= 1 && s.chain.length >= 4 && waspsOut) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A hurried pilot: it flies straight at the nearest wasp, so the run ends.
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const { wasp } = nearestWasp(world.state);
      const target = wasp ? { x: wasp.x, y: wasp.y } : autopilotTarget(world.state, 6);
      if (world.step(STEP, null, target, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // Play: Night 5, until a long chain is flying with wasps about and at least
  // one lantern lit, or the time cap. The chain must hold all three firefly
  // kinds — the cover has to show Emberfly, Dewfly and Moonfly apart by hue.
  world.startNight(5);
  for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
    const target = autopilotTarget(world.state, 8);
    world.step(STEP, null, target, false);
    const s = world.state;
    const waspsOut = s.wasps.filter((w) => w.active).length;
    const kindsInChain = new Set(s.chain.map((f) => f.colour)).size;
    if (s.chain.length >= 9 && kindsInChain === 3 && waspsOut >= 2 && s.litCount >= 1 && s.score > 0) break;
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}

// 1. Species fields: spawn flies across colours, blink + drift must differ.
{
  const world = createWorld(createRandom(42));
  const seen = {};
  for (let i = 0; i < 60 * 120; i += 1) {
    world.step(1 / 60, null, { x: 640, y: 360 }, true);
    for (const f of world.state.flies) {
      if (f.active && !(f.colour in seen)) seen[f.colour] = { blink: f.blink, driftMul: f.driftMul };
    }
    if (Object.keys(seen).length === 3) break;
  }
  check('all 3 colours spawn', Object.keys(seen).length === 3, JSON.stringify(seen));
  const blinks = Object.values(seen).map((s) => s.blink);
  check('blink periods differ by kind', new Set(blinks).size === 3, blinks.join(','));
  const drifts = Object.values(seen).map((s) => s.driftMul);
  check('drift multipliers differ by kind', new Set(drifts).size === 3, drifts.join(','));
}

// 2. Full scenes via the harness autopilot.
for (const name of ['start', 'play', 'boss', 'end']) {
  const world = createWorld(createRandom(5009));
  const scene = stageScene(name, world);
  const s = world.state;
  if (name === 'start') check('start scene is title', scene.screen === SCREEN_TITLE);
  if (name === 'play') check('play scene: score>0, long chain, lantern lit', s.score > 0 && s.longestChain >= 5 && s.litCount >= 1, `score=${s.score} longest=${s.longestChain} lit=${s.litCount} night=${s.night}`);
  if (name === 'boss') check('boss scene: night 8, boss engaged', s.night === 8 && s.boss.kind === 'hollow', `boss=${s.boss.kind} hp=${s.boss.hp} hits=${s.bossHits} score=${s.score}`);
  if (name === 'end') check('end scene: game over reached', scene.screen === SCREEN_OVER && s.over, `score=${s.score} lives=${s.lives}`);
}

// 3. Long autopilot run: nights must advance (banks + nights cleared).
{
  const world = createWorld(createRandom(777));
  let banks = 0;
  let nights = 0;
  for (let i = 0; i < 60 * 600; i += 1) {
    const s = world.state;
    let target = { x: 640, y: 360 };
    // Flee a close wasp first (mirrors the autopilot's rule).
    let wasp = null;
    let waspD = Infinity;
    for (const w of s.wasps) {
      if (!w.active) continue;
      const d = (w.x - s.moth.x) ** 2 + (w.y - s.moth.y) ** 2;
      if (d < waspD) { waspD = d; wasp = w; }
    }
    if (wasp && Math.sqrt(waspD) < 130 && s.chain.length < 8) {
      const dx = s.moth.x - wasp.x;
      const dy = s.moth.y - wasp.y;
      const d = Math.hypot(dx, dy) || 1;
      target = { x: s.moth.x + (dx / d) * 260, y: s.moth.y + (dy / d) * 260 };
    } else if (s.chain.length >= 8) {
      const counts = [0, 0, 0];
      for (const f of s.chain) counts[f.colour] += 1;
      let bi = 0;
      for (let j = 1; j < 3; j += 1) if (counts[j] > counts[bi]) bi = j;
      const l = s.lanterns.find((x) => x.colour === bi);
      if (l) target = { x: l.x, y: l.y - 30 };
    } else {
      let best = null;
      let bestD = Infinity;
      for (const f of s.flies) {
        if (!f.active || f.chained) continue;
        const d = (f.x - s.moth.x) ** 2 + (f.y - s.moth.y) ** 2;
        if (d < bestD) { bestD = d; best = f; }
      }
      if (best) target = { x: best.x, y: best.y };
    }
    const ev = world.step(1 / 60, null, target, false);
    if (ev & EVENT_BANK) banks += 1;
    if (ev & EVENT_NIGHT) nights += 1;
    if (ev & EVENT_OVER) break;
    // Between nights the game shows upgrade picks; emulate picking the first.
    if (s.nightDone && !s.over) {
      const picks = world.pickUpgrades();
      if (picks.length > 0) world.chooseUpgrade(picks[0].id);
      if (s.night >= 12) break;
      world.startNight(s.night + 1);
    }
    if (s.won) break;
  }
  const s = world.state;
  check('long run: banks happened', banks >= 3, `banks=${banks}`);
  check('long run: nights cleared >= 1', nights >= 1 || s.nightsCleared >= 1, `nightsCleared=${s.nightsCleared} night=${s.night} score=${s.score} over=${s.over} won=${s.won}`);
  console.log(`long run end: night=${s.night} score=${s.score} banks=${banks} longest=${s.longestChain} grazes=${s.grazes}`);
}

// 4. Hydrogen fixes: distinct hues, pitch-black night, technical systems exist.
{
  // Fix 1: the three kinds must be sharply distinct core hues (not just
  // blink rhythms) — pairwise hue separation of at least 40 degrees.
  function hue(hex) {
    const r = Number.parseInt(hex.slice(1, 3), 16) / 255;
    const g = Number.parseInt(hex.slice(3, 5), 16) / 255;
    const b = Number.parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return 0;
    const d = max - min;
    if (max === r) return ((g - b) / d + (g < b ? 6 : 0)) * 60;
    if (max === g) return ((b - r) / d + 2) * 60;
    return ((r - g) / d + 4) * 60;
  }
  const hues = COLOUR_NAMES.map((n) => hue(COLOURS[n]));
  const gaps = [];
  for (let i = 0; i < hues.length; i += 1) {
    for (let j = i + 1; j < hues.length; j += 1) {
      const gap = Math.min(Math.abs(hues[i] - hues[j]), 360 - Math.abs(hues[i] - hues[j]));
      gaps.push(gap);
    }
  }
  check('fix 1: three kinds have distinct hues (>=40deg apart)', gaps.every((g) => g >= 40), `${COLOUR_NAMES.map((n, i) => `${n}=${COLOURS[n]}(${Math.round(hues[i])}deg)`).join(' ')} gaps=${gaps.map((g) => Math.round(g)).join(',')}`);
  // Fix 3: the night is pitch black — sky/backdrop luminance under 12/255.
  function luminance(hex) {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const darks = { backdrop: PALETTE.backdrop, skyTop: PALETTE.skyTop, skyBottom: PALETTE.skyBottom, ground: PALETTE.ground };
  const worst = Object.entries(darks).map(([k, v]) => `${k}=${luminance(v).toFixed(1)}`).join(' ');
  check('fix 3: night palette is pitch black (luminance < 12)', Object.values(darks).every((v) => luminance(v) < 12), worst);
  // Fix 2: the named technical systems are real exported functions.
  check('fix 2: harmonicPulseSynchronization is a function', typeof harmonicPulseSynchronization === 'function');
  check('fix 2: paintDynamicRadialLightmap is a function', typeof paintDynamicRadialLightmap === 'function');
  check('fix 2: paintAdditiveIlluminationBuffer is a function', typeof paintAdditiveIlluminationBuffer === 'function');
  check('fix 2: paintProceduralPollenParticleField is a function', typeof paintProceduralPollenParticleField === 'function');
  check('fix 2: paintDewSpecularGlints is a function', typeof paintDewSpecularGlints === 'function');
  check('fix 2: bioluminescentFlockingSteering is a function', typeof bioluminescentFlockingSteering === 'function');
  // The pulse function really does return a 0..1 blink per kind rhythm.
  const probe = { blink: 1.7, phase: 0 };
  const p0 = harmonicPulseSynchronization(probe, 0);
  const p1 = harmonicPulseSynchronization(probe, 0.425);
  check('fix 2: harmonic pulse varies over its period', Math.abs(p0 - p1) > 0.3, `pulse(0)=${p0.toFixed(2)} pulse(0.425)=${p1.toFixed(2)}`);
  // The flocking steering really moves a fly and clamps it inside the field.
  const fly = { x: 640, y: 360, phase: 0.5, driftMul: 1 };
  bioluminescentFlockingSteering(fly, 1 / 60, 10);
  check('fix 2: flocking steering moves the fly', fly.x !== 640 || fly.y !== 360, `x=${fly.x.toFixed(1)} y=${fly.y.toFixed(1)}`);
  // Play scene: the cover chain must hold all three kinds (harness break rule).
  const world = createWorld(createRandom(5009));
  const scene = stageScene('play', world);
  const kinds = new Set(world.state.chain.map((f) => f.colour)).size;
  check('cover: play chain holds all 3 kinds', kinds === 3 && scene.screen === SCREEN_PLAY, `chain=${world.state.chain.length} kinds=${kinds} score=${world.state.score} lit=${world.state.litCount}`);
}

process.exit(failures === 0 ? 0 : 1);
