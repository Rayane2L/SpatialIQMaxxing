/**
 * Synthesised UI / vehicle sounds — no external assets, sub-10 ms latency.
 * Every sound is short, dry and band-limited: "surgical" feedback, not arcade.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const setSoundEnabled = (on: boolean) => {
  enabled = on;
};

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(freq: number, dur: number, peak: number, type: OscillatorType = 'sine', at = 0) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  env(g, t, peak, 0.004, dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, peak: number, filterFreq: number, q = 0.8, type: BiquadFilterType = 'lowpass') {
  const c = ac();
  if (!c || !master) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = filterFreq;
  f.Q.value = q;
  const g = c.createGain();
  env(g, t, peak, 0.002, dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.05);
}

export const sfx = {
  /** Steering detent tick every 15° of wheel. */
  tick: () => noise(0.018, 0.08, 4200, 2, 'bandpass'),
  gear: () => {
    noise(0.06, 0.35, 900, 1.2);
    tone(110, 0.08, 0.12, 'triangle');
  },
  denied: () => {
    tone(180, 0.07, 0.12, 'square');
    tone(150, 0.09, 0.1, 'square', 0.08);
  },
  impact: (strength: number) => {
    noise(0.22, 0.6 * strength + 0.2, 600, 0.7);
    tone(62, 0.25, 0.35 * strength + 0.1, 'sine');
  },
  maneuver: () => tone(660, 0.05, 0.05, 'sine'),
  proximity: (urgent: boolean) => tone(urgent ? 1760 : 1480, 0.06, 0.09, 'sine'),
  success: () => {
    tone(880, 0.18, 0.12, 'sine');
    tone(1320, 0.28, 0.1, 'sine', 0.11);
  },
  fail: () => {
    tone(220, 0.22, 0.12, 'triangle');
    tone(164.8, 0.3, 0.1, 'triangle', 0.12);
  },
  ui: () => noise(0.025, 0.06, 2600, 1.5, 'bandpass'),
};

/**
 * Parking-sensor beeper: period shortens with clearance, continuous tone under 25 cm.
 * Call every frame with current clearance (m) or null.
 */
export function createProximityBeeper() {
  let last = 0;
  return (clearance: number | null, now: number, active: boolean) => {
    if (!active || clearance === null || clearance > 1.2) return;
    const period = clearance < 0.25 ? 0.07 : 0.08 + (clearance - 0.25) * 0.55;
    if (now - last >= period) {
      last = now;
      sfx.proximity(clearance < 0.25);
    }
  };
}
