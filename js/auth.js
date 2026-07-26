import { auth, db }                         from './firebase.js';
import { signInWithEmailAndPassword, signOut,
         onAuthStateChanged }               from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { doc, getDoc, setDoc, getDocs,
         collection, query, where,
         serverTimestamp }                  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// ── Path helpers for GitHub Pages compatibility ──
function rootPath(file) {
  const p = window.location.pathname;
  const inSub = p.includes('/admin/') || p.includes('/driver/');
  return inSub ? `../${file}` : `./${file}`;
}
function rolePath(role) {
  if (role === 'admin')  return rootPath('admin/dashboard.html');
  if (role === 'driver') return rootPath('driver/dashboard.html');
  return rootPath('login.html');
}

// ── Admin / staff login (email + password) ────
export async function login(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// ── Driver login (name + 6-digit PIN) ─────────
//
// HOW IT WORKS:
//   1. Query `driver_logins` — a *publicly readable* Firestore collection that
//      contains only { name, driverEmail }. No auth required to read it.
//   2. Use the stored driverEmail + the PIN (Firebase Auth password) to sign in.
//
// WHY a separate collection?
//   The main `users` collection requires the caller to already be signed in.
//   A driver can't be signed in yet when they're trying to log in, so we keep
//   a minimal public lookup table that contains no sensitive data.
//
export async function loginDriver(name, pin) {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error('Please enter your name.');
  if (!pin || pin.length < 6) throw new Error('Please enter your 6-digit PIN.');

  // Unauthenticated read — driver_logins is publicly readable
  const q    = query(collection(db, 'driver_logins'), where('name', '==', trimmedName));
  const snap = await getDocs(q);

  if (snap.empty) throw new Error('Driver not found. Check your name or contact admin.');

  const driverEmail = snap.docs[0].data().driverEmail;
  if (!driverEmail) throw new Error('Driver account not fully set up. Contact admin.');

  const cred = await signInWithEmailAndPassword(auth, driverEmail, pin);
  return cred.user;
}

// ── Logout ───────────────────────────────────
export async function logout() {
  await signOut(auth);
  window.location.href = rootPath('login.html');
}

// ── Get current user ─────────────────────────
export function getCurrentUser() { return auth.currentUser; }

// ── Get user Firestore data ──────────────────
export async function getUserData(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// ── Upsert user doc ──────────────────────────
export async function upsertUserDoc(uid, data) {
  await setDoc(doc(db, 'users', uid), { ...data, updatedAt: serverTimestamp() }, { merge: true });
}

// ── Route guard ──────────────────────────────
export function requireAuth(requiredRole = null) {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      unsub();
      if (!user) { window.location.href = rootPath('login.html'); return; }
      const data = await getUserData(user.uid);
      if (!data) { await signOut(auth); window.location.href = rootPath('login.html'); return; }
      if (requiredRole && data.role !== requiredRole) {
        window.location.href = rolePath(data.role);
        return;
      }
      resolve({ user, userData: data });
    });
  });
}

// ── Auth state listener (public pages) ───────
export function onAuth(cb) { return onAuthStateChanged(auth, cb); }
