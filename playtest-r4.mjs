// R4 thin-iteration playtest (Node, no browser): step the real world with the
// real shots.js autopilot and assert the rules still work + the new species
// fields exist and differ by colour. Run: node playtest-r4.mjs
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_BANK, EVENT_NIGHT, EVENT_OVER } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './game/src/render.js';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) failures += 1;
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

// 2. Full scenes via the real shots.js autopilot.
for (const name of ['start', 'play', 'boss', 'end']) {
  const world = createWorld(createRandom(5009));
  const scene = stageShot(name, world);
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
    // Flee a close wasp first (mirrors the shots.js autopilot's rule).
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

process.exit(failures === 0 ? 0 : 1);
