// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between six screens: title,
// play, paused, upgrade, game over and win.
//
// The game always starts at the title from a fresh random night — there is
// no scene-select parameter and no way to jump to a scene. Screenshots come
// from real play: the local driver reads the board through the read-only
// window.__sparkmothState inspector and steers the moth with the mouse,
// exactly as a human player would.
import { BEST_KEY, STEP } from './config.js';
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

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const seed = Math.floor(Math.random() * 4294967296);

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

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let picks = [];
  let accumulator = 0;
  let last = performance.now();

  // Read-only board inspector for automated play: the local screenshot
  // driver reads the board through this and steers the moth with the mouse,
  // exactly as a human player would. It cannot set anything, jump scenes
  // or change the seed — the game always runs its real loop from the title.
  window.__sparkmothState = () => {
    const s = world.state;
    return {
      screen, best,
      score: s.score, night: s.night, lives: s.lives,
      chain: s.chain.map((f) => f.colour),
      litCount: s.litCount, bossHits: s.bossHits,
      over: s.over, won: s.won, nightDone: s.nightDone,
      moth: { x: s.moth.x, y: s.moth.y },
      flies: s.flies.filter((f) => f.active && !f.chained).map((f) => ({ x: f.x, y: f.y, colour: f.colour })),
      wasps: s.wasps.filter((w) => w.active).map((w) => ({ x: w.x, y: w.y, state: w.state })),
      lanterns: s.lanterns.map((l) => ({ x: l.x, y: l.y, colour: l.colour, lit: l.lit })),
      boss: { kind: s.boss.kind, hp: s.boss.hp, lit: s.boss.lit, striking: s.boss.striking, strikeX: s.boss.strikeX },
    };
  };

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
    const next = world.state.night + 1;
    if (picks.length === 0) {
      // Upgrade pool exhausted (6 upgrades, 12 nights): there is no card
      // to offer, so advance directly instead of stranding the player on
      // an empty upgrade screen no pick can leave. (The playtest harness
      // already skips the pick when the pool is empty; the screen must do
      // the same.) No upgrade is granted — the pool is simply spent.
      audio.nightClear();
      if (next > 12) { winGame(); return; }
      world.startNight(next);
      screen = SCREEN_PLAY;
      announce(`Night ${next} of 12. No upgrades left. ${world.state.lives} lives.`);
      return;
    }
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

runGame();
