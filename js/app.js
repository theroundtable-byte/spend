import * as rain from "./rain.js";
import * as sound from "./sound.js";
import { createData } from "./data.js";
import { loadFonts, renderReceipt, renderCertificate, toBlob, money } from "./receipt.js";

const cfg = Object.assign({ paymentUrl: "", apiUrl: "", siteUrl: location.origin + location.pathname, minAmount: 2, maxAmount: 10000,
  presets: [2, 5, 10, 25, 100, 500, 1000], defaultAmount: 25 }, window.SPEND_CONFIG || {});
const live = !!cfg.paymentUrl;
const data = createData(cfg);
const $ = (id) => document.getElementById(id);
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fmt = (n) => "$" + n.toLocaleString("en-US");
const chipFmt = (n) => (n >= 1000 && n % 1000 === 0 ? "$" + n / 1000 + "K" : fmt(n));
const PENDING = "spend.pending", DONE = "spend.done";

let amount = cfg.defaultAmount, last = null, tab = "receipt", canvases = {};

/* ---------- amount picker ---------- */
const chips = $("chips"), custom = $("custom"), nameIn = $("name"), btn = $("spendBtn");
const otherBox = custom.parentElement;
cfg.presets.forEach((v) => {
  const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.setAttribute("role", "radio"); b.dataset.v = v; b.textContent = chipFmt(v); b.setAttribute("aria-label", fmt(v));
  b.addEventListener("click", () => { custom.value = ""; setAmount(v); }); chips.insertBefore(b, otherBox);
});
function setAmount(v) {
  amount = v;
  const ok = Number.isInteger(v) && v >= cfg.minAmount && v <= cfg.maxAmount;
  chips.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", String(!custom.value && +c.dataset.v === v)));
  otherBox.classList.toggle("on", !!custom.value);
  btn.disabled = !ok; $("btnAmt").textContent = ok ? fmt(v) : "—";
  $("quip").textContent = ok ? "" : (v ? `Between ${fmt(cfg.minAmount)} and ${fmt(cfg.maxAmount)}, please.` : "");
}
custom.addEventListener("input", () => { custom.value = custom.value.replace(/\D/g, ""); setAmount(custom.value ? parseInt(custom.value, 10) : cfg.defaultAmount); if (!custom.value) setAmount(amount); });
nameIn.value = localStorage.getItem("spend.name") || "";
nameIn.addEventListener("input", () => localStorage.setItem("spend.name", nameIn.value));
setAmount(amount);

if (new URLSearchParams(location.search).has("reset")) { data.resetLocal(); localStorage.removeItem("spend.name"); nameIn.value = ""; history.replaceState(null, "", location.pathname); }
/* ---------- copy / mode ---------- */
if (!live) { $("ribbon").hidden = false; $("resetLocal").hidden = false; }
$("fine").textContent = live
  ? "Pressing Spend sends a non-refundable tip to the creator through Stripe. You receive nothing except a receipt and a Certificate of Nothing. No refunds. Please only spend money you'd happily set on fire. Adults only."
  : "DEMO: nothing is charged. When payments are switched on, Spend sends a non-refundable tip to the creator and you receive nothing but a receipt. Adults only.";
$("resetLocal").addEventListener("click", (e) => { e.preventDefault(); data.resetLocal(); refreshStats(); });

/* ---------- stats ---------- */
let shownTotal = 0;
function countTo(el, to) {
  const from = shownTotal; shownTotal = to;
  if (reduced() || from === to) { el.textContent = money(to * 100).replace(/\.00$/, ""); return; }
  const t0 = performance.now(), dur = 1400;
  (function f(t) { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = money(Math.round(from + (to - from) * e) * 100).replace(/\.00$/, ""); if (k < 1) requestAnimationFrame(f); })(t0);
}
async function refreshStats() {
  try {
    const s = await data.stats();
    $("ticker").hidden = false; $("board").hidden = false;
    countTo($("total"), Math.floor(s.totalCents / 100));
    $("totalTag").textContent = s.demo ? "DEMO · THIS BROWSER ONLY" : "";
    $("boardNote").textContent = s.demo ? "SAMPLE DATA — the real leaderboard switches on when payments + backend are connected" : "";
    const ol = $("rows"); ol.textContent = "";
    if (!s.rows.length) { const li = document.createElement("li"); li.className = "empty"; li.textContent = "Nobody has wasted anything yet. Be the first."; ol.appendChild(li); }
    s.rows.forEach((r, i) => {
      const li = document.createElement("li");
      const rank = document.createElement("span"); rank.className = "rank"; rank.textContent = i + 1;
      const who = document.createElement("span"); who.className = "who"; who.textContent = r.name;
      if (r.sample || r.mine) { const t = document.createElement("span"); t.className = "tag"; t.textContent = r.sample ? "SAMPLE" : "YOU · DEMO"; who.appendChild(t); }
      const amt = document.createElement("span"); amt.className = "amt"; amt.textContent = money(r.cents).replace(/\.00$/, "");
      li.append(rank, who, amt); ol.appendChild(li);
    });
  } catch (e) { $("ticker").hidden = true; $("board").hidden = true; }
}
refreshStats(); if (live && cfg.apiUrl) setInterval(refreshStats, 30000);

/* ---------- spending ---------- */
const QUIPS = [[10000, "Absolute. Legend."], [2500, "Somewhere, an accountant just fainted."], [1000, "Your future self has questions."], [500, "That's a lot of nothing."],
  [100, "Bold. Reckless. We respect it."], [25, "Now that's commitment to the bit."], [10, "A respectable amount of nothing."], [0, "A modest, tasteful nothing."]];
const QUIPS_SORTED = QUIPS.slice().sort((a, b) => b[0] - a[0]);
const quip = (a) => (QUIPS_SORTED.find(([m]) => a >= m) || QUIPS_SORTED[QUIPS_SORTED.length - 1])[1];

function makeId(seed) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const src = seed || crypto.getRandomValues(new Uint8Array(6)); for (let i = 0; i < 6; i++) s += a[(typeof src === "string" ? src.charCodeAt((src.length - 1 - i) % src.length) : src[i]) % a.length]; return s; }
function b64url(str) { const bytes = new TextEncoder().encode(str); let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b))); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function payUrl(a, name) {
  const u = new URL(cfg.paymentUrl);
  if (/(^|\.)stripe\.com$/.test(u.hostname)) {
    u.searchParams.set("prefilled_amount", String(a * 100));
    if (name) u.searchParams.set("client_reference_id", "n" + b64url(name));
  }
  return u.toString();
}
function celebrate(a, { teaser = false } = {}) {
  const p = rain.start(a, { reduced: reduced(), scale: teaser ? 0.35 : 1 });
  sound.rainSound(p.count, p.duration);
  if (!reduced() && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(a >= 100 ? [40, 30, 40, 30, 80] : [30]);
  if (a >= 100 && !reduced()) { document.body.classList.add("shake"); setTimeout(() => document.body.classList.remove("shake"), 520); }
  return p;
}
function showToast(a, msg) {
  const t = $("toast"); $("toastAmt").textContent = "-" + fmt(a); $("toastMsg").textContent = msg;
  t.classList.remove("show"); void t.offsetWidth; t.classList.add("show"); clearTimeout(showToast.t); showToast.t = setTimeout(() => t.classList.remove("show"), 2300);
}

function spend() {
  const name = nameIn.value.trim().slice(0, 24);
  if (btn.disabled) return;
  const a = amount;
  sound.unlock();
  if (!live) {
    const p = celebrate(a); showToast(a, quip(a) + " (demo)");
    $("quip").textContent = quip(a);
    data.addLocal(a * 100, name); refreshStats();
    last = { cents: a * 100, name, ts: Date.now(), id: makeId(), demo: true };
    setTimeout(() => openReceipt(last), Math.min(1600, p.duration * 600));
    return;
  }
  localStorage.setItem(PENDING, JSON.stringify({ amount: a, name, ts: Date.now() }));
  celebrate(a, { teaser: true }); showToast(a, "Opening checkout…");
  btn.disabled = true; $("btnAmt").textContent = "…";
  setTimeout(() => { location.href = payUrl(a, name); }, 950);
}
btn.addEventListener("click", spend);
window.addEventListener("pageshow", (e) => { if (e.persisted) setAmount(amount); });

/* ---------- returning from Stripe ---------- */
async function handleReturn() {
  const q = new URLSearchParams(location.search);
  if (!q.has("paid")) return;
  const sid = q.get("session_id") || "";
  history.replaceState(null, "", location.pathname);
  const done = JSON.parse(localStorage.getItem(DONE) || "[]");
  if (sid && done.includes(sid)) return;
  let pending = null; try { pending = JSON.parse(localStorage.getItem(PENDING)); } catch {}
  let info = null;
  if (sid && cfg.apiUrl) {
    $("quip").textContent = "Confirming your nothing…";
    for (let i = 0; i < 6 && !info; i++) { try { info = await data.receipt(sid); } catch {} if (!info) await new Promise((r) => setTimeout(r, 1500)); }
  }
  let cents = info ? info.amount_cents : pending ? pending.amount * 100 : 0;
  const name = info ? (info.name || "") : pending ? pending.name : "";
  if (!cents) { $("quip").textContent = "Payment received — thank you! Your nothing is on its way. (We couldn't read the amount to rain it.)"; return; }
  localStorage.removeItem(PENDING); if (sid) localStorage.setItem(DONE, JSON.stringify(done.concat(sid).slice(-20)));
  const a = Math.max(1, Math.round(cents / 100)); $("quip").textContent = quip(a);
  const p = celebrate(a); showToast(a, "Payment received. Thank you!");
  last = { cents, name, ts: info && info.ts ? info.ts : Date.now(), id: makeId(sid || undefined), demo: false };
  setTimeout(() => openReceipt(last), Math.min(1600, p.duration * 600));
  setTimeout(refreshStats, 4000);
}

/* ---------- receipt overlay ---------- */
const ov = $("overlay"), img = $("shotImg");
async function openReceipt(r) {
  await loadFonts();
  canvases = { receipt: renderReceipt(r), cert: renderCertificate(r) };
  setTab("receipt"); ov.hidden = false; $("closeBtn").focus({ preventScroll: true });
}
function setTab(t) {
  tab = t; const c = canvases[t];
  img.src = c.toDataURL("image/png"); img.alt = t === "receipt" ? "Receipt for nothing" : "Certificate of Nothing";
  $("tabReceipt").setAttribute("aria-selected", String(t === "receipt")); $("tabCert").setAttribute("aria-selected", String(t === "cert"));
  $("ovTitle").textContent = t === "receipt" ? "Your receipt for nothing" : "Your Certificate of Nothing";
}
$("tabReceipt").addEventListener("click", () => setTab("receipt"));
$("tabCert").addEventListener("click", () => setTab("cert"));
const close = () => { ov.hidden = true; btn.focus({ preventScroll: true }); };
$("closeBtn").addEventListener("click", close); $("againBtn").addEventListener("click", close);
ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !ov.hidden) close(); });
const fileName = () => `spend-${tab === "receipt" ? "receipt" : "certificate"}-${last.id}.png`;
$("dlBtn").addEventListener("click", async () => {
  const blob = await toBlob(canvases[tab]); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fileName();
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); $("shareHint").textContent = "Saved. Now post it.";
});
$("shareBtn").addEventListener("click", async () => {
  const text = `I just spent ${fmt(Math.round(last.cents / 100))} on absolutely nothing. 💸`;
  const blob = await toBlob(canvases[tab]); const file = new File([blob], fileName(), { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text, url: cfg.siteUrl });
    else if (navigator.share) await navigator.share({ text, url: cfg.siteUrl });
    else { await navigator.clipboard.writeText(`${text} ${cfg.siteUrl}`); $("shareHint").textContent = "Copied caption + link. Download the image to attach it."; }
  } catch (e) { if (e.name !== "AbortError") $("shareHint").textContent = "Couldn't share — use Download instead."; }
});

/* ---------- sound toggle ---------- */
const sb = $("soundBtn");
function paintSound() { const on = sound.isOn(); sb.textContent = on ? "🔊" : "🔇"; sb.setAttribute("aria-pressed", String(on)); sb.setAttribute("aria-label", on ? "Sound on" : "Sound off"); }
sb.addEventListener("click", () => { sound.setOn(!sound.isOn()); sound.unlock(); paintSound(); }); paintSound();

loadFonts().then(handleReturn);
