// SMARTINFRA — app logic (ELP 3: campus-only sign-in + shared live database)
import CFG from "./config.js";
import * as FB from "./firebase.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, c = "") => '<svg class="i ' + c + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
const MIN = 6e4, HR = 36e5, DAY = 864e5, now = () => Date.now();
const DOMAIN = String(CFG.allowedDomain || "").toLowerCase();

const CATS = {
  "Electrical": { c: "#d97a00", ic: "zap", dept: "Electrical", sug: ["Fan not working", "Light not working", "Power socket damaged", "Projector not working"], crew: 2, parts: ["Fan capacitor", "LED tube 20W"] },
  "Plumbing": { c: "#1a7fd1", ic: "droplet", dept: "Plumbing", sug: ["Tap leaking", "Flush not working", "Water cooler not cooling", "Drain blocked"], crew: 1, parts: ["Tap cartridge", "PVC pipe ½\""] },
  "Wi-Fi": { c: "#7048e8", ic: "wifi", dept: "IT Services", sug: ["Wi-Fi keeps disconnecting", "No network in lab", "Very slow internet", "Access point offline"], crew: 1, parts: ["Access point", "Cat6 patch cable"] },
  "Cleanliness": { c: "#0f9d7a", ic: "sparkles", dept: "Housekeeping", sug: ["Washroom needs cleaning", "Dustbin overflowing", "Spill in corridor", "Pest problem"], crew: 2, parts: ["Cleaning kit", "Garbage bags"] },
  "Furniture": { c: "#a0612b", ic: "armchair", dept: "Carpentry", sug: ["Broken chair", "Desk damaged", "Door not closing", "Window latch broken"], crew: 1, parts: ["Chair seat panel", "Door hinge set"] },
  "Safety": { c: "#d93a3a", ic: "shield", dept: "Safety & Security", sug: ["Loose handrail", "Fire extinguisher expired", "Exposed wiring", "Broken glass"], crew: 2, parts: ["Fire extinguisher 4 kg", "Safety tape"] }
};
const catOf = (c) => CATS[c] || CATS.Electrical;
const STC = { Submitted: "s-sub", Assigned: "s-asg", "In progress": "s-prog", Resolved: "s-res", Closed: "s-clo" };
const OPEN = (s) => s === "Submitted" || s === "Assigned" || s === "In progress";
const SLA = (it) => it.urgent ? 6 * HR : 48 * HR;

let me = null, staff = false, viewAs = "student", view = "home", items = [], notes = [], unsubs = [], errShown = false;
const newW = () => ({ step: 1, cat: "", title: "", b: "", f: "", r: "", desc: "", urgent: false, photo: "", video: "", viaQr: false, done: "" });
let W = newW(), D = null, qMine = "", tabMine = "all", qTask = "", catTask = "", selB = "", nf = "all", amode = "in", pending = null;
const scan = { stream: null, timer: 0, on: false, from: "" };

/* ---------- helpers ---------- */
const find = (id) => items.find((i) => i.id === id);
const isMine = (it) => me && it.reporterEmail === me.email;
const locS = (it) => [it.b, it.f, it.r].filter(Boolean).join(" · ");
const lastT = (it) => (it.ev && it.ev.length ? it.ev[it.ev.length - 1].t : it.at);
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function T(t) {
  const d = new Date(t), y = new Date(); y.setDate(y.getDate() - 1);
  const tm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (sameDay(d, now())) return "Today, " + tm; if (sameDay(d, y)) return "Yesterday, " + tm;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + tm;
}
function ago(t) { const d = now() - t; if (d < MIN) return "just now"; if (d < HR) return Math.round(d / MIN) + " min ago"; if (d < DAY) return Math.round(d / HR) + " h ago"; if (d < 2 * DAY) return "yesterday"; return Math.round(d / DAY) + " days ago"; }
function dShort(ms) { if (ms < HR) return Math.max(1, Math.round(ms / MIN)) + " min"; if (ms < 2 * DAY) return Math.round(ms / HR) + " h"; return Math.round(ms / DAY) + " days"; }
function dur(ms) { if (ms < HR) return Math.max(1, Math.round(ms / MIN)) + " min"; if (ms < 2 * DAY) return Math.round(ms / HR) + " h"; return (ms / DAY).toFixed(1) + " days"; }
function greet() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
const today = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const pill = (s) => '<span class="pill ' + (STC[s] || "s-sub") + '">' + esc(s) + "</span>";
const prio = (it) => it.urgent ? '<span class="prio u">Urgent</span>' : '<span class="prio n">Normal</span>';
function due(it) { if (!OPEN(it.status)) return ""; const r = it.at + SLA(it) - now(); return r < 0 ? '<span class="due late">' + ic("clock") + "Overdue by " + dShort(-r) + "</span>" : '<span class="due">' + ic("clock") + "Due in " + dShort(r) + "</span>"; }
const catl = (c) => '<span class="catl" style="--c:' + catOf(c).c + '">' + ic(catOf(c).ic) + esc(c) + "</span>";
const cic = (c) => '<span class="cic" style="--c:' + catOf(c).c + '">' + ic(catOf(c).ic) + "</span>";
const kpi = (i, tone, v, l) => '<div class="card kpi"><span class="ki t-' + tone + '">' + ic(i) + "</span><div><b>" + v + "</b><span>" + l + "</span></div></div>";
const empty = (i, h, s) => '<div class="empty">' + ic(i) + "<b>" + h + "</b>" + s + "</div>";
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const match = (it, q) => { q = norm(q); return !q || norm(it.id + it.title + locS(it) + it.cat + catOf(it.cat).dept + (it.rep || "")).includes(q); };
const byPrio = (a, b) => (b.urgent - a.urgent) || ((a.at + SLA(a)) - (b.at + SLA(b)));
const allowed = (e) => /^[^@\s]+@[^@\s]+$/.test(e) && e.endsWith("@" + DOMAIN);
function nameFrom(email, dn) {
  if (dn) return dn;
  const parts = email.split("@")[0].split(/[._-]+/).filter(Boolean);
  return parts.map((p) => /^\d/.test(p) ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)).join(" ") || email;
}
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "U";
const myNotes = () => notes.filter((n) => (viewAs === "worker" ? n.to === "staff" : n.to === me.email)).sort((a, b) => b.t - a.t);
function toast(m, i) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = ic(i || "check") + "<span>" + esc(m) + "</span>"; $("#toasts").appendChild(t); setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, 3200); }
const fire = (el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
const ERR = {
  "auth/invalid-credential": "Email or password is incorrect.", "auth/invalid-login-credentials": "Email or password is incorrect.", "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "No account with this email yet — choose “Create account”.", "auth/email-already-in-use": "An account with this email already exists — sign in instead.",
  "auth/weak-password": "Choose a stronger password (at least 6 characters).", "auth/invalid-email": "That email address doesn’t look right.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.", "auth/network-request-failed": "No internet connection. Check your network and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed before it finished.", "auth/cancelled-popup-request": "Google sign-in was cancelled.", "auth/popup-blocked": "Your browser blocked the Google pop-up. Allow pop-ups and try again.",
  "auth/unauthorized-domain": "This website address isn’t approved in Firebase yet (Authentication → Settings → Authorized domains).",
  "auth/operation-not-allowed": "This sign-in method is turned off in Firebase (Authentication → Sign-in method).", "auth/quota-exceeded": "Firebase’s daily email limit was reached. Try again later.",
  "permission-denied": "The database refused access. Sign in with your Woxsen email and check that the Firestore rules are published.", "unavailable": "Can’t reach the database right now. Check your internet.",
  "app/not-configured": "Firebase isn’t connected yet — fill in config.js (see the setup guide)."
};
const friendly = (e) => (e && ERR[e.code]) || (e && e.message && !/^Firebase:/.test(e.message) ? e.message : "") || "Something went wrong. Please try again.";
async function run(el, fn) {
  if (el) { el.disabled = true; el.classList.add("busy"); }
  try { await fn(); } catch (e) { console.error(e); toast(friendly(e), "alert"); }
  finally { if (el && el.isConnected) { el.disabled = false; el.classList.remove("busy"); } }
}
function qrCellsFor(code) { if (!window.SmartQR) return ""; return '<path d="' + window.SmartQR.svgPath(window.SmartQR.matrix(code, "M"), 0, 0, 1) + '"/>'; }

/* ---------- QR links (?loc=CODE or ?b=&f=&r=) ---------- */
function locFromParams(p) {
  const c = p.get("loc");
  if (c && CFG.qrLocations && CFG.qrLocations[c]) return { ...CFG.qrLocations[c], code: c };
  if (p.get("b")) return { b: p.get("b").slice(0, 60), f: (p.get("f") || "").slice(0, 40), r: (p.get("r") || "").slice(0, 60), code: "" };
  return null;
}
function locFromText(t) {
  try { return locFromParams(new URL(t).searchParams); }
  catch (e) { return CFG.qrLocations && CFG.qrLocations[t] ? { ...CFG.qrLocations[t], code: t } : null; }
}
function parsePending() {
  const p = new URLSearchParams(location.search);
  let loc = locFromParams(p);
  if (loc) {
    try { localStorage.setItem("si-loc", JSON.stringify({ ...loc, t: now() })); } catch (e) { }
    history.replaceState(null, "", location.pathname);
  } else {
    try { const s = JSON.parse(localStorage.getItem("si-loc") || "null"); if (s && now() - s.t < 30 * MIN) loc = s; else localStorage.removeItem("si-loc"); } catch (e) { }
  }
  return loc;
}
function clearPending() { pending = null; try { localStorage.removeItem("si-loc"); } catch (e) { } $("#qrHint").classList.add("hide"); }

/* ---------- sign in ---------- */
function showBoot(on) { $("#boot").classList.toggle("hide", !on); }
function showLogin() {
  showBoot(false); closeL(); $("#app").classList.add("hide"); $("#login").classList.remove("hide");
  $("#authForm").classList.remove("hide"); $("#verifyCard").classList.add("hide");
}
function showVerify(email) {
  showBoot(false); $("#app").classList.add("hide"); $("#login").classList.remove("hide");
  $("#authForm").classList.add("hide"); $("#verifyCard").classList.remove("hide"); $("#vEmail").textContent = email;
  $("#verr").classList.add("hide"); $("#vok").classList.add("hide");
}
const msg = (id, html) => { const x = $(id); x.innerHTML = html; x.classList.remove("hide"); };
const lerr = (m) => { $("#lok").classList.add("hide"); msg("#lerr", ic("alert") + "<span>" + esc(m) + "</span>"); };
const lok = (m) => { $("#lerr").classList.add("hide"); msg("#lok", ic("check") + "<span>" + esc(m) + "</span>"); };
function setMode(m) {
  amode = m;
  $("#segIn").setAttribute("aria-pressed", m === "in"); $("#segUp").setAttribute("aria-pressed", m === "up");
  $("#aTitle").textContent = m === "in" ? "Welcome back" : "Create your account";
  $("#aSub").textContent = m === "in" ? "Sign in with your Woxsen email to report and track campus maintenance." : "Use your Woxsen email and choose a password.";
  $("#lbtnT").textContent = m === "in" ? "Sign in" : "Create account";
  $("#lpw").setAttribute("autocomplete", m === "in" ? "current-password" : "new-password");
  $("#lpw").placeholder = m === "in" ? "Enter your password" : "At least 6 characters";
  $("#forgotBtn").classList.toggle("hide", m !== "in");
  $("#lerr").classList.add("hide"); $("#lok").classList.add("hide");
}
$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#lem").value.trim().toLowerCase(), pw = $("#lpw").value;
  if (!FB.configured) return lerr(ERR["app/not-configured"]);
  if (!allowed(email)) return lerr("Use your Woxsen email — it must end with @" + DOMAIN + ".");
  if (pw.length < 6) return lerr("Password must be at least 6 characters.");
  const b = $("#lbtn"); b.disabled = true; b.classList.add("busy");
  try { if (amode === "up") await FB.signUp(email, pw); else await FB.signIn(email, pw); }
  catch (x) { lerr(friendly(x)); }
  finally { b.disabled = false; b.classList.remove("busy"); }
});
$("#lpw").addEventListener("keyup", (e) => { $("#caps").classList.toggle("hide", !(e.getModifierState && e.getModifierState("CapsLock"))); });

async function handleUser(u) {
  if (!u) { teardown(); me = null; showLogin(); return; }
  if (!allowed(u.email)) { await FB.logout(); showLogin(); lerr("Only @" + DOMAIN + " accounts can use SMARTINFRA. " + u.email + " is not allowed."); return; }
  await enter(u);
}
async function enter(u) {
  if (me && me.email === u.email && !$("#app").classList.contains("hide")) return;
  me = { email: u.email, name: nameFrom(u.email, u.name) }; me.ini = initials(me.name);
  staff = false;
  try { staff = await FB.isStaff(me.email); } catch (e) { console.warn(e); }
  viewAs = staff && !pending ? "worker" : "student";
  showBoot(false); $("#login").classList.add("hide"); $("#app").classList.remove("hide");
  $("#meName").textContent = me.name; $("#meAv").textContent = me.ini; $("#tbAv").textContent = me.ini;
  $("#swv").classList.toggle("hide", !staff);
  subscribe(); applyRoleChrome();
  if (pending) applyPending(); else go(viewAs === "worker" ? "overview" : "home");
}
function applyRoleChrome() {
  const w = viewAs === "worker";
  $("#meMeta").textContent = w ? "Maintenance staff" : me.email;
  $("#meAv").classList.toggle("w", w); $("#tbAv").classList.toggle("w", w);
  $("#portal").textContent = w ? "Maintenance portal" : "Student portal";
  $("#swvT").textContent = w ? "Switch to student view" : "Switch to staff view";
}
function applyPending() {
  const p = pending; clearPending();
  W = newW(); W.b = p.b; W.f = p.f; W.r = p.r; W.viaQr = true;
  view = "report"; renderNav(); renderView(); window.scrollTo(0, 0);
  toast("Location from QR: " + [p.b, p.f, p.r].filter(Boolean).join(" · "), "pin");
}
function subscribe() {
  teardown(); errShown = false;
  const onErr = (e) => { console.error(e); if (!errShown) { errShown = true; toast(friendly(e), "alert"); } };
  const nb = {};
  const merge = () => { notes = [].concat(...Object.values(nb)); soft(); };
  unsubs.push(FB.watchComplaints(me.email, staff, (list) => { items = list.sort((a, b) => b.at - a.at); soft(); }, onErr));
  unsubs.push(FB.watchNotes(me.email, (l) => { nb.me = l; merge(); }, onErr));
  if (staff) unsubs.push(FB.watchNotes("staff", (l) => { nb.staff = l; merge(); }, onErr));
}
function teardown() { unsubs.forEach((f) => { try { f(); } catch (e) { } }); unsubs = []; items = []; notes = []; }
async function logout() { closeL(); closeNP(); document.body.classList.remove("nav-open"); teardown(); W = newW(); await FB.logout(); }

/* ---------- shell ---------- */
const TITLES = {
  home: () => ["Dashboard", today()], report: () => ["Report an issue", "It takes less than a minute"], mine: () => ["My complaints", "Every complaint you have raised, with its live status"],
  notif: () => ["Notifications", viewAs === "worker" ? "Updates for the maintenance team" : "Updates about your complaints"], overview: () => ["Overview", today()],
  tasks: () => ["Task board", "Every complaint routed to the maintenance team"], buildings: () => ["Buildings", "Open issues by building, updated live"]
};
function renderNav() {
  if (!me) return;
  const unread = myNotes().filter((n) => !n.read).length;
  const list = viewAs === "student"
    ? [["home", "Dashboard", "home"], ["report", "Report an issue", "plus"], ["mine", "My complaints", "clipboard", items.filter((i) => isMine(i) && i.status !== "Closed").length], ["notif", "Notifications", "bell", unread]]
    : [["overview", "Overview", "grid"], ["tasks", "Task board", "wrench", items.filter((i) => OPEN(i.status)).length], ["buildings", "Buildings", "map"], ["notif", "Notifications", "bell", unread]];
  $("#nav").innerHTML = list.map(([k, l, i, n]) => '<button data-x="go" data-v="' + k + '"' + (view === k ? ' aria-current="page"' : "") + ">" + ic(i) + "<span>" + l + "</span>" + (n ? '<em class="cnt">' + n + "</em>" : "") + "</button>").join("");
  $("#bellDot").classList.toggle("hide", !unread);
}
function go(v) { if (v === "report" && W.step === 5) W = newW(); view = v; closeNP(); document.body.classList.remove("nav-open"); renderNav(); renderView(); window.scrollTo(0, 0); }
function renderView() {
  const [t, s] = (TITLES[view] || TITLES.home)(); $("#tbT").textContent = t; $("#tbS").textContent = s;
  $("#tbCta").classList.toggle("hide", viewAs !== "student" || view === "report");
  $("#view").innerHTML = (V[view] || V.home)();
}
function soft() {
  if (!me || $("#app").classList.contains("hide")) return;
  renderNav(); if (!$("#np").classList.contains("hide")) renderNP();
  const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  const inView = typing && $("#view").contains(a);
  if (view === "report") { /* never interrupt the form */ }
  else if (inView && view === "mine" && $("#mineList")) $("#mineList").innerHTML = mineList();
  else if (inView && view === "tasks" && $("#board")) $("#board").innerHTML = board();
  else renderView();
  if (D && find(D.id) && !(typing && $("#layer").contains(a))) renderD();
}
function renderNP() {
  const L = myNotes().slice(0, 6);
  $("#np").innerHTML = '<header><b>Notifications</b><button class="link" data-x="readall">Mark all as read</button></header><div class="nl">' + (L.map(nItem).join("") || '<div class="empty">You are all caught up.</div>') + '</div><footer><button class="link" data-x="go" data-v="notif">View all notifications</button></footer>';
}
function closeNP() { $("#np").classList.add("hide"); }
function closeL() { stopScan(); $("#layer").innerHTML = ""; D = null; document.body.style.overflow = ""; }
function openLayer(html) { $("#layer").innerHTML = html; document.body.style.overflow = "hidden"; const c = $("#layer .ib[data-x=closeL]"); if (c) c.focus(); }
const nItem = (n) => '<button class="nitem ' + (n.read ? "" : "unread") + '" data-x="nopen" data-v="' + esc(n.k) + '"><span class="ni t-' + esc(n.tone || "blue") + '">' + ic(n.ic || "bell") + '</span><span><span class="nm">' + esc(n.m) + "</span><small>" + T(n.t) + "</small></span></button>";
const row = (it, right) => '<button class="crow" data-x="open" data-v="' + esc(it.id) + '">' + cic(it.cat) + '<span class="ct"><b>' + esc(it.title) + "</b><small>" + esc(it.id) + " · " + esc(locS(it)) + '</small></span><span class="rt">' + (right || pill(it.status) + '<span class="tm">' + ago(lastT(it)) + "</span>") + "</span></button>";

/* ---------- views ---------- */
const HERO_ART = () => '<svg class="art" viewBox="0 0 220 160" aria-hidden="true"><rect x="14" y="14" width="100" height="140" rx="6" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.22)"/><circle cx="100" cy="92" r="4" fill="rgba(255,255,255,.45)"/><rect x="36" y="36" width="56" height="66" rx="7" fill="#fff"/><g fill="#0b1f44" transform="translate(42 42) scale(2.1)">' + qrCellsFor("SMARTINFRA") + '</g><g transform="translate(124 22) rotate(7)"><rect width="76" height="128" rx="14" fill="#0b1f44" stroke="rgba(255,255,255,.55)" stroke-width="2"/><rect x="7" y="12" width="62" height="96" rx="8" fill="#16348a"/><path d="M16 30v-8h8M52 22h8v8M60 90v8h-8M24 98h-8v-8" fill="none" stroke="#22b8e6" stroke-width="2.5" stroke-linecap="round"/><rect x="26" y="40" width="24" height="24" rx="2" fill="#fff" opacity=".9"/><circle cx="58" cy="100" r="12" fill="#22c55e"/><path d="m52 100 4 4 8-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
const V = {};
V.home = () => {
  const my = items.filter(isMine), act = my.filter((i) => OPEN(i.status)).length, waitL = my.filter((i) => i.status === "Resolved"), done = my.filter((i) => i.status === "Closed").length;
  const rs = my.filter((i) => i.resolvedAt), avg = rs.length ? dur(rs.reduce((a, i) => a + i.resolvedAt - i.at, 0) / rs.length) : "—";
  const w = waitL.length, N = CFG.notices || [];
  return '<div class="greet"><h2>' + greet() + ", " + esc(me.name.split(" ")[0]) + "</h2><p>Here is where your complaints stand today.</p></div>"
    + '<div class="hero"><div><h2>Spotted something broken on campus?</h2><p>Scan the room’s QR sticker, add a photo, and we’ll send it to the right team. You’ll be updated at every step.</p><div class="btns"><button class="btn white" data-x="newreport">' + ic("plus") + 'Report an issue</button><button class="btn glass" data-x="qr" data-v="home">' + ic("qr") + "Scan room QR</button></div></div>" + HERO_ART() + "</div>"
    + (w ? '<div class="banner">' + ic("check") + "<div><b>" + w + " complaint" + (w > 1 ? "s are" : " is") + " waiting for your confirmation</b><small>The maintenance team marked " + (w > 1 ? "them" : "it") + ' as resolved. Tell them if it’s really fixed.</small></div><button class="btn sm ok" data-x="open" data-v="' + esc(waitL[0].id) + '">Review now</button></div>' : "")
    + '<div class="kpis">' + kpi("clipboard", "blue", act, "Active complaints") + kpi("clock", "amber", w, "Awaiting your confirmation") + kpi("check", "green", done, "Closed") + kpi("zap", "slate", avg, "Average time to fix") + "</div>"
    + '<div class="grid2"><div class="card"><div class="card-h"><h3>Recent complaints</h3><button class="link" data-x="go" data-v="mine">View all' + ic("chev") + "</button></div>" + (my.slice(0, 5).map((i) => row(i)).join("") || empty("clipboard", "No complaints yet", "Report your first issue to see it here.")) + "</div>"
    + '<div class="card"><div class="card-h"><h3>Campus notices</h3></div><div class="card-b">' + (N.map((n) => '<div class="notice"><span class="ni t-blue">' + ic("megaphone") + "</span><div><b>" + esc(n.title) + "</b><p>" + esc(n.text) + "</p></div></div>").join("") || '<p class="sub">No notices right now.</p>') + "</div></div></div>";
};
function mineList() {
  const my = items.filter((i) => isMine(i) && match(i, qMine) && (tabMine === "all" || (tabMine === "active" && OPEN(i.status)) || (tabMine === "wait" && i.status === "Resolved") || (tabMine === "closed" && i.status === "Closed")));
  if (!my.length) return empty("search", "No complaints found", qMine || tabMine !== "all" ? "Try a different filter or search term." : "Report an issue to see it here.");
  return '<table class="stack"><thead><tr><th>Complaint</th><th>Category</th><th>Location</th><th>Status</th><th>Last update</th></tr></thead><tbody>'
    + my.map((it) => '<tr data-x="open" data-v="' + esc(it.id) + '" tabindex="0"><td><span class="tid">' + esc(it.id) + '</span><div class="tt">' + esc(it.title) + "</div></td><td>" + catl(it.cat) + "</td><td>" + esc(locS(it)) + "</td><td>" + pill(it.status) + '</td><td class="tm">' + T(lastT(it)) + "</td></tr>").join("") + "</tbody></table>";
}
V.mine = () => {
  const my = items.filter(isMine);
  const tabs = [["all", "All", my.length], ["active", "Active", my.filter((i) => OPEN(i.status)).length], ["wait", "Awaiting confirmation", my.filter((i) => i.status === "Resolved").length], ["closed", "Closed", my.filter((i) => i.status === "Closed").length]];
  return '<div class="card"><div class="toolbar"><div class="tabs">' + tabs.map(([k, l, n]) => '<button data-x="tabMine" data-v="' + k + '" aria-pressed="' + (tabMine === k) + '">' + l + '<span class="tc">' + n + "</span></button>").join("") + '</div><div class="iw search">' + ic("search") + '<input class="inp" data-q="mine" placeholder="Search by ID, issue or place" value="' + esc(qMine) + '" aria-label="Search complaints"></div></div><div id="mineList">' + mineList() + "</div></div>";
};
V.notif = () => {
  const all = myNotes(), L = all.filter((n) => nf === "all" || !n.read), un = all.filter((n) => !n.read).length;
  return '<div class="card" style="max-width:860px"><div class="toolbar"><div class="tabs"><button data-x="nf" data-v="all" aria-pressed="' + (nf === "all") + '">All<span class="tc">' + all.length + '</span></button><button data-x="nf" data-v="unread" aria-pressed="' + (nf === "unread") + '">Unread<span class="tc">' + un + '</span></button></div><button class="btn sec sm" data-x="readall" style="margin-left:auto"' + (un ? "" : " disabled") + ">" + ic("check") + "Mark all as read</button></div>"
    + (L.map(nItem).join("") || empty("bell", "You are all caught up", "New updates will appear here.")) + "</div>";
};
function locOk() { return W.b && W.f && W.r.trim() ? '<div class="locok">' + ic("pin") + "<span>" + esc(W.b + " · " + W.f + " · " + W.r.trim()) + (W.viaQr ? " <small>· from QR sticker</small>" : "") + "</span></div>" : ""; }
function thumbsH() {
  if (W.photo) return '<div class="thumb"><img src="' + W.photo + '" alt="Selected photo"><button type="button" data-x="rmphoto" aria-label="Remove photo">' + ic("x") + "</button></div>";
  if (W.video) return '<div class="file">' + ic("video") + "<span>" + esc(W.video) + '</span><button type="button" data-x="rmphoto" aria-label="Remove video">' + ic("x") + "</button></div>";
  return "";
}
const opts = (list, cur, ph) => '<option value="">' + ph + "</option>" + (cur && !list.includes(cur) ? [cur].concat(list) : list).map((x) => "<option" + (cur === x ? " selected" : "") + ">" + esc(x) + "</option>").join("");
V.report = () => {
  if (W.step === 5) {
    const it = find(W.done), c = it ? catOf(it.cat) : null;
    return '<div class="card wiz"><div class="success"><div class="big">' + ic("check") + "</div><h2>Complaint submitted</h2><p>Your complaint <b>" + esc(W.done) + "</b> has been sent to the <b>" + (c ? esc(c.dept) : "maintenance") + "</b> team. You’ll get a notification at every step.</p><div class=\"btns\"><button class=\"btn\" data-x=\"open\" data-v=\"" + esc(W.done) + "\">" + ic("clipboard") + 'Track this complaint</button><button class="btn sec" data-x="newreport">Report another issue</button></div></div></div>';
  }
  const names = ["Problem", "Location", "Details", "Review"];
  const steps = '<div class="steps">' + names.map((n, i) => { const k = i + 1; return '<div class="st ' + (k < W.step ? "done" : k === W.step ? "on" : "") + '"><span class="n">' + (k < W.step ? ic("check") : k) + '</span><span class="l">' + n + "</span></div>"; }).join("") + "</div>";
  let body = "";
  if (W.step === 1) {
    body = '<h3>What’s the problem?</h3><p class="sub">Pick a category — it decides which department receives your complaint.</p><div class="cats">'
      + Object.entries(CATS).map(([k, c]) => '<button type="button" class="cat" style="--c:' + c.c + '" data-x="cat" data-v="' + k + '" aria-pressed="' + (W.cat === k) + '">' + cic(k) + "<span><b>" + k + "</b><small>" + c.dept + "</small></span></button>").join("") + "</div>"
      + (W.b ? '<div class="locok" style="margin-top:18px">' + ic("pin") + "<span>" + esc([W.b, W.f, W.r].filter(Boolean).join(" · ")) + " <small>· from QR sticker</small></span></div>" : "")
      + '<label class="fld" style="margin:22px 0 12px"><span>Short title</span><input class="inp" data-w="title" maxlength="60" value="' + esc(W.title) + '" placeholder="e.g. Ceiling fan not working"></label>'
      + (W.cat ? '<div class="sugs">' + CATS[W.cat].sug.map((s) => '<button type="button" class="sug" data-x="sug" data-v="' + esc(s) + '">' + esc(s) + "</button>").join("") + "</div>" : "");
  } else if (W.step === 2) {
    body = '<h3>Where is it?</h3><p class="sub">Scanning the QR sticker in the room is the fastest way.</p>'
      + '<div class="qrcta"><span class="qi">' + ic("qr") + '</span><div><b>Scan the room QR sticker</b><small>Building, floor and room fill in automatically.</small></div><button type="button" class="btn" data-x="qr">' + ic("camera") + "Scan QR</button></div>"
      + '<div class="or">or choose manually</div><div class="g3">'
      + '<label class="fld"><span>Building</span><select class="inp" data-w="b">' + opts(CFG.buildings || [], W.b, "Select building") + "</select></label>"
      + '<label class="fld"><span>Floor</span><select class="inp" data-w="f">' + opts(CFG.floors || [], W.f, "Select floor") + "</select></label>"
      + '<label class="fld"><span>Room or area</span><input class="inp" data-w="r" maxlength="60" value="' + esc(W.r) + '" placeholder="e.g. Room 616"></label></div><div id="locok">' + locOk() + "</div>";
  } else if (W.step === 3) {
    body = '<h3>Tell us a little more</h3><p class="sub">A clear description and a photo help the technician arrive prepared.</p>'
      + '<label class="fld"><span>Description</span><textarea class="inp" data-w="desc" rows="4" maxlength="500" placeholder="What’s wrong, since when, and anything the technician should know.">' + esc(W.desc) + '</textarea><small class="cc" id="cc">' + W.desc.length + "/500</small></label>"
      + '<div class="fld"><span>Photo or video <em>(optional)</em></span><label class="drop"><input type="file" class="sr" accept="image/*,video/*" data-file="w">' + ic("upload") + "<div><b>Take or upload a photo</b></div><small>JPG, PNG or a short video</small></label><div class=\"thumbs\" id=\"thumbs\">" + thumbsH() + "</div></div>"
      + '<div class="fld"><span>How urgent is it?</span><div class="urg"><label class="radio"><input type="radio" name="urg" value="0"' + (W.urgent ? "" : " checked") + '><span><b>Normal</b><small>Fixed within 48 hours</small></span></label><label class="radio"><input type="radio" name="urg" value="1"' + (W.urgent ? " checked" : "") + "><span><b>Urgent</b><small>Safety risk or stops classes · 6 hours</small></span></label></div></div>";
  } else {
    const c = catOf(W.cat);
    body = '<h3>Review and submit</h3><p class="sub">Check the details before sending.</p><dl class="rev">'
      + "<dt>Category</dt><dd>" + catl(W.cat) + "</dd><dt>Issue</dt><dd>" + esc(W.title) + "</dd><dt>Location</dt><dd>" + esc(W.b + " · " + W.f + " · " + W.r) + "</dd>"
      + "<dt>Priority</dt><dd>" + prio(W) + '</dd><dt>Description</dt><dd class="n">' + esc(W.desc) + "</dd>"
      + '<dt>Attachment</dt><dd class="n">' + (W.photo ? '<img src="' + W.photo + '" alt="Attached photo">' : W.video ? esc(W.video) + " (name only)" : "None") + "</dd><dt>Reported by</dt><dd>" + esc(me.name) + ' <span class="sub">' + esc(me.email) + "</span></dd></dl>"
      + '<div class="route">' + ic("send") + "<span>This goes straight to the <b>" + c.dept + "</b> team. Target: <b>" + (W.urgent ? "within 6 hours" : "within 48 hours") + "</b>.</span></div>";
  }
  return '<div class="wiz">' + steps + '<div class="card"><div class="wb">' + body + '<div class="err hide" id="werr" role="alert" style="margin:16px 0 0"></div></div><div class="wf">'
    + (W.step > 1 ? '<button type="button" class="btn sec" data-x="wback">' + ic("chevl") + "Back</button>" : "")
    + '<span class="sub">Step ' + W.step + " of 4</span>"
    + (W.step < 4 ? '<button type="button" class="btn" data-x="wnext">Continue' + ic("chev") + "</button>" : '<button type="button" class="btn" data-x="wsubmit">' + ic("send") + "Submit complaint</button>") + "</div></div></div>";
};
function chart() {
  const days = []; for (let k = 6; k >= 0; k--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - k); days.push([d.getTime(), k]); }
  const data = days.map(([s, k]) => ({ l: k === 0 ? "Today" : new Date(s).toLocaleDateString("en-GB", { weekday: "short" }), k, r: items.filter((i) => i.at >= s && i.at < s + DAY).length, v: items.filter((i) => i.resolvedAt >= s && i.resolvedAt < s + DAY).length }));
  const mx = Math.max(1, ...data.map((d) => Math.max(d.r, d.v)));
  return '<div class="chart" role="img" aria-label="Complaints received and resolved over the last 7 days">' + data.map((d) => '<div class="cg' + (d.k === 0 ? " today" : "") + '"><div class="bars"><div class="bar r" style="height:' + (d.r / mx * 85) + '%" title="' + d.r + ' received">' + (d.r ? "<span>" + d.r + "</span>" : "") + '</div><div class="bar s" style="height:' + (d.v / mx * 85) + '%" title="' + d.v + ' resolved">' + (d.v ? "<span>" + d.v + "</span>" : "") + "</div></div><small>" + d.l + "</small></div>").join("") + "</div>";
}
V.overview = () => {
  const it = items, nw = it.filter((i) => i.status === "Assigned" || i.status === "Submitted").length, pr = it.filter((i) => i.status === "In progress").length;
  const tr = it.filter((i) => i.resolvedAt && sameDay(i.resolvedAt, now())).length, rated = it.filter((i) => i.rating);
  const avg = rated.length ? (rated.reduce((a, i) => a + i.rating, 0) / rated.length).toFixed(1) + "<small> / 5</small>" : "—";
  const late = it.filter((i) => OPEN(i.status) && i.at + SLA(i) < now()).length;
  const q = it.filter((i) => OPEN(i.status)).sort(byPrio).slice(0, 5);
  const open = it.filter((i) => OPEN(i.status)), mxc = Math.max(1, ...Object.keys(CATS).map((c) => open.filter((i) => i.cat === c).length));
  const evs = it.flatMap((i) => (i.ev || []).map((e) => ({ t: e.t, k: e.k, s: e.s, id: i.id, title: i.title }))).sort((a, b) => b.t - a.t).slice(0, 6);
  return '<div class="greet"><h2>' + greet() + ", " + esc(me.name.split(" ")[0]) + "</h2><p>There " + (nw === 1 ? "is" : "are") + " <b>" + nw + " new</b> and <b>" + pr + " in-progress</b> task" + (pr === 1 ? "" : "s") + "." + (late ? ' <span class="late">' + late + " past " + (late === 1 ? "its" : "their") + " target time.</span>" : "") + "</p></div>"
    + '<div class="kpis">' + kpi("clipboard", "blue", nw, "New tasks") + kpi("wrench", "amber", pr, "In progress") + kpi("check", "green", tr, "Resolved today") + kpi("star", "slate", avg, "Average student rating") + "</div>"
    + '<div class="grid2"><div class="stackc"><div class="card"><div class="card-h"><h3>Priority queue</h3><button class="link" data-x="go" data-v="tasks">Open task board' + ic("chev") + "</button></div>"
    + (q.map((i) => row(i, '<span style="display:flex;gap:6px">' + prio(i) + pill(i.status) + "</span>" + due(i))).join("") || empty("check", "Queue is clear", "No open tasks right now.")) + "</div>"
    + '<div class="card"><div class="card-h"><h3>Last 7 days</h3><div class="legend"><span><i style="background:var(--pri)"></i>Received</span><span><i style="background:var(--cyan)"></i>Resolved</span></div></div><div class="card-b" style="padding-top:28px">' + chart() + "</div></div></div>"
    + '<div class="stackc"><div class="card"><div class="card-h"><h3>Open by category</h3></div><div class="card-b">' + Object.keys(CATS).map((c) => { const n = open.filter((i) => i.cat === c).length; return '<div class="cb" style="--c:' + CATS[c].c + '">' + catl(c) + '<div class="trk"><i style="width:' + (n / mxc * 100) + '%"></i></div><b>' + n + "</b></div>"; }).join("") + "</div></div>"
    + '<div class="card"><div class="card-h"><h3>Recent activity</h3></div><div class="card-b">' + (evs.length ? '<ul class="feed">' + evs.map((e) => '<li><span class="fd k-' + esc(e.k) + '"></span><div><b>' + esc(e.s) + '</b> · <button class="link" data-x="open" data-v="' + esc(e.id) + '">' + esc(e.id) + "</button><small>" + esc(e.title) + " · " + ago(e.t) + "</small></div></li>").join("") + "</ul>" : '<p class="sub">No activity yet.</p>') + "</div></div></div></div>";
};
function kcard(it) {
  let act = "";
  if (it.status === "Assigned" || it.status === "Submitted") act = '<button class="btn sm" data-x="start" data-v="' + esc(it.id) + '">' + ic("play") + "Start work</button>";
  else if (it.status === "In progress") act = '<button class="btn sm ok" data-x="open" data-v="' + esc(it.id) + '">' + ic("check") + "Resolve</button>";
  else if (it.status === "Resolved") act = '<span class="pill s-res">Awaiting student</span>';
  else act = '<span class="rated" aria-label="Rated ' + (it.rating || 0) + ' of 5">' + [1, 2, 3, 4, 5].map((n) => ic("star", n <= it.rating ? "" : "off")).join("") + "</span>";
  return '<div class="kc" data-x="open" data-v="' + esc(it.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(it.id) + '"><div class="top"><span class="tid">' + esc(it.id) + "</span>" + prio(it) + "</div><b>" + esc(it.title) + '</b><div class="loc">' + ic("pin") + "<span>" + esc(locS(it)) + '</span></div><div class="m2">' + (OPEN(it.status) ? due(it) + '<span class="tm">Reported ' + ago(it.at) + "</span>" : '<span class="tm">Resolved ' + ago(it.resolvedAt || lastT(it)) + "</span>") + '</div><div class="bot">' + catl(it.cat) + act + "</div></div>";
}
function board() {
  const f = items.filter((i) => (!catTask || i.cat === catTask) && match(i, qTask));
  const cols = [["New", "var(--pri)", f.filter((i) => i.status === "Assigned" || i.status === "Submitted").sort(byPrio)], ["In progress", "#e08a00", f.filter((i) => i.status === "In progress").sort(byPrio)], ["Done", "#0e8a4f", f.filter((i) => i.status === "Resolved" || i.status === "Closed").sort((a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0))]];
  return cols.map(([t, c, L]) => '<section class="col"><div class="colh"><span class="cd" style="background:' + c + '"></span>' + t + '<span class="n">' + L.length + "</span></div>" + (L.map(kcard).join("") || '<div class="cempty">Nothing here</div>') + "</section>").join("");
}
V.tasks = () => '<div class="ftool"><div class="iw search">' + ic("search") + '<input class="inp" data-q="tasks" placeholder="Search tasks" value="' + esc(qTask) + '" aria-label="Search tasks"></div><select class="inp" data-qc="1" aria-label="Filter by category"><option value="">All categories</option>' + Object.keys(CATS).map((c) => "<option" + (catTask === c ? " selected" : "") + ">" + c + "</option>").join("") + '</select><div class="legend"><span>' + ic("clock") + 'Target: urgent 6 h · normal 48 h</span></div></div><div class="board" id="board">' + board() + "</div>";
V.buildings = () => {
  const names = [...new Set([...(CFG.buildings || []), ...items.map((i) => i.b).filter(Boolean)])];
  const cnt = (k) => items.filter((i) => i.b === k && OPEN(i.status)).length, hv = (n) => (n >= 3 ? 3 : n);
  const sel = selB ? items.filter((i) => i.b === selB && OPEN(i.status)).sort(byPrio) : [];
  return '<div class="card"><div class="card-h"><h3>Live maintenance view</h3><div class="legend">' + ["All clear", "1 open", "2 open", "3 or more"].map((l, i) => '<span><i class="lg' + i + '"></i>' + l + "</span>").join("") + '</div></div><div class="card-b"><div class="bgrid">'
    + names.map((k) => { const n = cnt(k); return '<button class="bcell bc' + hv(n) + (selB === k ? " sel" : "") + '" data-x="bsel" data-v="' + esc(k) + '"><b>' + esc(k) + "</b><span>" + (n ? n + " open issue" + (n > 1 ? "s" : "") : "All clear") + "</span></button>"; }).join("") + "</div></div></div>"
    + '<div class="card" style="margin-top:20px"><div class="card-h"><h3>' + (selB ? esc(selB) : "Select a building") + "</h3>" + (selB ? '<span class="sub">' + sel.length + " open issue" + (sel.length === 1 ? "" : "s") + "</span>" : "") + "</div>"
    + (selB ? sel.map((i) => row(i, prio(i) + due(i))).join("") || empty("check", "All clear", "No open issues in this building.") : empty("map", "Click a building", "Its open issues will be listed here.")) + "</div>";
};

/* ---------- complaint drawer ---------- */
function openD(id) { if (!find(id)) return toast("That complaint is no longer available.", "alert"); closeNP(); D = { id, star: 0, note: "", comment: "", after: "" }; renderD(true); }
function renderD(first) {
  const it = find(D.id); if (!it) return closeL();
  const c = catOf(it.cat), ord = { Submitted: 0, Assigned: 1, "In progress": 2, Resolved: 3, Closed: 4 }[it.status] || 0, w = viewAs === "worker";
  const pend = ["Work started", "Marked as resolved", w ? "Confirmed by student" : "Your confirmation"].slice(Math.max(0, ord - 1));
  const tl = '<ol class="tl">' + (it.ev || []).map((e) => '<li><span class="dx k-' + esc(e.k) + '"></span><b>' + esc(e.s) + "</b><small>" + T(e.t) + (e.d ? " · " + esc(e.d) : "") + "</small></li>").join("") + (it.status === "Closed" ? "" : pend.map((p) => '<li class="pend"><span class="dx"></span><b>' + p + "</b><small>Pending</small></li>").join("")) + "</ol>";
  const ratedH = '<div class="df"><h4>' + (w ? "Student feedback" : "Your feedback") + '</h4><div class="rated" style="margin:8px 0 4px">' + [1, 2, 3, 4, 5].map((n) => ic("star", n <= it.rating ? "" : "off")).join("") + "</div>" + (it.comment ? '<p class="sub">“' + esc(it.comment) + "”</p>" : "") + "</div>";
  let foot = "";
  if (!w) {
    if (it.status === "Resolved" && isMine(it)) foot = '<div class="df"><h4>Is the issue fixed?</h4><p class="sub">Rate the work so the team knows how they did.</p><div class="stars" id="stars">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" data-x="star" data-v="' + n + '" aria-label="' + n + " star" + (n > 1 ? "s" : "") + '"' + (n <= D.star ? ' class="on"' : "") + ">" + ic("star") + "</button>").join("") + '<span id="starL">' + (["", "Poor", "Fair", "Good", "Very good", "Excellent"][D.star] || "") + '</span></div><textarea class="inp" data-d="comment" rows="2" style="min-height:64px;margin-top:8px" placeholder="Add a comment (optional)">' + esc(D.comment) + '</textarea><div class="dbtns"><button class="btn sec" data-x="reopen" data-v="' + esc(it.id) + '">Still not fixed</button><button class="btn ok" id="cfm" data-x="confirm" data-v="' + esc(it.id) + '"' + (D.star ? "" : " disabled") + ">" + ic("check") + "Confirm and close</button></div></div>";
    else if (it.status === "Closed") foot = ratedH;
    else foot = '<div class="df"><p class="dnote">' + ic("bell") + "You’ll be notified as soon as the status changes.</p></div>";
  } else {
    if (it.status === "Assigned" || it.status === "Submitted") foot = '<div class="df"><button class="btn block" data-x="start" data-v="' + esc(it.id) + '">' + ic("play") + "Start work</button></div>";
    else if (it.status === "In progress") foot = '<div class="df"><label class="fld" style="margin-bottom:10px"><span>Resolution note</span><textarea class="inp" data-d="note" rows="2" style="min-height:64px" placeholder="What was done? e.g. Replaced the tap cartridge">' + esc(D.note) + '</textarea></label><label class="drop sm"><input type="file" class="sr" accept="image/*" data-file="after">' + ic("camera") + '<span><b>Add an after photo</b> (optional)</span></label><div class="thumbs" id="afterT">' + (D.after ? '<div class="thumb"><img src="' + D.after + '" alt="After photo"></div>' : "") + '</div><button class="btn ok block" style="margin-top:12px" data-x="resolve" data-v="' + esc(it.id) + '">' + ic("check") + "Mark as resolved</button></div>";
    else if (it.status === "Resolved") foot = '<div class="df"><p class="dnote">' + ic("clock") + "Waiting for " + esc((it.rep || "the student").split(" ")[0]) + " to confirm the fix.</p></div>";
    else foot = ratedH;
  }
  const res = w ? '<h4 class="sh">Resources for this job</h4><div class="res"><div class="rb"><b>' + ic("users") + c.crew + " technician" + (c.crew > 1 ? "s" : "") + '</b><small>Crew needed</small></div><div class="rb"><b>' + ic("package") + "Likely parts</b><ul>" + c.parts.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ul></div></div>" : "";
  const html = '<div class="ov" data-x="closeL"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="dT"><div class="dh">' + cic(it.cat) + '<div><div class="dsub">' + esc(it.id) + " · " + esc(it.cat) + '</div><h2 id="dT">' + esc(it.title) + '</h2><div class="dpills">' + pill(it.status) + prio(it) + due(it) + '</div></div><button class="ib" data-x="closeL" aria-label="Close">' + ic("x") + '</button></div><div class="db">'
    + (it.photo ? '<figure class="ph"><img src="' + it.photo + '" alt="Photo of the problem"><figcaption>' + ic("image") + "Photo from " + esc(it.rep) + "</figcaption></figure>" : "")
    + (it.video ? '<div class="file" style="margin-bottom:18px">' + ic("video") + "<span>" + esc(it.video) + " (video name only)</span></div>" : "")
    + '<p class="desc">' + esc(it.desc) + '</p><div class="dl"><div><small>Location</small><b>' + esc(locS(it)) + "</b></div><div><small>Department</small><b>" + esc(c.dept) + "</b></div><div><small>Reported by</small><b>" + esc(it.rep) + (w ? '<span class="sub" style="display:block;font-weight:500">' + esc(it.reporterEmail) + "</span>" : "") + "</b></div><div><small>Reported on</small><b>" + T(it.at) + "</b></div><div><small>Technician</small><b>" + esc(it.tech || "Not started yet") + "</b></div><div><small>Target</small><b>" + (it.urgent ? "Urgent · 6 hours" : "Normal · 48 hours") + "</b></div></div>"
    + res + (it.after ? '<figure class="ph"><img src="' + it.after + '" alt="Photo after the fix"><figcaption>' + ic("image") + "After the fix</figcaption></figure>" : "")
    + (it.note && !OPEN(it.status) ? '<h4 class="sh">Resolution note</h4><p class="desc">' + esc(it.note) + "</p>" : "")
    + '<h4 class="sh">Progress</h4>' + tl + "</div>" + foot + "</aside>";
  if (first) openLayer(html); else { $("#layer").innerHTML = html; document.body.style.overflow = "hidden"; }
}
function paintStars() { $$("#stars button").forEach((b) => b.classList.toggle("on", +b.dataset.v <= D.star)); const l = $("#starL"); if (l) l.textContent = ["", "Poor", "Fair", "Good", "Very good", "Excellent"][D.star]; const b = $("#cfm"); if (b) b.disabled = !D.star; }

/* ---------- writes ---------- */
const note = (to, i, tone, m, ref) => FB.addNote({ to, ic: i, tone, m, ref, t: now(), read: false });
async function startWork(id) {
  const it = find(id); if (!it || !(it.status === "Assigned" || it.status === "Submitted")) return;
  await FB.updateComplaint(id, { status: "In progress", tech: me.name, ev: [...(it.ev || []), { t: now(), k: "start", s: "Work started", d: me.name + " is on the job" }] });
  await note(it.reporterEmail, "wrench", "amber", "Work has started on " + id + " “" + it.title + "”.", id);
  toast("Started work on " + id, "wrench");
}
async function resolveTask(id) {
  const it = find(id); if (!it || it.status !== "In progress") return;
  const t = now(), n = ((D && D.note) || "").trim() || "Issue fixed by the maintenance team.";
  await FB.updateComplaint(id, { status: "Resolved", resolvedAt: t, note: n, after: (D && D.after) || "", ev: [...(it.ev || []), { t, k: "res", s: "Marked as resolved", d: n }] });
  await note(it.reporterEmail, "check", "green", id + " “" + it.title + "” has been resolved. Please confirm the fix.", id);
  if (D) { D.note = ""; D.after = ""; }
  toast(id + " marked as resolved", "check");
}
async function confirmFix(id) {
  const it = find(id); if (!it || it.status !== "Resolved" || !D || !D.star) return;
  const t = now(), c = D.comment.trim();
  await FB.updateComplaint(id, { status: "Closed", rating: D.star, comment: c, closedAt: t, ev: [...(it.ev || []), { t, k: "clo", s: "Confirmed and closed", d: it.rep + " rated it " + D.star + "/5" + (c ? " · “" + c + "”" : "") }] });
  await note("staff", "star", "slate", it.rep + " confirmed " + id + " and rated the work " + D.star + "/5.", id);
  toast("Thanks! Your feedback was sent to the team.", "star");
}
async function reopen(id) {
  const it = find(id); if (!it || it.status !== "Resolved") return;
  await FB.updateComplaint(id, { status: "Assigned", resolvedAt: 0, ev: [...(it.ev || []), { t: now(), k: "reo", s: "Reopened by student", d: (D && D.comment.trim()) || "The issue is still not fixed" }] });
  await note("staff", "alert", "red", id + " was reopened — the student says “" + it.title + "” is still not fixed.", id);
  toast(id + " reopened and sent back to the team", "refresh");
}
async function submit() {
  if (!W.cat || !W.b) return;
  const c = catOf(W.cat), t = now();
  const data = { title: W.title.trim(), cat: W.cat, b: W.b, f: W.f, r: W.r.trim(), desc: W.desc.trim(), urgent: !!W.urgent, status: "Assigned", reporterEmail: me.email, rep: me.name, at: t, photo: W.photo || "", video: W.video || "", after: "", note: "", rating: 0, comment: "", resolvedAt: 0, tech: "",
    ev: [{ t, k: "sub", s: "Complaint submitted", d: "Reported by " + me.name + (W.viaQr ? " · location from QR" : "") }, { t: t + 1000, k: "asg", s: "Assigned to " + c.dept, d: "Waiting for a technician" }] };
  const id = await FB.createComplaint(data);
  await note(me.email, "clipboard", "blue", id + " was submitted and sent to the " + c.dept + " team.", id);
  await note("staff", W.urgent ? "alert" : "clipboard", W.urgent ? "red" : "blue", (W.urgent ? "Urgent task " : "New task ") + id + " “" + data.title + "” — " + data.b + ", " + data.r + ".", id);
  W = newW(); W.step = 5; W.done = id; if (view === "report") renderView(); window.scrollTo(0, 0); toast(id + " submitted to " + c.dept, "send");
}
function wNext() {
  const e = (m) => { const x = $("#werr"); x.innerHTML = ic("alert") + "<span>" + m + "</span>"; x.classList.remove("hide"); };
  if (W.step === 1) { if (!W.cat) return e("Choose a category for the problem."); if (W.title.trim().length < 3) return e("Add a short title, or pick one of the suggestions."); }
  if (W.step === 1 && W.viaQr && W.b && W.f) { if (!W.r.trim()) W.r = "Common area"; W.step = 3; renderView(); window.scrollTo(0, 0); return; }
  if (W.step === 2 && W.b && W.f && !W.r.trim()) return e("Type the room or area — for example, Room G04.");
  if (W.step === 2 && (!W.b || !W.f || !W.r.trim())) return e("Scan the room QR or choose the building, floor and room.");
  if (W.step === 3 && W.desc.trim().length < 10) return e("Describe the problem in a sentence or two (at least 10 characters).");
  W.step++; renderView(); window.scrollTo(0, 0);
}

/* ---------- QR scanning (real camera where supported) ---------- */
function stopScan() { scan.on = false; clearTimeout(scan.timer); if (scan.stream) { scan.stream.getTracks().forEach((t) => t.stop()); scan.stream = null; } }
function openScanner(from) {
  scan.from = from || "";
  openLayer('<div class="ov" data-x="closeL"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="qT"><div class="mh"><div><h2 id="qT">Scan room QR</h2><p class="sub">Point the camera at the SMARTINFRA sticker in the room.</p></div><button class="ib" data-x="closeL" aria-label="Close">' + ic("x") + '</button></div><div class="mb" id="qrBody"></div></div>');
  const body = $("#qrBody"), known = Object.entries(CFG.qrLocations || {});
  const fallback = (m) => {
    if (!$("#qrBody")) return;
    body.innerHTML = '<div class="info">' + m + "</div>" + (known.length ? '<div class="qrpick"><small>Or pick a room that has a sticker</small><div class="sugs">' + known.map(([c, l]) => '<button type="button" class="sug" data-x="qrpick" data-v="' + esc(c) + '">' + esc(l.b + " · " + l.r) + "</button>").join("") + "</div></div>" : "");
  };
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
    return fallback("This browser can’t scan inside the page. Open your phone’s <b>camera app</b> and point it at the sticker — it opens SMARTINFRA with the room already filled in.");
  body.innerHTML = '<div class="scanbox"><video id="qv" playsinline muted></video><svg class="frame" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M10 24V10h14M76 10h14v14M90 76v14H76M24 90H10V76"/></svg><div class="line"></div></div><div class="qrst" id="qrst"><span class="spin dk"></span>Starting camera…</div>';
  (async () => {
    try {
      const det = new window.BarcodeDetector({ formats: ["qr_code"] });
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (!$("#qv")) { st.getTracks().forEach((t) => t.stop()); return; }
      scan.stream = st; scan.on = true;
      const v = $("#qv"); v.srcObject = st; await v.play();
      const s = $("#qrst"); if (s) s.innerHTML = ic("qr") + "<span>Looking for a QR code…</span>";
      const tick = async () => {
        if (!scan.on) return;
        try {
          const r = await det.detect(v);
          if (r && r.length) { const loc = locFromText(r[0].rawValue); if (loc) return foundLoc(loc); const q = $("#qrst"); if (q) q.innerHTML = ic("alert") + "<span>That QR code isn’t a SMARTINFRA room sticker.</span>"; }
        } catch (e) { }
        scan.timer = setTimeout(tick, 300);
      };
      tick();
    } catch (e) {
      stopScan();
      fallback(e && e.name === "NotAllowedError" ? "Camera access was blocked. Allow the camera for this site, or scan the sticker with your phone’s camera app." : "The camera could not be started here. Scan the sticker with your phone’s camera app instead.");
    }
  })();
}
function foundLoc(loc) {
  stopScan(); W.b = loc.b; W.f = loc.f; W.r = loc.r; W.viaQr = true; closeL();
  if (view !== "report") { W.step = 1; view = "report"; renderNav(); renderView(); window.scrollTo(0, 0); } else renderView();
  toast("Location set: " + [loc.b, loc.f, loc.r].filter(Boolean).join(" · "), "pin");
}

/* ---------- photos ---------- */
function shrink(src, max, q) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => { try { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", q)); } catch (e) { rej(e); } }; im.onerror = rej; im.src = src; });
}
function readFile(f, kind) {
  if (!f) return;
  if (f.type.startsWith("video/")) { if (kind === "w") { W.video = f.name; W.photo = ""; const t = $("#thumbs"); if (t) t.innerHTML = thumbsH(); toast("Video noted. Only its name is saved in this version.", "video"); } else toast("Please choose a photo", "alert"); return; }
  if (!f.type.startsWith("image/")) return toast("Please choose an image or a video", "alert");
  const r = new FileReader();
  r.onload = async () => {
    try {
      let u = await shrink(r.result, 900, 0.72); if (u.length > 700000) u = await shrink(r.result, 600, 0.6);
      if (kind === "w") { W.photo = u; W.video = ""; const t = $("#thumbs"); if (t) t.innerHTML = thumbsH(); }
      else if (D) { D.after = u; const t = $("#afterT"); if (t) t.innerHTML = '<div class="thumb"><img src="' + u + '" alt="After photo"></div>'; }
    } catch (e) { toast("Could not read that image", "alert"); }
  };
  r.readAsDataURL(f);
}

/* ---------- about ---------- */
function openAbout() {
  openLayer('<div class="ov" data-x="closeL"></div><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="aT"><div class="mh"><div><div class="dsub">Woxsen University · Student project · SDG 9</div><h2 id="aT">SMARTINFRA — Infrastructure Complaint &amp; Maintenance System</h2></div><button class="ib" data-x="closeL" aria-label="Close">' + ic("x") + '</button></div><div class="mb">'
    + '<p class="mtext">Broken fans, leaking taps and Wi-Fi dead zones are easy to notice but hard to report and follow up. SMARTINFRA gives everyone on campus one place to report a problem, routes it to the right team, and tracks it until the person who reported it confirms the fix.</p>'
    + '<h4 class="sh">How it works</h4><ol class="how">' + [["Report", "Open SMARTINFRA or scan the room sticker"], ["Capture", "Add a photo and a short description"], ["Locate", "The QR sticker fills in the exact room"], ["Assign", "Sent to the right department"], ["Fix", "Staff update the status live"], ["Verify", "The reporter confirms and rates the fix"]].map((s, i) => '<li><span class="n">' + (i + 1) + "</span><span><b>" + s[0] + "</b>" + s[1] + "</span></li>").join("") + "</ol>"
    + '<h4 class="sh">Project stages</h4><div class="road"><div class="on"><b>ELP 1 · Idea</b>Problem, workflow and QR concept</div><div class="on"><b>ELP 2 · Prototype</b>Student and maintenance portals</div><div class="on"><b>ELP 3 · Launch</b>Campus-only sign-in, shared live database, real QR stickers</div></div>'
    + '<h4 class="sh">Team</h4><p class="team">Harsha Vardhan · Revan Sabbidi · Akshay · Mahith<span>Guided by Dr. Veeresh Birdhar</span></p></div></div>');
}

/* ---------- events ---------- */
const A = {
  amode: (v) => setMode(v),
  pw: () => { const p = $("#lpw"), show = p.type === "password"; p.type = show ? "text" : "password"; $("#pwBtn").innerHTML = ic(show ? "eyeoff" : "eye"); $("#pwBtn").setAttribute("aria-label", show ? "Hide password" : "Show password"); },
  forgot: (v, el) => { const email = $("#lem").value.trim().toLowerCase(); if (!allowed(email)) return lerr("Type your @" + DOMAIN + " email above first, then tap “Forgot password?”."); run(el, async () => { try { await FB.resetPassword(email); lok("Password reset link sent to " + email + ". Check your inbox and Spam folder."); } catch (e) { lerr(friendly(e)); } }); },
  google: (v, el) => { if (!FB.configured) return lerr(ERR["app/not-configured"]); run(el, async () => { try { await FB.google(); } catch (e) { lerr(friendly(e)); } }); },
  verified: (v, el) => run(el, async () => { const u = await FB.refreshUser(); if (u && u.verified) await enter(u); else msg("#verr", ic("alert") + "<span>Not verified yet. Open the link in your email (check Spam too), then tap this button again.</span>"); }),
  resend: (v, el) => run(el, async () => { try { await FB.resendVerification(); $("#verr").classList.add("hide"); msg("#vok", ic("check") + "<span>Verification email sent again.</span>"); } catch (e) { msg("#verr", ic("alert") + "<span>" + esc(friendly(e)) + "</span>"); } }),
  other: () => FB.logout(),
  about: () => { document.body.classList.remove("nav-open"); openAbout(); },
  go: (v) => { closeL(); go(v); },
  open: (v) => openD(v),
  closeL: () => closeL(),
  menu: () => document.body.classList.toggle("nav-open"),
  bell: () => { const p = $("#np"); if (p.classList.contains("hide")) { renderNP(); p.classList.remove("hide"); } else closeNP(); },
  readall: (v, el) => run(el, () => FB.markRead(myNotes().filter((n) => !n.read).map((n) => n.k))),
  nopen: (v) => { const n = notes.find((x) => x.k === v); if (!n) return; closeNP(); if (!n.read) FB.markRead([n.k]).catch(() => { }); if (n.ref && find(n.ref)) openD(n.ref); },
  nf: (v) => { nf = v; renderView(); },
  tabMine: (v) => { tabMine = v; renderView(); },
  newreport: () => { closeL(); W = newW(); if (viewAs !== "student") switchView("student"); go("report"); },
  cat: (v) => { W.cat = v; renderView(); },
  sug: (v) => { W.title = v; const i = $("[data-w=title]"); if (i) i.value = v; $$(".sug").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === v)); },
  wnext: () => wNext(),
  wback: () => { W.step = Math.max(1, W.step - 1); renderView(); },
  wsubmit: (v, el) => run(el, submit),
  rmphoto: () => { W.photo = ""; W.video = ""; const t = $("#thumbs"); if (t) t.innerHTML = ""; },
  qr: (v) => { if (v === "home") W = newW(); openScanner(v); },
  qrpick: (v) => { const l = CFG.qrLocations[v]; if (l) foundLoc({ ...l, code: v }); },
  start: (v, el) => run(el, () => startWork(v)),
  resolve: (v, el) => run(el, () => resolveTask(v)),
  star: (v) => { if (D) { D.star = +v; paintStars(); } },
  confirm: (v, el) => run(el, () => confirmFix(v)),
  reopen: (v, el) => run(el, () => reopen(v)),
  bsel: (v) => { selB = v; renderView(); },
  swv: () => switchView(viewAs === "worker" ? "student" : "worker"),
  logout: () => logout().catch((e) => toast(friendly(e), "alert"))
};
function switchView(to) { if (!staff && to === "worker") return; viewAs = to; applyRoleChrome(); document.body.classList.remove("nav-open"); go(to === "worker" ? "overview" : "home"); }
document.addEventListener("click", (e) => {
  const np = $("#np"); if (np && !np.classList.contains("hide") && !e.target.closest("#bellw")) closeNP();
  const el = e.target.closest("[data-x]"); if (!el) return;
  const f = A[el.dataset.x]; if (!f) return;
  if (el.disabled) return;
  f(el.dataset.v, el, e);
});
document.addEventListener("input", (e) => {
  const t = e.target, d = t.dataset || {};
  if (d.w) { W[d.w] = t.value; if (d.w === "desc") { const c = $("#cc"); if (c) c.textContent = t.value.length + "/500"; } if (d.w === "b" || d.w === "f" || d.w === "r") { W.viaQr = false; const l = $("#locok"); if (l) l.innerHTML = locOk(); } const x = $("#werr"); if (x) x.classList.add("hide"); }
  if (d.q === "mine") { qMine = t.value; $("#mineList").innerHTML = mineList(); }
  if (d.q === "tasks") { qTask = t.value; $("#board").innerHTML = board(); }
  if (d.d && D) D[d.d] = t.value;
});
document.addEventListener("change", (e) => {
  const t = e.target, d = t.dataset || {};
  if (t.name === "urg") W.urgent = t.value === "1";
  if (d.qc) { catTask = t.value; $("#board").innerHTML = board(); }
  if (d.file) { readFile(t.files && t.files[0], d.file); t.value = ""; }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if ($("#layer").innerHTML) closeL(); else closeNP(); document.body.classList.remove("nav-open"); }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-x][tabindex]") && !/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); fire(e.target); }
});
document.addEventListener("dragover", (e) => { e.preventDefault(); const d = e.target.closest && e.target.closest(".drop"); $$(".drop.over").forEach((x) => x !== d && x.classList.remove("over")); if (d) d.classList.add("over"); });
document.addEventListener("dragleave", (e) => { const d = e.target.closest && e.target.closest(".drop"); if (d && !d.contains(e.relatedTarget)) d.classList.remove("over"); });
document.addEventListener("drop", (e) => { e.preventDefault(); const d = e.target.closest && e.target.closest(".drop"); if (!d) return; d.classList.remove("over"); const inp = d.querySelector("input[type=file]"); readFile(e.dataTransfer.files[0], inp ? inp.dataset.file : "w"); });

/* ---------- start ---------- */
if (FB.demo) {
  // slim strip at the very top, in the page flow, so it never covers buttons on phones
  const bar = document.createElement("div");
  bar.setAttribute("role", "note");
  bar.style.cssText = "position:relative;z-index:85;background:#0f1b33;color:#fff;font:13px/1.45 'Plus Jakarta Sans',system-ui,sans-serif;padding:8px 44px 8px 14px;text-align:center";
  bar.innerHTML = "<b style='color:#22b8e6'>Demo mode</b> — sign-in is simulated and data stays on this device. Sign up with any <b>@" + esc(DOMAIN) + "</b> email · staff portal: <b>staff@" + esc(DOMAIN) + "</b><button type='button' aria-label='Hide demo notice' style='position:absolute;right:6px;top:50%;transform:translateY(-50%);width:32px;height:32px;background:none;border:0;color:#9fb2ff;cursor:pointer;font:18px/1 sans-serif'>×</button>";
  bar.querySelector("button").addEventListener("click", () => bar.remove());
  document.body.prepend(bar);
}
$("#domainHint").textContent = "@" + DOMAIN;
pending = parsePending();
if (pending) msg("#qrHint", ic("pin") + "<span>You scanned the sticker for <b>" + esc([pending.b, pending.f, pending.r].filter(Boolean).join(" · ")) + "</b>. Create an account with your Woxsen email to report a problem there (already have one? tap Sign in).</span>");
setMode(pending ? "up" : "in");
if (!FB.configured) { $("#setupCard").classList.remove("hide"); showLogin(); }
else {
  const bootTimer = setTimeout(() => { if (!$("#boot").classList.contains("hide")) showLogin(); }, 6000);
  FB.onUser((u) => { clearTimeout(bootTimer); handleUser(u).catch((e) => { console.error(e); showLogin(); lerr(friendly(e)); }); })
    .catch((e) => { clearTimeout(bootTimer); console.error(e); showLogin(); lerr("Could not connect to Firebase. " + friendly(e)); });
}
