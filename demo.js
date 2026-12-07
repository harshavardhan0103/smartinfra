// SMARTINFRA demo mode — used automatically until Firebase is connected in config.js.
// No real emails are sent; data stays on each device. You should not need to edit this file.
import CFG from "./config.js";
const K = "smartinfra-demo-v1";
let mem = null;
const HR = 36e5;
function seed() {
  const t = Date.now(), ev = (at, dept, extra) => [{ t: at, k: "sub", s: "Complaint submitted", d: "Reported by " + extra }, { t: at + 1000, k: "asg", s: "Assigned to " + dept, d: "Waiting for a technician" }];
  const c = (id, title, cat, dept, b, f, r, desc, urgent, status, rep, email, h, more) => ({ id, title, cat, b, f, r, desc, urgent, status, reporterEmail: email, rep, at: t - h * HR, photo: "", video: "", after: "", note: "", rating: 0, comment: "", resolvedAt: 0, tech: "", ev: ev(t - h * HR, dept, rep), ...(more || {}) });
  const d = { users: {}, session: null, counter: 1004, notes: {}, complaints: {} };
  const L = [
    c("SI-1001", "Wi-Fi keeps disconnecting", "Wi-Fi", "IT Services", "SOT Block", "2nd floor", "Room F210", "Wi-Fi drops every few minutes near the back rows.", false, "Assigned", "Ananya S", "ananya.s@woxsen.edu.in", 5),
    c("SI-1002", "Tap leaking in washroom", "Plumbing", "Plumbing", "Hostel", "1st floor", "Washroom 3", "The second tap leaks continuously and water collects on the floor.", false, "In progress", "Karthik R", "karthik.r@woxsen.edu.in", 20),
    c("SI-1003", "Fire extinguisher expired", "Safety", "Safety & Security", "Library", "Ground floor", "Near staircase", "The refill date on the extinguisher is from last year.", true, "Assigned", "Sneha P", "sneha.p@woxsen.edu.in", 2),
    c("SI-1004", "Projector not working", "Electrical", "Electrical", "SOT Block", "3rd floor", "Room F302", "Projector shows no power light.", false, "Resolved", "Rahul V", "rahul.v@woxsen.edu.in", 30)
  ];
  L[1].tech = "Ramesh Naidu"; L[1].ev.push({ t: t - 4 * HR, k: "start", s: "Work started", d: "Ramesh Naidu is on the job" });
  L[3].tech = "Ramesh Naidu"; L[3].resolvedAt = t - 3 * HR; L[3].note = "Loose power cable in the ceiling mount secured."; L[3].ev.push({ t: t - 26 * HR, k: "start", s: "Work started", d: "Ramesh Naidu is on the job" }, { t: L[3].resolvedAt, k: "res", s: "Marked as resolved", d: L[3].note });
  L.forEach((x) => (d.complaints[x.id] = x));
  d.notes.n1 = { to: "staff", ic: "alert", tone: "red", m: "Urgent task SI-1003 “Fire extinguisher expired” — Library, Near staircase.", ref: "SI-1003", t: t - 2 * HR, read: false };
  d.notes.n2 = { to: "staff", ic: "clipboard", tone: "blue", m: "New task SI-1001 “Wi-Fi keeps disconnecting” — SOT Block, Room F210.", ref: "SI-1001", t: t - 5 * HR, read: false };
  return d;
}
const load = () => { try { const v = JSON.parse(localStorage.getItem(K)); if (v) return v; } catch (e) { } return mem || (mem = seed()); };
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const save = (d) => { mem = d; try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) { } emit(); };
try { window.addEventListener("storage", (e) => { if (e.key === K) emit(); }); } catch (e) { }
export const configured = true;
let authCb = null;
const isStaffEmail = (e) => /^staff[^@]*@woxsen\.edu\.in$/.test(e)
  || (CFG.staffEmails || []).some((s) => String(s).toLowerCase() === String(e || "").toLowerCase());
const cur = () => { const d = load(), s = d.session; if (!s || !d.users[s]) return null; return { email: s, name: /^staff[^@]*@woxsen\.edu\.in$/.test(s) ? "Ramesh Naidu" : "", verified: d.users[s].verified }; };
const fireAuth = () => { if (authCb) setTimeout(() => authCb(cur()), 30); };
const err = (code, message) => Object.assign(new Error(message || code), { code });
export async function onUser(cb) { authCb = cb; setTimeout(() => cb(cur()), 60); return () => { }; }
export async function signUp(email, pw) { const d = load(); if (d.users[email]) throw err("auth/email-already-in-use"); d.users[email] = { pw, verified: false }; d.session = email; save(d); fireAuth(); return cur(); }
export async function signIn(email, pw) { const d = load(); const u = d.users[email]; if (!u) throw err("auth/user-not-found"); if (u.pw !== pw) throw err("auth/invalid-credential"); d.session = email; save(d); fireAuth(); return cur(); }
export async function resendVerification() { }
export async function refreshUser() { const d = load(); if (d.session && d.users[d.session]) { d.users[d.session].verified = true; save(d); } return cur(); }
export async function resetPassword() { }
export async function google() { throw err("preview", "Google sign-in needs Firebase. In demo mode, use email and password."); }
export async function logout() { const d = load(); d.session = null; save(d); fireAuth(); }
export async function isStaff(email) { return isStaffEmail(email); }
export function watchComplaints(email, all, cb) { const f = () => { const d = load(); cb(Object.values(d.complaints).filter((c) => all || c.reporterEmail === email).map((c) => JSON.parse(JSON.stringify(c)))); }; subs.add(f); setTimeout(f, 10); return () => subs.delete(f); }
export function watchNotes(to, cb) { const f = () => { const d = load(); cb(Object.entries(d.notes).filter(([, n]) => n.to === to).map(([k, n]) => ({ ...n, k }))); }; subs.add(f); setTimeout(f, 10); return () => subs.delete(f); }
export async function createComplaint(data) { const d = load(); d.counter += 1; const id = "SI-" + d.counter; d.complaints[id] = { ...data, id }; save(d); return id; }
export async function updateComplaint(id, patch) { const d = load(); Object.assign(d.complaints[id], patch); save(d); }
export async function addNote(n) { const d = load(); d.notes["n" + Date.now() + Math.random().toString(36).slice(2, 6)] = n; save(d); }
export async function markRead(keys) { const d = load(); keys.forEach((k) => { if (d.notes[k]) d.notes[k].read = true; }); save(d); }
