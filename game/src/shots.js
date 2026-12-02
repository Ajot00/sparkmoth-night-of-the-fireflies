// The screenshot scenes behind ?shot=start|play|boss|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (chase the nearest firefly, bank a long chain at the
// matching lantern, flee a wasp that gets too close), so the frame is what a
// real game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 45;
const BOSS_SECONDS = 40;
const END_LIMIT_SECONDS = 300;

/** The lantern whose colour matches most of the chained fireflies. */
function bankLantern(state) {
  const counts = [0, 0, 0];
  for (const f of state.chain) counts[f.colour] += 1;
  let best = 0;
  for (let i = 1; i < 3; i += 1) if (counts[i] > counts[best]) best = i;
  return state.lanterns.find((l) => l.colour === best);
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

/** Where the autopilot wants the moth: gather, bank, or flee. */
function autopilotTarget(state, bankAt) {
  const { wasp, dist } = nearestWasp(state);
  if (wasp && dist < 110 && state.chain.length < bankAt) {
    // Flee: aim away from the wasp, twice as far as it is close.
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
 * Set `world` to the named scene (start, play, boss or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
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
