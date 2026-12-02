// SPARKMOTH tuning: every number and colour in one place. The field is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const MOTH = {
  radius: 16,
  speed: 360,
  accel: 2600,
  invulnerable: 1.6,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** How many fireflies one chain can hold before upgrades. */
export const BASE_MAX_CHAIN = 12;
/** Fireflies closer than this to the moth join the chain. */
export const BASE_JOIN_RADIUS = 95;
/** Banking a chain of n scores n*n*10, plus a bonus for long hauls. */
export const BANK_BASE = 10;
export const BIG_HAUL_AT = 8;
export const BIG_HAUL_BONUS = 50;
/** Fireflies of one colour a lantern needs before it lights. */
export const LANTERN_NEED = 3;
/** Graze: passing this close to a wasp without being hit pays 25 per chain firefly. */
export const GRAZE_RADIUS = 30;
export const GRAZE_POINTS = 25;
/** Night-clear bonus, per night number. */
export const NIGHT_BONUS = 250;

export const FLY = {
  radius: 7,
  drift: 26,
  wander: 1.4,
  spawnInterval: 0.9,
  pool: 40,
};

export const WASP = {
  radius: 13,
  cruise: 150,
  lunge: 420,
  windUp: 0.6,
  trigger: 170,
  pool: 10,
};

export const WISP = {
  radius: 11,
  speed: 70,
  pool: 8,
};

/** Colours of the three lantern kinds. */
export const COLOURS = {
  amber: '#ffb02e',
  teal: '#2ee6c8',
  violet: '#b678ff',
};
export const COLOUR_NAMES = ['amber', 'teal', 'violet'];

/** Each firefly kind blinks to its own rhythm and drifts at its own pace:
 * emberflies pulse slow and deep, dewflies flicker fast, moonflies glow long. */
export const BLINK = { amber: 1.7, teal: 0.7, violet: 2.5 };
export const DRIFT_MUL = { amber: 0.8, teal: 1.35, violet: 1.0 };

export const PALETTE = {
  backdrop: '#14152e',
  skyTop: '#1b1d3d',
  skyBottom: '#0e0f24',
  ground: '#1d2b1a',
  moth: '#f5f0dc',
  mothWing: '#ffe9a8',
  wasp: '#ff9d2e',
  wisp: '#0a0a14',
  panel: '#1e2142',
  panelEdge: '#3a3f6e',
  text: '#f2f0ff',
  muted: '#9a9ec4',
  danger: '#ff5d5d',
  gold: '#ffd76a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sparkmoth.best';

/** Fixed seeds for the four screenshot scenes, so the same seed always gives the same frame. */
export const SHOT_SEEDS = { start: 1204, play: 5009, boss: 8008, end: 1212 };
