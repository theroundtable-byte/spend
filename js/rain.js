// Money rain: canvas + requestAnimationFrame. Count/denominations scale with the amount.
const BILLS = [
  { v: 1,   c: "#b4e0ab", d: "#4d8c49" },
  { v: 5,   c: "#d6c4f0", d: "#7452a8" },
  { v: 10,  c: "#f8d99b", d: "#b9822a" },
  { v: 20,  c: "#a6e8d2", d: "#25967a" },
  { v: 50,  c: "#fbbcbc", d: "#bd4646" },
  { v: 100, c: "#aedaf8", d: "#336fb5" }
];
const canvas = document.getElementById("rain");
const ctx = canvas.getContext("2d");
let W = 0, H = 0, DPR = 1, items = [], running = false, last = 0, sprites = null, clock = 0, spriteKey = "";
const rnd = (a, b) => a + Math.random() * (b - a);

function size() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener("resize", size);
size();

function maxItems() {
  const coarse = window.matchMedia("(pointer:coarse)").matches || W < 640;
  return coarse ? 340 : 650;
}
const unit = () => Math.max(0.62, Math.min(1.15, W / 900)); // bill scale by viewport

function mk(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR);
  const g = c.getContext("2d"); g.scale(DPR, DPR); draw(g, w, h);
  return c;
}
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function buildSprites() {
  const key = String(DPR); if (sprites && spriteKey === key) return; spriteKey = key;
  sprites = { bills: [], coins: [] };
  const BW = 104, BH = 48;
  for (const b of BILLS) {
    const front = mk(BW, BH, (g) => {
      rr(g, 1.5, 1.5, BW - 3, BH - 3, 6); g.fillStyle = b.c; g.fill(); g.lineWidth = 3; g.strokeStyle = "#0d0d0d"; g.stroke();
      rr(g, 7, 7, BW - 14, BH - 14, 4); g.lineWidth = 1.6; g.strokeStyle = b.d; g.stroke();
      g.beginPath(); g.ellipse(BW / 2, BH / 2, 17, 15, 0, 0, 7); g.fillStyle = "rgba(255,255,255,.55)"; g.fill(); g.lineWidth = 2; g.strokeStyle = b.d; g.stroke();
      g.fillStyle = "#0d0d0d"; g.font = "700 17px 'Archivo Black', 'Space Grotesk', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("$" + b.v, BW / 2, BH / 2 + 1);
      g.font = "700 9px 'Space Mono', monospace"; g.fillStyle = b.d;
      g.fillText(b.v, 17, 15); g.fillText(b.v, BW - 17, BH - 14);
    });
    const back = mk(BW, BH, (g) => {
      rr(g, 1.5, 1.5, BW - 3, BH - 3, 6); g.fillStyle = b.d; g.fill(); g.lineWidth = 3; g.strokeStyle = "#0d0d0d"; g.stroke();
      rr(g, 7, 7, BW - 14, BH - 14, 4); g.lineWidth = 1.6; g.strokeStyle = "rgba(255,255,255,.55)"; g.stroke();
      g.beginPath(); g.ellipse(BW / 2, BH / 2, 15, 13, 0, 0, 7); g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.7)"; g.stroke();
      g.beginPath(); g.arc(BW / 2, BH / 2, 4, 0, 7); g.fillStyle = "rgba(255,255,255,.8)"; g.fill();
    });
    sprites.bills.push({ v: b.v, front, back, w: BW, h: BH });
  }
  const coin = (S, fill, edge, label, fs) => {
    const s = mk(S, S, (g) => {
      g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = "#0d0d0d"; g.stroke();
      g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 7, 0, 7); g.lineWidth = 1.6; g.strokeStyle = edge; g.stroke();
      g.fillStyle = "#0d0d0d"; g.font = `700 ${fs}px 'Archivo Black', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, S / 2, S / 2 + 1);
    });
    return { w: S, h: S, front: s, back: s, coin: true };
  };
  sprites.coins = [
    { v: 1, ...coin(36, "#ffd23f", "#b8860b", "$", 18) },
    { v: .25, ...coin(30, "#dfe3ea", "#8a93a3", "25", 11) }
  ];
}

export function plan(amount) {
  const n = Math.round(4 * Math.pow(amount, 0.55));
  const duration = Math.max(2.2, Math.min(8, 1.8 + 1.5 * Math.log10(Math.max(1, amount))));
  return { count: n, duration };
}

function pickBill(avg) {
  const lo = avg / 6, hi = Math.max(1, avg * 6);
  const ws = sprites.bills.map((b) => (b.v > hi ? 0 : (b.v < lo ? 0.15 : 1) * Math.pow(b.v, -0.2)));
  let t = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) { t -= ws[i]; if (t <= 0) return sprites.bills[i]; }
  return sprites.bills[0];
}

export function start(amount, { reduced = false, scale = 1 } = {}) {
  buildSprites(); size();
  const p = plan(amount);
  let n = Math.round(p.count * scale);
  const cap = maxItems();
  const room = Math.max(0, cap * 1.25 - items.length);
  n = Math.min(n, cap, room);
  if (reduced) { staticFade(Math.min(n, 18)); return p; }
  const avg = amount / Math.max(1, p.count);
  const coinShare = avg < 1 ? 0.5 : 0.2;
  const u = unit(), speed = Math.max(0.85, Math.min(1.4, H / 800));
  const t0 = clock;
  for (let i = 0; i < n; i++) {
    const isCoin = Math.random() < coinShare;
    const s = isCoin ? sprites.coins[Math.random() < 0.7 ? 0 : 1] : pickBill(avg);
    const depth = rnd(0.7, 1.25);
    items.push({
      s, sc: depth * u, x0: rnd(-20, W + 20), y: -s.h * 2,
      at: t0 + p.duration * Math.pow(Math.random(), 1.25) + rnd(0, 0.12),
      vy: rnd(60, 220) * speed, vt: rnd(300, 560) * speed * (0.8 + depth * 0.3),
      amp: rnd(10, 46), sw: rnd(1.2, 3), ph: rnd(0, 6.28),
      rot: rnd(-1, 1), rs: rnd(1, 2.6), rph: rnd(0, 6.28), rv: rnd(-2.5, 2.5) * (isCoin ? 1.5 : .4),
      fp: rnd(0, 6.28), fs: rnd(3, 8), age: 0, on: false
    });
  }
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  return p;
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  let alive = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (clock < it.at) { alive++; continue; }
    it.age += dt;
    it.vy = Math.min(it.vt, it.vy + 900 * dt);
    it.y += it.vy * dt;
    if (it.y - it.s.h * 2 > H) { items[i] = items[items.length - 1]; items.pop(); continue; }
    alive++;
    const x = it.x0 + Math.sin(it.age * it.sw + it.ph) * it.amp;
    let r, cosr, sinr;
    if (it.s.coin) { r = it.rot + it.age * it.rv; } else { r = it.rot * 0.5 + Math.sin(it.age * it.rs + it.rph) * 0.7; }
    cosr = Math.cos(r); sinr = Math.sin(r);
    const f = Math.cos(it.fp + it.age * it.fs);
    const k = it.sc * DPR;
    let a, b, c, d;
    if (it.s.coin) { a = cosr * f; b = sinr * f; c = -sinr; d = cosr; }
    else { a = cosr; b = sinr; c = -sinr * f; d = cosr * f; }
    ctx.setTransform(a * k, b * k, c * k, d * k, x * DPR, it.y * DPR);
    const img = f < 0 ? it.s.back : it.s.front;
    ctx.drawImage(img, -it.s.w / 2, -it.s.h / 2, it.s.w, it.s.h);
  }
  if (alive) requestAnimationFrame(tick);
  else { running = false; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
}

// prefers-reduced-motion: no movement. A still scatter of bills fades in and out.
let fadeTimer;
function staticFade(n) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const u = unit() * 1.1;
  for (let i = 0; i < n; i++) {
    const s = i % 4 === 3 ? sprites.coins[0] : sprites.bills[i % sprites.bills.length];
    const r = rnd(-0.5, 0.5), k = u * DPR;
    ctx.setTransform(Math.cos(r) * k, Math.sin(r) * k, -Math.sin(r) * k, Math.cos(r) * k, ((i + .5) / n) * W * DPR, rnd(0.1, 0.5) * H * DPR);
    ctx.drawImage(s.front, -s.w / 2, -s.h / 2, s.w, s.h);
  }
  canvas.style.transition = "opacity .5s"; canvas.style.opacity = "1";
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => { canvas.style.opacity = "0"; fadeTimer = setTimeout(() => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.style.opacity = ""; canvas.style.transition = ""; }, 600); }, 1800);
}

export const activeCount = () => items.length;
