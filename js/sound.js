// Soft sounds, made on the spot with Web Audio (no sound files): a papery tap when a book is set
// down, a little chime (a pentatonic run, longer for a longer harmony) when a harmony forms, a
// bell when a visitor is pleased. Off when the setting is off, and never before a first gesture.
let ctx = null;
let on = true;
export const setSound = (x) => { on = !!x; };
function audio() {
  if (!on) return null;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function note(a, freq, at, dur, gain = 0.06, type = 'sine') {
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at); o.stop(at + dur + 0.05);
}

/** A book set down: a short soft knock of filtered noise. */
export function tap() {
  const a = audio(); if (!a) return;
  const len = Math.floor(a.sampleRate * 0.06);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  const g = a.createGain(); g.gain.value = 0.25;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
/** A harmony formed: a few notes rising, more for a longer one. */
export function chime(length = 3) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + 0.02;
  const k = Math.max(2, Math.min(PENTA.length, length));
  for (let i = 0; i < k; i++) note(a, PENTA[i], t0 + i * 0.075, 0.9, 0.045 - i * 0.003);
}

/** A visitor pleased, a gift: a small bell. */
export function bell() {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + 0.02;
  note(a, 1567.98, t0, 1.6, 0.05, 'triangle');
  note(a, 2093, t0 + 0.12, 1.4, 0.03, 'sine');
}
