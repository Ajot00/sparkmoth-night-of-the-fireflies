// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between six screens: title,
// play, paused, upgrade, game over and win.
//
// ?seed=N fixes the night's pattern. ?shot=start|play|boss|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, SHOT_SEEDS, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BANK, EVENT_BOSS_HIT, EVENT_CUT, EVENT_GRAZE,
  EVENT_HIT, EVENT_JOIN, EVENT_LIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN,
} from './world.js';
import { COLOURS, COLOUR_NAMES } from './config.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_PICK_1, ACTION_PICK_2,
  ACTION_PICK_3, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  SCREEN_UPGRADE, SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (SHOT_SEEDS[shot] ?? Math.floor(Math.random() * 4294967296));

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const particles = createParticles();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { time: 3.2, particles });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let picks = [];
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Night 1 of 12. ${world.state.lives} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`You lit the dawn. Final score ${world.state.score}.`);
  }

  function nightCleared() {
    picks = world.pickUpgrades();
    screen = SCREEN_UPGRADE;
    audio.nightClear();
    announce(`Night ${world.state.night} cleared. Choose an upgrade.`);
  }

  function handleEvents(events) {
    const s = world.state;
    if (events & EVENT_JOIN) {
      audio.join();
      const f = s.chain[s.chain.length - 1];
      if (f) particles.burst(f.x, f.y, COLOURS[COLOUR_NAMES[f.colour]], 3, 60);
    }
    if (events & EVENT_BANK) {
      audio.bank(s.chain.length + 3);
      particles.popup(s.moth.x, s.moth.y - 30, `BANKED!`, '#ffd76a', 28);
    }
    if (events & EVENT_GRAZE) {
      audio.graze();
      particles.popup(s.moth.x, s.moth.y - 34, 'GRAZE!', '#2ee6c8', 26);
    }
    if (events & EVENT_CUT) {
      particles.popup(s.moth.x, s.moth.y - 30, 'CHAIN CUT!', '#ff5fd0', 24);
    }
    if (events & EVENT_LIT) {
      audio.lit();
      const lit = s.lanterns.find((l) => l.lit);
      if (lit) particles.burst(lit.x, lit.y - 10, COLOURS[COLOUR_NAMES[lit.colour]], 22, 200);
      particles.popup(640, 200, 'LANTERN LIT!', '#ffd76a', 30);
    }
    if (events & EVENT_BOSS_HIT) {
      audio.bossHit();
      particles.burst(s.boss.x, s.boss.y, '#ff5d5d', 26, 240);
      particles.popup(s.boss.x, s.boss.y - 60, 'BOSS HIT!', '#ff5d5d', 30);
    }
    if (events & EVENT_HIT) {
      audio.hit();
      particles.burst(s.moth.x, s.moth.y, '#ff5d5d', 18, 200);
      if (s.lives > 0) announce(`Hit. ${s.lives} ${s.lives === 1 ? 'life' : 'lives'} left.`);
    }
    if (events & EVENT_WIN) winGame();
    else if (events & EVENT_OVER) endGame();
    else if (events & EVENT_NIGHT) nightCleared();
  }

  function pickCard(index) {
    if (screen !== SCREEN_UPGRADE || !picks[index]) return;
    world.chooseUpgrade(picks[index].id);
    const next = world.state.night + 1;
    if (next > 12) { winGame(); return; }
    world.startNight(next);
    screen = SCREEN_PLAY;
    announce(`Night ${next} of 12. ${world.state.lives} lives.`);
  }

  function cardAt(point) {
    if (!point) return -1;
    for (let i = 0; i < 3; i += 1) {
      const x = 240 + i * 280;
      if (point.x >= x && point.x <= x + 240 && point.y >= 220 && point.y <= 480) return i;
    }
    return -1;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_PICK_1) pickCard(0);
    else if (actions & ACTION_PICK_2) pickCard(1);
    else if (actions & ACTION_PICK_3) pickCard(2);
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      audio.startMusic();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (screen === SCREEN_UPGRADE) {
        pickCard(cardAt(input.pointerTarget()));
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, null, true);
      return;
    }
    const steer = input.steer();
    const hasKeys = steer.x !== 0 || steer.y !== 0;
    const pointer = hasKeys ? null : input.pointerTarget();
    const events = world.step(STEP, hasKeys ? steer : null, pointer, false);
    if (events) handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const time = now / 1000;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    particles.step(STEP);
    renderer.draw(world.state, screen, best, { time, particles, picks });
  }

  // Leaving the tab pauses a running game rather than letting wasps hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sparkmoth. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
