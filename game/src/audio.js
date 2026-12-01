// WebAudio synthesis only: no audio files. A soft pluck when a firefly joins,
// a chime arpeggio that climbs with the banked chain, a low buzz while a wasp
// winds up, a thud on a hit, and a slow music-box loop. Mute with M. The
// context is created lazily on the first input, so browsers allow it.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  // A music-box lullaby: A minor pentatonic, one note every 0.42 s.
  const MELODY = [440, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440, 392, 440, 523.25, 587.33, 523.25, 440, 392];

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function unlock() {
    const ac = ensure();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  }

  return {
    unlock,
    join() {
      tone(880 + Math.random() * 120, 0.18, 'sine', 0.12);
    },
    bank(chain) {
      const base = 523.25;
      const steps = Math.min(chain, 8);
      for (let i = 0; i < steps; i += 1) {
        tone(base * (1 + i * 0.125), 0.3, 'triangle', 0.14, i * 0.06);
      }
    },
    graze() {
      tone(1567.98, 0.12, 'sine', 0.1);
      tone(2093, 0.16, 'sine', 0.08, 0.05);
    },
    hit() {
      tone(110, 0.3, 'sawtooth', 0.2);
      tone(55, 0.35, 'square', 0.12, 0.02);
    },
    lit() {
      tone(1046.5, 0.4, 'sine', 0.14);
      tone(1318.5, 0.5, 'sine', 0.12, 0.09);
    },
    bossHit() {
      tone(220, 0.25, 'sawtooth', 0.16);
      tone(330, 0.25, 'sawtooth', 0.12, 0.08);
    },
    nightClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, i * 0.09));
    },
    startMusic() {
      if (musicTimer !== null) return;
      musicTimer = window.setInterval(() => {
        if (muted) return;
        const f = MELODY[musicStep % MELODY.length];
        tone(f, 0.5, 'sine', 0.05);
        if (musicStep % 4 === 0) tone(f / 2, 0.9, 'triangle', 0.035);
        musicStep += 1;
      }, 420);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
