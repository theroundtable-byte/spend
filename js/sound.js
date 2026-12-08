// Tiny synthesized coin sounds (WebAudio, no files). Muted state persists.
let ac = null;
let on = localStorage.getItem("spend.sound") !== "off";
export const isOn = () => on;
export function setOn(v) { on = v; localStorage.setItem("spend.sound", v ? "on" : "off"); }
export function unlock() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // never start audio without a tap
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { ac = null; }
}
function tone(t, f, dur, vol, type = "triangle") {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
export function rainSound(count, duration) {
  if (!on || !ac) return;
  const t0 = ac.currentTime + 0.01;
  tone(t0, 1568, 0.18, 0.12); tone(t0 + 0.09, 2349, 0.4, 0.12);          // ka-ching
  const notes = [2093, 2637, 3136, 3520, 4186];
  const n = Math.min(70, 6 + Math.round(count / 3));
  for (let i = 0; i < n; i++) tone(t0 + 0.25 + Math.pow(Math.random(), 1.2) * duration, notes[(Math.random() * notes.length) | 0] * (0.97 + Math.random() * 0.06), 0.16, 0.025 + Math.random() * 0.03, "sine");
}
