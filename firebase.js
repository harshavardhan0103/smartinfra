// SMARTINFRA — Firebase connection (login + shared database).
// You should not need to edit this file; settings live in config.js.
import CFG from "./config.js";
import * as Demo from "./demo.js";

const V = "10.12.2";
const BASE = "https://www.gstatic.com/firebasejs/" + V + "/";

const real = !!(CFG.firebase && CFG.firebase.apiKey && !/^PASTE/i.test(CFG.firebase.apiKey) && !/PASTE/i.test(CFG.firebase.projectId || ""));

let A, F, auth, db, starting;
async function init() {
  if (auth) return;
  if (!real) throw Object.assign(new Error("Firebase is not connected yet"), { code: "app/not-configured" });
  if (!starting) starting = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(BASE + "firebase-app.js"),
      import(BASE + "firebase-auth.js"),
      import(BASE + "firebase-firestore.js")
    ]);
    A = authMod; F = fsMod;
    const app = appMod.initializeApp(CFG.firebase);
    auth = A.getAuth(app);
    db = F.getFirestore(app);
  })();
  await starting;
}

const toUser = (u) => u ? { email: (u.email || "").toLowerCase(), name: u.displayName || "", verified: !!u.emailVerified } : null;
const continueSettings = () => ({ url: location.origin + location.pathname });

async function sendVerify(u) {
  try { await A.sendEmailVerification(u, continueSettings()); }
  catch (e) {
    if (e && (e.code === "auth/unauthorized-continue-uri" || e.code === "auth/invalid-continue-uri" || e.code === "auth/missing-continue-uri")) await A.sendEmailVerification(u);
    else throw e;
  }
}

// ---------- login ----------
async function r_onUser(cb) { await init(); return A.onAuthStateChanged(auth, (u) => cb(toUser(u))); }
async function r_signUp(email, password) {
  await init();
  const c = await A.createUserWithEmailAndPassword(auth, email, password);
  await sendVerify(c.user);
  return toUser(c.user);
}
async function r_signIn(email, password) { await init(); const c = await A.signInWithEmailAndPassword(auth, email, password); return toUser(c.user); }
async function r_resendVerification() { await init(); if (!auth.currentUser) throw new Error("Please sign in again."); await sendVerify(auth.currentUser); }
async function r_refreshUser() {
  await init();
  const u = auth.currentUser; if (!u) return null;
  await u.reload();
  await auth.currentUser.getIdToken(true); // new token carries email_verified for the database rules
  return toUser(auth.currentUser);
}
async function r_resetPassword(email) { await init(); await A.sendPasswordResetEmail(auth, email); }
async function r_google() {
  await init();
  const p = new A.GoogleAuthProvider();
  p.setCustomParameters({ hd: CFG.allowedDomain, prompt: "select_account" });
  const c = await A.signInWithPopup(auth, p);
  return toUser(c.user);
}
async function r_logout() { if (auth) await A.signOut(auth); }

// ---------- roles ----------
// A person is maintenance staff if their email is in staffEmails (config.js)
// or Firestore has a document staff/<their email>.
const inStaffList = (email) => (CFG.staffEmails || []).some((s) => String(s).toLowerCase() === String(email || "").toLowerCase());
async function r_isStaff(email) {
  if (inStaffList(email)) return true;
  await init();
  const s = await F.getDoc(F.doc(db, "staff", email));
  return s.exists();
}

// ---------- live data ----------
function r_watchComplaints(email, all, cb, onError) {
  const col = F.collection(db, "complaints");
  const q = all ? col : F.query(col, F.where("reporterEmail", "==", email));
  return F.onSnapshot(q, (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
}
function r_watchNotes(to, cb, onError) {
  const q = F.query(F.collection(db, "notes"), F.where("to", "==", to));
  return F.onSnapshot(q, (s) => cb(s.docs.map((d) => ({ ...d.data(), k: d.id }))), onError);
}

// ---------- writes ----------
async function r_createComplaint(data) {
  const counter = F.doc(db, "meta", "counter");
  return F.runTransaction(db, async (tx) => {
    const s = await tx.get(counter);
    const n = s.exists() ? s.data().n + 1 : 1001;
    if (s.exists()) tx.update(counter, { n }); else tx.set(counter, { n });
    const id = "SI-" + n;
    tx.set(F.doc(db, "complaints", id), { ...data, id });
    return id;
  });
}
async function r_updateComplaint(id, patch) { await F.updateDoc(F.doc(db, "complaints", id), patch); }
async function r_addNote(note) { await F.addDoc(F.collection(db, "notes"), note); }
async function r_markRead(keys) {
  if (!keys.length) return;
  const b = F.writeBatch(db);
  keys.slice(0, 450).forEach((k) => b.update(F.doc(db, "notes", k), { read: true }));
  await b.commit();
}

// ---------- public API: real Firebase when config.js is filled in, demo mode otherwise ----------
export const demo = !real;
export const configured = true;
const pick = (name, fn) => (...a) => (demo ? Demo[name](...a) : fn(...a));
export const onUser = pick("onUser", r_onUser);
export const signUp = pick("signUp", r_signUp);
export const signIn = pick("signIn", r_signIn);
export const resendVerification = pick("resendVerification", r_resendVerification);
export const refreshUser = pick("refreshUser", r_refreshUser);
export const resetPassword = pick("resetPassword", r_resetPassword);
export const google = pick("google", r_google);
export const logout = pick("logout", r_logout);
export const isStaff = pick("isStaff", r_isStaff);
export const watchComplaints = pick("watchComplaints", r_watchComplaints);
export const watchNotes = pick("watchNotes", r_watchNotes);
export const createComplaint = pick("createComplaint", r_createComplaint);
export const updateComplaint = pick("updateComplaint", r_updateComplaint);
export const addNote = pick("addNote", r_addNote);
export const markRead = pick("markRead", r_markRead);
