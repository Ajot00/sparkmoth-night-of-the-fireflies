// Bursts, flashes and floating popup text, in pools allocated once at boot.
// The world reports events; main.js turns them into particles here, and the
// renderer draws them. Nothing here allocates after creation.

const TAU = Math.PI * 2;

export function createParticles() {
  const sparks = [];
  for (let i = 0; i < 120; i += 1) {
    sparks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, colour: '#ffd76a', size: 3 });
  }
  const popups = [];
  for (let i = 0; i < 16; i += 1) {
    popups.push({ active: false, x: 0, y: 0, life: 0, max: 1, text: '', colour: '#f2f0ff', size: 24 });
  }

  function freeSpark() {
    for (const s of sparks) if (!s.active) return s;
    return null;
  }

  function freePopup() {
    for (const p of popups) if (!p.active) return p;
    return null;
  }

  return {
    burst(x, y, colour, count, speed = 160) {
      for (let i = 0; i < count; i += 1) {
        const s = freeSpark();
        if (!s) return;
        const a = Math.random() * TAU;
        const v = speed * (0.4 + Math.random() * 0.8);
        s.active = true;
        s.x = x;
        s.y = y;
        s.vx = Math.cos(a) * v;
        s.vy = Math.sin(a) * v;
        s.max = 0.5 + Math.random() * 0.4;
        s.life = s.max;
        s.colour = colour;
        s.size = 2 + Math.random() * 3;
      }
    },
    popup(x, y, text, colour = '#f2f0ff', size = 24) {
      const p = freePopup();
      if (!p) return;
      p.active = true;
      p.x = x;
      p.y = y;
      p.life = 1.1;
      p.max = 1.1;
      p.text = text;
      p.colour = colour;
      p.size = size;
    },
    step(dt) {
      for (const s of sparks) {
        if (!s.active) continue;
        s.life -= dt;
        if (s.life <= 0) { s.active = false; continue; }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.96;
        s.vy *= 0.96;
      }
      for (const p of popups) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) { p.active = false; continue; }
        p.y -= 34 * dt;
      }
    },
    draw(ctx) {
      for (const s of sparks) {
        if (!s.active) continue;
        ctx.globalAlpha = Math.max(0, s.life / s.max);
        ctx.fillStyle = s.colour;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (const p of popups) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.colour;
        ctx.font = `bold ${p.size}px system-ui, sans-serif`;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
