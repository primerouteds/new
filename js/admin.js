import { db, auth } from './firebase.js';
import {
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc,
  query, where, orderBy, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import {
  createUserWithEmailAndPassword
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

const USERS = 'users';

// ── List all drivers ──────────────────────────
export async function getDrivers() {
  const q = query(collection(db, USERS), where('role', '==', 'driver'), orderBy('name'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── List all users ────────────────────────────
export async function getAllUsers() {
  const q = query(collection(db, USERS), orderBy('name'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── Get a single user ─────────────────────────
export async function getUser(uid) {
  const snap = await getDoc(doc(db, USERS, uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// ── Check if any admin exists ─────────────────
export async function adminExists() {
  const q = query(collection(db, USERS), where('role', '==', 'admin'));
  const snap = await getDocs(q);
  return !snap.empty;
}

// ── Create driver account (name + 6-digit PIN) ────────────────────────────────
//
// CRITICAL ORDERING — Firebase's createUserWithEmailAndPassword immediately
// signs OUT the current admin and signs IN the newly created account.
// Any Firestore write that requires isAdmin() MUST happen BEFORE that call.
//
// Step 1 — Write driver_logins while ADMIN is still signed in
//           (driver_logins: allow write: if isAdmin())
// Step 2 — createUserWithEmailAndPassword (admin signed out, driver signed in)
// Step 3 — Write users/{uid} (driver signed in, !exists() rule passes)
// Step 4 — signOut (admin must sign back in)
//
export async function createDriverAccount({ name, pin, phone = '' }) {
  const safeName    = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const rand        = Math.random().toString(36).slice(2, 8);
  const driverEmail = `${safeName}${rand}@driver.primeroute`;

  // STEP 1 — public lookup entry, written while admin auth is still active
  const loginDocRef = doc(collection(db, 'driver_logins'));
  await setDoc(loginDocRef, { name, driverEmail });

  // STEP 2 — create Firebase Auth user (signs out admin, signs in new driver)
  let uid;
  try {
    const cred = await createUserWithEmailAndPassword(auth, driverEmail, pin);
    uid = cred.user.uid;
  } catch (err) {
    // Roll back the driver_logins entry so there's no orphan record
    await deleteDoc(loginDocRef).catch(() => {});
    throw err;
  }

  // STEP 3 — write full profile (new driver is signed in; doc doesn't exist yet)
  await setDoc(doc(db, USERS, uid), {
    name,
    driverEmail,
    phone,
    role: 'driver',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  // STEP 4 — sign out so admin can sign back in
  await auth.signOut();
  return { uid, name };
}

// ── Update user doc ───────────────────────────
export async function updateUser(uid, data) {
  await updateDoc(doc(db, USERS, uid), { ...data, updatedAt: serverTimestamp() });
}

// ── Delete user doc (Auth record not deleted) ─
export async function deleteUserDoc(uid) {
  await deleteDoc(doc(db, USERS, uid));
}
