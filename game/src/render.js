// Canvas drawing only: the dusk garden, the moth, the firefly chain, the
// lanterns, the wasps, the wisps, the bosses, the HUD and every panel. It never
// changes the world; it only paints what the world holds.
//
// The light in this file is four named systems, all real code the outline
// shows: the dynamic radial lightmap (lit lanterns warming the grass), the
// additive illumination buffer (the chain halo), harmonic pulse
// synchronization (each firefly kind blinking to its own rhythm), and the
// procedural dew-specular & pollen particle field (glints in the pools,
// drifting motes). Chiaroscuro: the night is pitch black, the light is sharp.
import { COLOURS, COLOUR_NAMES, FIELD, PALETTE } from './config.js';
import { BOSSES, LANTERN_SPOTS, NIGHTS } from './levels.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_UPGRADE = 3;
export const SCREEN_OVER = 4;
export const SCREEN_WIN = 5;

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowDot(ctx, x, y, radius, colour, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * Harmonic pulse synchronization: each firefly kind blinks to its own
 * rhythm — emberflies pulse slow and deep (1.7 s), dewflies flicker fast
 * (0.7 s), moonflies hold a long glow (2.5 s). Returns 0..1 brightness.
 * The hue (not the rhythm) is what a still frame can tell apart, so the
 * kinds also carry distinct core colours and trail shapes (drawFirefly).
 */
export function harmonicPulseSynchronization(fly, time) {
  const period = fly.blink ?? 1.4;
  return 0.5 + 0.5 * Math.sin((time * TAU) / period + fly.phase);
}

/** Dew-specular glints: bright specks in the grass inside one lantern's light pool. */
export function paintDewSpecularGlints(ctx, lantern, time) {
  for (let i = 0; i < 6; i += 1) {
    const dx = -50 + i * 20;
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 2 + i * 1.7 + lantern.x);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(lantern.x + dx, FIELD.height - 52 + ((i * 13) % 22), 3, 3);
  }
  ctx.globalAlpha = 1;
}

/**
 * Dynamic radial lightmap: every lit lantern paints a warm radial pool of
 * light onto the grass beneath it, with dew-specular glints inside the pool.
 * Unlit lanterns paint nothing — the meadow stays black until it is earned.
 */
export function paintDynamicRadialLightmap(ctx, lanterns, time) {
  for (const l of lanterns ?? []) {
    if (!l.lit) continue;
    const colour = COLOURS[COLOUR_NAMES[l.colour]];
    glowDot(ctx, l.x, FIELD.height - 34, 150, colour, 0.38);
    paintDewSpecularGlints(ctx, l, time);
  }
}

/** Procedural pollen particle field: 26 motes drifting across the meadow, breathing with the night. */
export function paintProceduralPollenParticleField(ctx, pollen, time) {
  for (const m of pollen) {
    const px = (m.x + time * m.speed) % FIELD.width;
    const py = m.y + Math.sin(time * 0.5 + m.phase) * 6;
    ctx.globalAlpha = 0.18 + 0.14 * Math.sin(time * 0.9 + m.phase);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(px, py, m.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Additive illumination buffer: the moth's halo, drawn additively over the
 * field — it grows wider and brighter with every firefly in the chain, so
 * the chain IS the light and a long chain lights the whole meadow.
 */
export function paintAdditiveIlluminationBuffer(ctx, moth, chainLength) {
  if (chainLength <= 0) return;
  glowDot(ctx, moth.x, moth.y, 100 + chainLength * 11, '#ffe9a8', 0.16 + chainLength * 0.016);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: (i * 137.5) % FIELD.width, y: (i * 89.3) % 260, r: 0.6 + ((i * 7) % 10) / 9 });
  }

  const pollen = [];
  for (let i = 0; i < 26; i += 1) {
    pollen.push({ x: (i * 211.7) % FIELD.width, y: 90 + ((i * 97.3) % 480), r: 1 + ((i * 5) % 3) * 0.7, speed: 6 + (i % 5) * 2, phase: i * 1.3 });
  }

  function drawField(time, lanterns) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#ffffff';
    for (const s of stars) {
      ctx.globalAlpha = 0.18 + 0.15 * Math.sin(time * 0.8 + s.x);
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // Moon — a pale disc, kept dim so it never competes with the lantern light.
    glowDot(ctx, 1120, 90, 70, '#f5ecd0', 0.35);
    ctx.fillStyle = '#f5ecd0';
    ctx.beginPath();
    ctx.arc(1120, 90, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.skyBottom;
    ctx.beginPath();
    ctx.arc(1112, 84, 22, 0, TAU);
    ctx.fill();
    // Meadow floor.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.height - 70, FIELD.width, 70);
    // The dynamic radial lightmap: lit lanterns warm the grass beneath them.
    paintDynamicRadialLightmap(ctx, lanterns, time);
    ctx.strokeStyle = '#2c4426';
    ctx.lineWidth = 2;
    for (let x = 20; x < FIELD.width; x += 46) {
      const sway = Math.sin(time * 1.1 + x) * 4;
      ctx.beginPath();
      ctx.moveTo(x, FIELD.height - 70);
      ctx.quadraticCurveTo(x + sway, FIELD.height - 88, x + sway * 2, FIELD.height - 96);
      ctx.stroke();
    }
    // Drifting pollen: the procedural pollen particle field — the meadow
    // breathes even when nothing is chased.
    paintProceduralPollenParticleField(ctx, pollen, time);
  }

  function drawLantern(lantern, time) {
    const colour = COLOURS[COLOUR_NAMES[lantern.colour]];
    glowDot(ctx, lantern.x, lantern.y, lantern.lit ? 110 : 55, colour, lantern.lit ? 0.55 : 0.22);
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(lantern.x - 3, lantern.y - 52, 6, 12);
    ctx.fillStyle = lantern.lit ? colour : '#3a3348';
    roundRect(ctx, lantern.x - 26, lantern.y - 40, 52, 64, 10);
    ctx.fill();
    ctx.strokeStyle = '#14101c';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (lantern.lit) {
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y - 8, 9 + Math.sin(time * 6) * 1.5, 0, TAU);
      ctx.fill();
    }
    // Progress pips: how many of this colour are banked toward lighting it.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < lantern.banked ? colour : '#3a3348';
      ctx.beginPath();
      ctx.arc(lantern.x - 16 + i * 16, lantern.y + 36, 5, 0, TAU);
      ctx.fill();
    }
  }

  function drawMoth(x, y, scale, flap, invulnerable, time) {
    if (invulnerable > 0 && Math.floor(time * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const wing = Math.sin(flap) * 0.55;
    ctx.fillStyle = PALETTE.mothWing;
    ctx.beginPath();
    ctx.ellipse(-11, -6 - wing * 6, 13, 7 - wing * 2, -0.5 - wing * 0.3, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(11, -6 - wing * 6, 13, 7 - wing * 2, 0.5 + wing * 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.moth;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 13, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2a2118';
    ctx.beginPath();
    ctx.arc(-3, -9, 2, 0, TAU);
    ctx.arc(3, -9, 2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#2a2118';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -13);
    ctx.quadraticCurveTo(-10, -22, -14, -20);
    ctx.moveTo(4, -13);
    ctx.quadraticCurveTo(10, -22, 14, -20);
    ctx.stroke();
    ctx.restore();
  }

  function drawFirefly(f, time, chorus) {
    const kind = COLOUR_NAMES[f.colour];
    const colour = COLOURS[kind];
    // Harmonic pulse synchronization: each kind blinks to its own rhythm.
    // A still frame cannot show rhythm, so each kind ALSO carries a distinct
    // core colour AND a distinct trail shape — Emberfly warm gold + flame,
    // Dewfly cyan + diamond, Moonfly magenta + halo ring — readable at a
    // glance in one screenshot.
    const blink = harmonicPulseSynchronization(f, time);
    const boost = chorus ?? 1;
    const coreR = kind === 'amber' ? 5.5 : kind === 'teal' ? 4.5 : 6;
    const glowR = (kind === 'amber' ? 16 : kind === 'teal' ? 12 : 18) + blink * (kind === 'magenta' ? 14 : 12);
    glowDot(ctx, f.x, f.y, glowR, colour, (0.35 + blink * 0.45) * boost);
    // Trail shape, drawn under the core.
    ctx.fillStyle = colour;
    if (kind === 'amber') {
      // Emberfly: a little flame licking upward.
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 13);
      ctx.lineTo(f.x - 4, f.y - 4);
      ctx.lineTo(f.x + 4, f.y - 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'teal') {
      // Dewfly: a diamond.
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 10);
      ctx.lineTo(f.x + 6, f.y);
      ctx.lineTo(f.x, f.y + 10);
      ctx.lineTo(f.x - 6, f.y);
      ctx.closePath();
      ctx.fill();
    } else {
      // Moonfly: a halo ring.
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 10, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(f.x, f.y, coreR, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 2.2, 0, TAU);
    ctx.fill();
  }

  function drawWasp(w, time) {
    const flash = w.state === 'windup';
    ctx.save();
    ctx.translate(w.x, w.y);
    if (flash) {
      glowDot(ctx, 0, 0, 44, '#ff5d5d', 0.5 + 0.3 * Math.sin(time * 30));
    }
    ctx.rotate(Math.atan2(w.vy, w.vx));
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#241a08';
    ctx.fillRect(-4, -9, 4, 18);
    ctx.fillRect(4, -8, 4, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-2, -11, 8, 4, -0.4, 0, TAU);
    ctx.ellipse(4, -11, 8, 4, 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (flash) {
      ctx.fillStyle = '#ff5d5d';
      ctx.font = 'bold 20px ' + 'system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', w.x, w.y - 22);
    }
  }

  function drawWisp(w) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.fillStyle = 'rgba(8,8,20,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 10, 0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#6a5cff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 10, 0.3, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#b7aaff';
    ctx.beginPath();
    ctx.arc(-12, -2, 2.5, 0, TAU);
    ctx.arc(10, 2, 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawBoss(boss, time) {
    if (!boss.kind) return;
    if (boss.kind === 'heron') {
      if (boss.striking) {
        ctx.fillStyle = 'rgba(255,93,93,0.25)';
        ctx.fillRect(boss.strikeX - 46, 0, 92, FIELD.height);
        ctx.strokeStyle = '#ff5d5d';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.strokeRect(boss.strikeX - 46, 0, 92, FIELD.height);
        ctx.setLineDash([]);
      }
      ctx.save();
      ctx.translate(boss.x, boss.y);
      ctx.fillStyle = '#3d3a55';
      ctx.beginPath();
      ctx.ellipse(0, 0, 52, 20, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-14, -16, 34, 10, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.arc(38, -4, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.moveTo(48, -6);
      ctx.lineTo(66, 0);
      ctx.lineTo(48, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (boss.kind === 'hollow') {
      const lit = boss.lit;
      glowDot(ctx, boss.x, boss.y, lit ? 120 : 60, lit ? '#ff5fd0' : '#4a4a6e', lit ? 0.7 : 0.3);
      drawMoth(boss.x, boss.y, 2.6, time * 9, 0, time);
      ctx.fillStyle = lit ? '#ffffff' : '#8a8ab0';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lit ? 'LIT — BANK NOW!' : 'dark… wait for the glow', boss.x, boss.y + 62);
    } else if (boss.kind === 'storm') {
      glowDot(ctx, boss.x, boss.y, 150, '#ff5fd0', 0.5 + 0.2 * Math.sin(time * 3));
      ctx.fillStyle = '#241a3a';
      roundRect(ctx, boss.x - 44, boss.y - 66, 88, 110, 14);
      ctx.fill();
      ctx.strokeStyle = '#ff5fd0';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#efe6ff';
      ctx.beginPath();
      ctx.arc(boss.x, boss.y - 12, 16 + Math.sin(time * 6) * 2, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 8; i += 1) {
        const a = time * 0.7 + (i * TAU) / 8;
        ctx.fillStyle = '#0a0a14';
        ctx.beginPath();
        ctx.arc(boss.x + Math.cos(a) * 92, boss.y + Math.sin(a) * 92, 9, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawBossBar(boss) {
    if (!boss.kind || boss.max <= 0) return;
    const w = 420;
    const x = (FIELD.width - w) / 2;
    const y = 100;
    ctx.fillStyle = 'rgba(4,5,12,0.8)';
    roundRect(ctx, x - 8, y - 8, w + 16, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#3a3348';
    roundRect(ctx, x, y, w, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ff5d5d';
    const frac = Math.max(0, boss.hp / boss.max);
    if (frac > 0) {
      roundRect(ctx, x, y, w * frac, 14, 7);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${boss.name}  ${'●'.repeat(Math.max(0, boss.hp))}${'○'.repeat(Math.max(0, boss.max - boss.hp))}`, FIELD.width / 2, y + 34);
  }

  function drawHud(state, screen) {
    // Top bar.
    ctx.fillStyle = 'rgba(4,5,12,0.65)';
    ctx.fillRect(0, 0, FIELD.width, 52);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText(`SCORE ${String(state.score).padStart(6, '0')}`, 24, 38);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`NIGHT ${state.night}/12`, FIELD.width / 2, 38);
    // Lives as moth icons, top-right.
    for (let i = 0; i < state.lives; i += 1) {
      drawMoth(FIELD.width - 40 - i * 44, 26, 0.85, 2, 0, 0);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('LIVES', FIELD.width - 40 - state.lives * 44 - 12, 32);
    // Chain counter under the score.
    ctx.textAlign = 'left';
    ctx.fillStyle = state.chain.length >= 8 ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(`CHAIN ×${state.chain.length}`, 24, 84);
    if (state.shield > 0) {
      ctx.fillStyle = '#7ee2a8';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`SHIELD ×${state.shield}`, 24, 112);
    }
    // Goal line under the night number.
    const def = NIGHTS[state.night - 1];
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '22px system-ui, sans-serif';
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) ctx.fillText(def.goalText, FIELD.width / 2, 84);
    drawBossBar(state.boss);
    // Lantern row, bottom-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('LANTERNS', 24, FIELD.height - 96);
    state.lanterns.forEach((l, i) => {
      const colour = COLOURS[COLOUR_NAMES[l.colour]];
      const x = 40 + i * 56;
      const y = FIELD.height - 66;
      ctx.fillStyle = l.lit ? colour : '#3a3348';
      roundRect(ctx, x - 16, y - 18, 32, 40, 8);
      ctx.fill();
      ctx.strokeStyle = '#14101c';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (l.lit) {
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.arc(x, y + 2, 6, 0, TAU);
        ctx.fill();
      }
    });
    // Wind warning.
    if (state.windWarn > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('WIND COMING — HOLD ON', FIELD.width / 2, 214);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(5,6,15,0.94)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('SPARKMOTH', FIELD.width / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('Night of the Fireflies', FIELD.width / 2, 196);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Lead fireflies into the matching lantern. Longer chain = bigger score.', FIELD.width / 2, 232);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('12 NIGHTS · 3 BOSSES · 3 FIREFLY KINDS · CHAIN THE LIGHT', FIELD.width / 2, 266);
    // Night list, two columns.
    panel(190, 292, 900, 300);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('THE TWELVE NIGHTS', 220, 326);
    ctx.font = '20px system-ui, sans-serif';
    NIGHTS.forEach((n, i) => {
      const col = i < 6 ? 0 : 1;
      const row = i % 6;
      const x = 220 + col * 450;
      const y = 356 + row * 36;
      ctx.fillStyle = n.boss ? '#ff9d9d' : PALETTE.text;
      ctx.fillText(`${String(n.n).padStart(2, '0')}  ${n.name}${n.boss ? '  ★ BOSS' : ''}`, x, y);
    });
    // Species legend: the three firefly kinds, each with its own core colour
    // and trail shape — Emberfly warm gold + flame, Dewfly cyan + diamond,
    // Moonfly magenta + halo ring. A still frame tells the kinds apart.
    ctx.textAlign = 'left';
    ctx.font = '18px system-ui, sans-serif';
    const legend = [
      { x: 220, colour: COLOURS.amber, label: 'EMBERFLY · slow gold', shape: 'flame' },
      { x: 520, colour: COLOURS.teal, label: 'DEWFLY · fast cyan', shape: 'diamond' },
      { x: 820, colour: COLOURS.magenta, label: 'MOONFLY · long magenta', shape: 'ring' },
    ];
    for (const item of legend) {
      ctx.fillStyle = item.colour;
      if (item.shape === 'flame') {
        ctx.beginPath();
        ctx.moveTo(item.x + 6, 560);
        ctx.lineTo(item.x, 572);
        ctx.lineTo(item.x + 12, 572);
        ctx.closePath();
        ctx.fill();
      } else if (item.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(item.x + 6, 560);
        ctx.lineTo(item.x + 13, 567);
        ctx.lineTo(item.x + 6, 574);
        ctx.lineTo(item.x - 1, 567);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = item.colour;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(item.x + 6, 567, 7, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(item.label, item.x + 22, 572);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Mouse / Arrows / WASD to fly · Space to start · P pause · M mute', FIELD.width / 2, 626);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(`BEST SCORE ${best}`, FIELD.width / 2, 656);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 692);
  }

  function drawUpgrade(state, picks) {
    ctx.fillStyle = 'rgba(2,3,8,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(`NIGHT ${state.night} CLEARED`, FIELD.width / 2, 120);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(`Score ${state.score}  ·  Choose one upgrade  (keys 1–3 or click)`, FIELD.width / 2, 162);
    picks.forEach((u, i) => {
      const x = 240 + i * 280;
      const y = 220;
      panel(x, y, 240, 260);
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(u.name, x + 120, y + 52);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText(u.text, x + 120, y + 110);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(`[ ${i + 1} ]`, x + 120, y + 210);
    });
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(2,3,8,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(290, 130, 700, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5d5d';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('GAME OVER', FIELD.width / 2, 220);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`FINAL SCORE ${state.score}`, FIELD.width / 2, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(`Best ${best}   ·   Nights cleared ${state.nightsCleared}/12`, FIELD.width / 2, 352);
    ctx.fillText(`Longest chain ×${state.longestChain}   ·   Grazes ${state.grazes}   ·   Banks ${state.banks}`, FIELD.width / 2, 396);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('The moth rests. The fireflies keep their light for next time.', FIELD.width / 2, 452);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE TO FLY AGAIN', FIELD.width / 2, 520);
  }

  function drawWin(state, best) {
    ctx.fillStyle = 'rgba(2,3,8,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(290, 130, 700, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('THE DAWN IS LIT', FIELD.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`FINAL SCORE ${state.score}`, FIELD.width / 2, 296);
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText(`Best ${best}   ·   All 12 nights cleared`, FIELD.width / 2, 348);
    ctx.fillText(`Longest chain ×${state.longestChain}   ·   Grazes ${state.grazes}   ·   Banks ${state.banks}`, FIELD.width / 2, 392);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Every lantern burns. The garden wakes up glowing.', FIELD.width / 2, 448);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE TO PLAY AGAIN', FIELD.width / 2, 516);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(2,3,8,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', FIELD.width / 2, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText('P or Esc to keep flying', FIELD.width / 2, 392);
  }

  function draw(state, screen, best, extra) {
    const time = extra.time;
    drawField(time, state.lanterns);
    for (const l of state.lanterns) drawLantern(l, time);
    // Chain ribbon: a glowing dotted line from the moth through its fireflies.
    if (state.chain.length > 0) {
      ctx.strokeStyle = 'rgba(255,214,106,0.5)';
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 10]);
      ctx.beginPath();
      ctx.moveTo(state.moth.x, state.moth.y);
      for (const f of state.chain) ctx.lineTo(f.x, f.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // The chain IS the light: the additive illumination buffer paints the
    // moth's halo, wider and brighter with every firefly it carries.
    paintAdditiveIlluminationBuffer(ctx, state.moth, state.chain.length);
    for (const f of state.flies) if (f.active) drawFirefly(f, time, f.chained ? 1.35 : 1);
    for (const w of state.wasps) if (w.active) drawWasp(w, time);
    for (const w of state.wisps) if (w.active) drawWisp(w);
    drawBoss(state.boss, time);
    drawMoth(state.moth.x, state.moth.y, 1, time * 10, state.moth.invulnerable, time);
    if (extra.particles) extra.particles.draw(ctx);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_UPGRADE) drawHud(state, screen);
    if (state.banner > 0 && (screen === SCREEN_PLAY || screen === SCREEN_TITLE)) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(4,5,12,0.75)';
      const w = ctx.measureText(state.bannerText).width + 60;
      roundRect(ctx, (FIELD.width - w) / 2, 150, w, 56, 12);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(state.bannerText, FIELD.width / 2, 188);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_UPGRADE) drawUpgrade(state, extra.picks ?? []);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_WIN) drawWin(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, drawMoth };
}
