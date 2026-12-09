import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, type User } from "firebase/auth";
import { getFirestore, collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

function getFirebaseApp() {
  if (!isFirebaseConfigured()) throw new Error("Firebase is not configured. Add the NEXT_PUBLIC_FIREBASE_* values to your environment.");
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseDb() {
  return getFirestore(getFirebaseApp());
}

export async function ensureAnonymousUser(): Promise<User> {
  const auth = getAuth(getFirebaseApp());
  if (auth.currentUser) return auth.currentUser;
  const credential = await signInAnonymously(auth);
  return credential.user;
}

export async function saveStudySession(uid: string, session: {
  subject: string;
  prompt: string;
  beforeConfidence: number;
  afterConfidence: number;
  conceptGap: string;
}) {
  const db = getFirebaseDb();
  const createdAt = serverTimestamp();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "solvedSessions")), { ...session, uid, createdAt });
  batch.set(doc(collection(db, "conceptGaps")), {
    uid,
    subject: session.subject,
    description: session.conceptGap,
    createdAt,
  });
  batch.set(doc(collection(db, "impactEvents")), {
    uid,
    subject: session.subject,
    beforeConfidence: session.beforeConfidence,
    afterConfidence: session.afterConfidence,
    createdAt,
  });
  await batch.commit();
}
