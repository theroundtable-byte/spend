// Draws the receipt + certificate onto canvases so what you see is exactly what you download.
const INK = "#0d0d0d", GREEN = "#20e070", PAPER = "#fffef6";

export async function loadFonts() {
  await Promise.all(['400 20px "Space Mono"', '700 20px "Space Mono"', '400 20px "Archivo Black"', '700 20px "Space Grotesk"']
    .map((f) => document.fonts.load(f).catch(() => {})));
}

function rng(seed) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

const JOKES = ["Nothing (large)", "Air, artisanal", "Absolute zilch", "Regret, pre-paid", "Bragging rights (non-transferable)", "Certificate of Nothing",
  "Vibes, unverified", "Thin air (imported)", "Premium void access", "Emotional support receipt", "Dopamine (expired)", "A financial \"why not\"",
  "Fancy nothing fee", "Opportunity cost (assorted)", "Convenience fee for nothing", "Gratuity for the creator", "Hot air, no ice", "Main character energy (loaner)"];

export function buildLines(cents, seed) {
  const r = rng(seed);
  const k = cents < 500 ? 3 : cents < 5000 ? 4 : cents < 50000 ? 5 : 6;
  const pool = JOKES.slice().sort(() => r() - 0.5);
  const names = ["Certificate of Nothing", ...pool.filter((n) => n !== "Certificate of Nothing")].slice(0, k);
  const w = names.map(() => 0.4 + r());
  const sum = w.reduce((a, b) => a + b, 0);
  const parts = w.map((x) => Math.max(1, Math.floor((cents * x) / sum)));
  parts[0] += cents - parts.reduce((a, b) => a + b, 0);       // first line absorbs rounding so lines sum to the total exactly
  return names.map((n, i) => ({ name: n, cents: parts[i] }));
}

export const money = (cents) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtTime = (ts) => new Date(ts).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" });

function leader(g, left, right, x, y, w, font) {
  g.font = font; g.textAlign = "left"; g.fillStyle = INK; g.fillText(left, x, y);
  g.textAlign = "right"; g.fillText(right, x + w, y);
  const a = x + g.measureText(left).width + 10, b = x + w - g.measureText(right).width - 10;
  g.textAlign = "left"; g.fillStyle = "#8a8a80";
  const dw = g.measureText(".").width; const n = Math.floor((b - a) / dw); if (n > 0) g.fillText(".".repeat(n), a, y); g.fillStyle = INK;
}
function wrap(g, text, maxW) {
  const words = text.split(" "), out = []; let line = "";
  for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
function stamp(g, text, x, y, rot, color, fs) {
  g.save(); g.translate(x, y); g.rotate(rot); g.font = `400 ${fs}px "Archivo Black"`; g.textAlign = "center"; g.textBaseline = "middle";
  const lines = text.split("\n"); const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 36, h = lines.length * fs * 1.15 + 22;
  g.lineWidth = 6; g.strokeStyle = color; g.fillStyle = color; g.globalAlpha = 0.85;
  g.strokeRect(-w / 2, -h / 2, w, h); lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.15)); g.restore();
}

export function renderReceipt({ cents, name, ts, id, demo }) {
  const S = 2, W = 720, M = 56, IW = W - M * 2;
  const lines = buildLines(cents, id);
  const H = 640 + lines.length * 52 + (name ? 40 : 0) + (demo ? 70 : 0) + 160;
  const c = document.createElement("canvas"); c.width = (W + 80) * S; c.height = (H + 80) * S;
  const g = c.getContext("2d"); g.scale(S, S);
  g.fillStyle = GREEN; g.fillRect(0, 0, W + 80, H + 80);
  g.translate(40, 40);
  // paper with zigzag top/bottom
  g.save(); g.shadowColor = INK; g.shadowOffsetX = 8; g.shadowOffsetY = 8; g.fillStyle = PAPER; g.beginPath(); g.moveTo(0, 0);
  for (let x = 0; x <= W; x += 20) g.lineTo(x + 10, x % 40 === 0 ? 0 : 0);
  g.lineTo(W, H); for (let x = W; x >= 0; x -= 20) g.lineTo(x - 10, H - ((x / 20) % 2 ? 0 : 14)); g.closePath(); g.fill(); g.restore();
  g.fillStyle = INK; g.textBaseline = "alphabetic";
  let y = 78; g.textAlign = "center";
  g.font = '400 64px "Archivo Black"'; g.fillText("SPEND.", W / 2, y); y += 30;
  g.font = '700 18px "Space Mono"'; g.fillText("THE DEPARTMENT OF NOTHING", W / 2, y); y += 26;
  g.font = '400 16px "Space Mono"'; g.fillText("Official receipt · Not a tax document", W / 2, y); y += 34;
  g.setLineDash([8, 6]); g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); y += 36;
  g.textAlign = "left"; g.font = '400 17px "Space Mono"';
  g.fillText("RECEIPT #" + id, M, y); g.textAlign = "right"; g.fillText("REG 01", W - M, y); y += 28;
  g.textAlign = "left"; g.fillText(fmtTime(ts).toUpperCase(), M, y); y += 28;
  if (name) { g.fillText(("SPENDER: " + name).toUpperCase().slice(0, 40), M, y); y += 28; }
  y += 8; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); y += 40;
  for (const l of lines) { leader(g, l.name.toUpperCase().slice(0, 30), money(l.cents), M, y, IW, '400 19px "Space Mono"'); y += 52; }
  g.beginPath(); g.moveTo(M, y - 20); g.lineTo(W - M, y - 20); g.stroke(); y += 18;
  leader(g, "TAX ON NOTHING", "$0.00", M, y, IW, '400 19px "Space Mono"'); y += 66;
  g.fillStyle = INK; g.font = '400 30px "Archivo Black"'; g.textAlign = "left"; g.fillText("TOTAL", M, y);
  g.textAlign = "right"; g.font = '400 54px "Archivo Black"'; g.fillText(money(cents), W - M, y + 6); y += 56;
  g.textAlign = "left"; g.font = '700 17px "Space Mono"'; g.fillText("ITEMS RECEIVED: 0", M, y); y += 26; g.fillText("REFUNDS: NO.", M, y); y += 26; g.fillText("REGRETS: PENDING", M, y); y += 34;
  g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); g.setLineDash([]); y += 30;
  // barcode
  const r = rng(id + "bar"); let bx = M + 40; g.fillStyle = INK; while (bx < W - M - 40) { const bw = 2 + Math.floor(r() * 5); g.fillRect(bx, y, bw, 70); bx += bw + 2 + Math.floor(r() * 4); }
  y += 92; g.textAlign = "center"; g.font = '400 15px "Space Mono"'; g.fillText("0 0 0 0 0 0 0 0 0 0 0 0", W / 2, y); y += 40;
  g.font = '400 24px "Archivo Black"'; g.fillText("THANK YOU FOR YOUR NOTHING", W / 2, y); y += 30;
  g.font = '400 15px "Space Mono"'; g.fillText("It was a tip. You knew. No refunds.", W / 2, y); y += 28;
  g.fillStyle = "#555"; g.fillText("spend · theroundtable-byte.github.io/spend", W / 2, y);
  stamp(g, "NOTHING\nDELIVERED", W - 150, 250, 0.22, "#d62839", 26);
  if (demo) stamp(g, "DEMO — NO MONEY MOVED", W / 2, y + 60, -0.04, "#1c4fd8", 20);
  return c;
}

export function renderCertificate({ cents, name, ts, id, demo }) {
  const S = 2, W = 1100, H = 780;
  const c = document.createElement("canvas"); c.width = W * S; c.height = H * S;
  const g = c.getContext("2d"); g.scale(S, S);
  g.fillStyle = GREEN; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = INK; g.shadowOffsetX = 10; g.shadowOffsetY = 10; g.fillStyle = PAPER; g.fillRect(40, 40, W - 80, H - 80); g.restore();
  g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(58, 58, W - 116, H - 116); g.lineWidth = 2; g.strokeRect(70, 70, W - 140, H - 140);
  g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.font = '700 20px "Space Mono"'; g.fillText("THE DEPARTMENT OF NOTHING PROUDLY PRESENTS", W / 2, 130);
  g.font = '400 76px "Archivo Black"'; g.fillText("CERTIFICATE", W / 2, 220); g.fillText("OF NOTHING", W / 2, 296);
  g.font = '400 22px "Space Grotesk"'; g.fillText("This certifies that", W / 2, 354);
  const nm = (name || "A Very Generous Anonymous Spender"); let fs = 54;
  g.font = `400 ${fs}px "Archivo Black"`; while (g.measureText(nm).width > W - 260 && fs > 24) { fs -= 2; g.font = `400 ${fs}px "Archivo Black"`; }
  g.fillText(nm, W / 2, 420);
  g.fillStyle = GREEN; g.fillRect(W / 2 - 330, 436, 660, 5); g.fillStyle = INK;
  g.font = '400 22px "Space Grotesk"'; g.fillText("has spent", W / 2, 486);
  g.font = '400 92px "Archivo Black"'; g.fillText(money(cents), W / 2, 580);
  g.font = '400 22px "Space Grotesk"'; g.fillText("on absolutely nothing, and received exactly that.", W / 2, 622);
  g.font = '400 16px "Space Mono"'; g.textAlign = "left"; g.fillText(fmtTime(ts), 110, 664); g.fillText("No. " + id, 110, 688);
  g.textAlign = "right"; g.fillText("Non-refundable · Non-transferable · Non-existent", W - 110, 664);
  g.fillText("spend · theroundtable-byte.github.io/spend", W - 110, 688);
  // seal
  g.save(); g.translate(W - 190, 190); g.rotate(0.2); g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fillStyle = "#d62839"; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '400 20px "Archivo Black"'; g.fillText("100%", 0, -16); g.fillText("NOTHING", 0, 10); g.font = '700 12px "Space Mono"'; g.fillText("OFFICIAL", 0, 38); g.restore();
  if (demo) stamp(g, "DEMO\nNO MONEY MOVED", 230, 500, -0.12, "#1c4fd8", 22);
  return c;
}

export const toBlob = (canvas) => new Promise((res) => canvas.toBlob(res, "image/png"));
